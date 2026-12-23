// Web search through the Microsoft Edge that every Windows PC already has (headless, driven by playwright-core, nothing to download).
// Bing, Brave and Google are asked at once and merged, then the best pages are read.
const { chromium } = require('playwright-core')
const dns = require('node:dns/promises')
const net = require('node:net')
const http = require('node:http')

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0'
const ENGINES = {
  bing: {
    url: 'https://www.bing.com/search?q={q}&setlang=en', weight: 1.1, wait: 'li.b_algo',
    items: 'li.b_algo', title: 'h2', link: 'h2 a[href^="http"], a[href^="http"]', snippet: '.b_caption p, .b_algoSlug, .b_lineclamp2, .b_lineclamp3, .b_lineclamp4',
  },
  brave: {
    url: 'https://search.brave.com/search?q={q}', weight: 1.0, wait: 'div[data-type="web"]',
    items: 'div[data-type="web"]', title: '.search-snippet-title, div.title', link: 'a.l1, a[href^="http"]', snippet: '.generic-snippet .content, div.content',
  },
  google: {
    url: 'https://www.google.com/search?q={q}&hl=en', weight: 1.3, wait: 'div#search div.g, div[data-hveid]',
    items: 'div.g, div[data-hveid]', title: 'h3', link: 'a[href^="http"]', snippet: 'div.VwiC3b, span.aCOpRe, div[data-sncf]',
  },
}
const BLOCKED = ['just a moment', 'attention required', 'captcha', 'unusual traffic', 'are you a robot', 'verify you are human']

let browser = null, context = null, guard = null, starting = null, idleTimer = null

async function ensure() {
  clearTimeout(idleTimer)
  idleTimer = setTimeout(close, 5 * 60 * 1000) // Edge is closed again after 5 quiet minutes
  if (context) return context
  if (starting) return starting
  starting = (async () => {
    guard ||= await startGuard()
    try {
      browser = await chromium.launch({
        channel: 'msedge', headless: true, timeout: 20000,
        proxy: { server: `http://127.0.0.1:${guard.address().port}`, bypass: '<-loopback>' }, // loopback too: Chromium leaves it out otherwise
        args: ['--disable-blink-features=AutomationControlled', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
      })
      const mine = browser
      mine.on('disconnected', () => { if (browser === mine) browser = context = null }) // Edge crashed or was closed: the next search starts it again
    } catch (e) {
      throw new Error('Microsoft Edge could not be started for web search (' + String(e.message).split('\n')[0] + ')')
    }
    const ctx = await browser.newContext({ userAgent: USER_AGENT, locale: 'en-US', viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' } })
    // Pictures, fonts and video are skipped, and local addresses refused early. This sees only the first address of a request,
    // not where it is redirected to, and no websockets: the guard (startGuard) is what stops those.
    await ctx.route('**/*', async (route) => {
      const req = route.request(), url = req.url()
      if (['image', 'font', 'media'].includes(req.resourceType())) return route.abort()
      if (/^https?:\/\//i.test(url) && await unsafe(url)) return route.abort('blockedbyclient')
      return route.continue()
    })
    await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }) })
    return (context = ctx)
  })().finally(() => { starting = null })
  return starting
}

async function close() {
  clearTimeout(idleTimer)
  const b = browser, g = guard
  browser = context = guard = null
  try { await b?.close() } catch {}
  try { g?.closeAllConnections(); g?.close() } catch {}
}

function unwrap(url) {
  try {
    const u = new URL(url)
    if (u.hostname.endsWith('bing.com') && u.pathname.startsWith('/ck/')) {
      const v = u.searchParams.get('u') // "a1" + base64url of the target
      if (v?.startsWith('a1')) return Buffer.from(v.slice(2), 'base64url').toString('utf8')
    }
    if (u.hostname.endsWith('google.com') && u.pathname === '/url') return u.searchParams.get('q') || url
  } catch {}
  return url
}

async function searchEngine(name, query, max) {
  const cfg = ENGINES[name]
  const ctx = await ensure()
  const page = await ctx.newPage()
  try {
    await page.goto(cfg.url.replace('{q}', encodeURIComponent(query)), { waitUntil: 'domcontentloaded', timeout: 15000 })
    const title = (await page.title()).toLowerCase()
    if (BLOCKED.some((m) => title.includes(m))) return []
    await page.waitForSelector(cfg.wait, { timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(400) // the first result can appear before the rest
    const rows = await page.evaluate(({ cfg, max }) => {
      const out = []
      for (const item of document.querySelectorAll(cfg.items)) {
        const h = item.querySelector(cfg.title), a = item.querySelector(cfg.link), s = item.querySelector(cfg.snippet)
        const title = h ? h.innerText.trim() : '', url = a ? a.href : ''
        if (title && url.startsWith('http')) out.push({ title, url, snippet: s ? s.innerText.trim() : '' })
        if (out.length >= max) break
      }
      return out
    }, { cfg, max })
    return rows.map((r) => ({ ...r, url: unwrap(r.url), engine: name }))
  } catch { return [] } finally { await page.close().catch(() => {}) }
}

// Asks every engine at once and merges: a page found by several engines, or high up, ranks first.
async function search(query, { max = 6 } = {}) {
  // an engine that shows a consent or bot page would otherwise hold everything up until its own timeouts run out
  const capped = (n) => Promise.race([searchEngine(n, query, 8), new Promise((r) => setTimeout(() => r([]), 7000))])
  const lists = await Promise.all(Object.keys(ENGINES).map(capped))
  const merged = new Map()
  lists.forEach((list) => list.forEach((r, i) => {
    let key; try { const u = new URL(r.url); key = (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/$/, '').toLowerCase() } catch { return }
    if (/(^|\.)(google|bing|brave)\.com$/.test(new URL(r.url).hostname)) return // the engines' own links
    const score = ENGINES[r.engine].weight / (i + 1)
    const m = merged.get(key)
    if (m) { m.score += score; if (!m.snippet && r.snippet) m.snippet = r.snippet } else merged.set(key, { ...r, score })
  }))
  if (!merged.size) throw new Error('no results (the search engines may have asked for a captcha)')
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, max)
}

// Pages on this PC or the local network are never opened (a model could otherwise point the browser at a router or a local
// server). A name that cannot be looked up is not opened either. Answers are kept a few minutes per host name.
const ipv4Private = (a, b, c, d) => a === 0 || a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
function ipv6Groups(host) {
  let h = String(host).toLowerCase()
  const dotted = h.match(/^(.+:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (dotted) {
    const o = dotted.slice(2).map(Number)
    if (o.some((x) => x > 255)) return null
    h = dotted[1] + ((o[0] << 8) | o[1]).toString(16) + ':' + ((o[2] << 8) | o[3]).toString(16)
  }
  const halves = h.split('::')
  if (halves.length > 2) return null
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : []
  const right = halves.length === 2 ? (halves[1] ? halves[1].split(':').filter(Boolean) : []) : []
  if (halves.length === 1 && left.length !== 8) return null
  if (left.length + right.length > 8) return null
  const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right].map((x) => parseInt(x, 16))
  return groups.length === 8 && groups.every((x) => Number.isInteger(x) && x >= 0 && x <= 65535) ? groups : null
}
function PRIVATE(a) {
  if (net.isIP(a) === 4) return ipv4Private(...a.split('.').map(Number))
  if (net.isIP(a) !== 6) return false
  const g = ipv6Groups(a)
  if (!g) return true // unparsable IPv6: treat as local rather than wave it through
  const embedded = (x, y) => ipv4Private(x >> 8, x & 255, y >> 8, y & 255)
  const mapped = g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff // ::ffff:a.b.c.d (URLs canonicalize this to hex, e.g. ::ffff:7f00:1)
  const compatible = g.slice(0, 6).every((x) => x === 0)
  const nat64 = g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)
  if (mapped || compatible || nat64) return embedded(g[6], g[7])
  if (g[0] === 0x2002) return embedded(g[1], g[2]) // 6to4 carries its IPv4 in the next 32 bits
  return g.every((x) => x === 0) || (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xfe00) === 0xfc00
}
const hostCheck = new Map()
// the public addresses of a host name; throws when any of them is on this PC or the local network, or there are none
async function publicAddresses(name) {
  const host = String(name).replace(/^\[|\]$/g, '')
  if (/^localhost$|\.localhost$|\.local$|\.internal$|\.lan$/i.test(host)) throw new Error('local address')
  const family = net.isIP(host)
  if (family) { if (PRIVATE(host)) throw new Error('local address'); return [{ address: host, family }] }
  const hit = hostCheck.get(host)
  if (hit && Date.now() - hit.at < 15e3) return hit.list
  let list = []
  try { list = await dns.lookup(host, { all: true }) } catch {}
  if (!list.length) throw new Error('address not found')
  if (list.some(({ address }) => PRIVATE(address))) throw new Error('local address')
  if (hostCheck.size > 500) hostCheck.clear()
  hostCheck.set(host, { list, at: Date.now() })
  return list
}
async function unsafe(url) {
  let u; try { u = new URL(url) } catch { return 'bad address' }
  if (!/^https?:$/.test(u.protocol)) return 'not a web page'
  try { await publicAddresses(u.hostname); return null } catch (e) { return e.message }
}

// Everything Edge opens goes through this small proxy on 127.0.0.1, which connects only to public addresses. Redirects,
// frames, scripts, websockets and names that change their address in between all pass here, so a web page has no way
// around the check. HTTPS stays encrypted from Edge to the site.
function startGuard(resolve = publicAddresses) {
  const to = (list) => ({ lookup: (_h, o, cb) => (o?.all ? cb(null, list) : cb(null, list[0].address, list[0].family)) })
  const server = http.createServer(async (req, res) => {
    const refuse = (code) => { if (!res.headersSent) res.writeHead(code); res.end() }
    try {
      const u = new URL(req.url)
      if (u.protocol !== 'http:') return refuse(403)
      const list = await resolve(u.hostname)
      const headers = { ...req.headers }; delete headers['proxy-connection']; delete headers['proxy-authorization']
      const out = http.request({ host: u.hostname.replace(/^\[|\]$/g, ''), port: u.port || 80, method: req.method, path: u.pathname + u.search, headers, ...to(list) }, (r) => { res.writeHead(r.statusCode, r.headers); r.on('error', () => res.destroy()); r.pipe(res) })
      out.on('error', () => refuse(502)); res.on('close', () => out.destroy())
      req.pipe(out)
    } catch { refuse(403) }
  })
  server.on('connect', async (req, socket, head) => {
    socket.on('error', () => {})
    try {
      const u = new URL('http://' + req.url), port = Number(req.url.match(/:(\d+)$/)?.[1]) || 443
      const list = await resolve(u.hostname)
      const out = net.connect({ host: u.hostname.replace(/^\[|\]$/g, ''), port, ...to(list) }, () => { socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head.length) out.write(head); out.pipe(socket); socket.pipe(out) })
      out.on('error', () => socket.destroy()); out.on('close', () => socket.destroy()); socket.on('close', () => out.destroy())
    } catch { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n') }
  })
  return new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', () => res(server)) })
}

async function read(url, { maxChars = 4000, timeoutMs = 15000 } = {}) {
  const why = await unsafe(url)
  if (why) return { url, error: why }
  const ctx = await ensure()
  const page = await ctx.newPage()
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs })
    await page.waitForTimeout(900)
    const title = await page.title()
    if (BLOCKED.some((m) => title.toLowerCase().includes(m))) return { url, title, error: 'blocked by a security check' }
    // main text without menus, headers and footers when the page marks them
    const text = await page.evaluate(() => {
      const root = document.querySelector('article, main, [role=main]') || document.body
      const clone = root.cloneNode(true)
      clone.querySelectorAll('nav, header, footer, aside, script, style, noscript, form, [role=navigation], [aria-hidden=true]').forEach((n) => n.remove())
      return (clone.innerText || '').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+/g, ' ').trim()
    })
    return { url: page.url(), title, text: text.slice(0, maxChars) }
  } catch (e) { return { url, error: String(e.message).split('\n')[0] } } finally { await page.close().catch(() => {}) }
}

// search, then read the top pages in parallel: what the chat model gets to look at
async function research(query, { pages = 3 } = {}) {
  const results = await search(query)
  const opened = await Promise.all(results.slice(0, pages).map((r) => read(r.url, { maxChars: 3500, timeoutMs: 10000 })))
  return results.map((r, i) => ({ ...r, text: opened[i]?.text || '' }))
}

module.exports = { search, read, research, close, unsafe, startGuard }
