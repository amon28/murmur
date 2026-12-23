// npm test: the guard that keeps web pages away from this PC and the local network
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http'), net = require('node:net')
const { startGuard, unsafe } = require('../websearch')

const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)))
// what a browser sends to a proxy: a plain request, or CONNECT (https and websockets)
const get = (proxy, url) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: proxy, path: url, headers: { host: new URL(url).host } }, (r) => { let t = ''; r.on('data', (d) => { t += d }); r.on('end', () => res({ status: r.statusCode, text: t })) }).on('error', rej))
const connect = (proxy, target) => new Promise((res) => {
  const s = net.connect(proxy, '127.0.0.1', () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`))
  let t = '', sent = false
  s.on('data', (d) => { t += d; if (/ 200 /.test(t) && !sent) { sent = true; s.write('GET /tunnel HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n') } }); s.on('close', () => res(t)); s.on('error', () => res(t))
})

test('unsafe: local addresses in every spelling', async () => {
  for (const u of ['http://localhost/', 'http://printer.local/', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'http://169.254.169.254/', 'http://[::1]/', 'http://[::ffff:192.168.1.1]/', 'http://[fe80::1]/', 'http://[fd00::1]/', 'file:///c:/x', 'nonsense'])
    assert.ok(await unsafe(u), u)
  assert.equal(await unsafe('https://93.184.215.14/'), null)
})

test('the guard refuses local addresses and passes public ones', async () => {
  const seen = []
  const site = http.createServer((q, r) => { seen.push(q.url); if (q.url === '/go') { r.writeHead(302, { location: `http://127.0.0.1:${port}/secret` }); return r.end() } r.end('page ' + q.url) })
  const port = await listen(site)
  const real = await startGuard()
  assert.equal((await get(real.address().port, `http://127.0.0.1:${port}/secret`)).status, 403)
  assert.match(await connect(real.address().port, `127.0.0.1:${port}`), /^HTTP\/1\.1 403/)
  assert.match(await connect(real.address().port, `[::1]:${port}`), /^HTTP\/1\.1 403/)
  assert.match(await connect(real.address().port, 'localhost:22'), /^HTTP\/1\.1 403/)
  assert.deepEqual(seen, [], 'nothing reached the local server')
  // "public.test" stands for a public site here (served by the same server)
  const guard = await startGuard(async (host) => { if (host !== 'public.test') throw new Error('local address'); return [{ address: '127.0.0.1', family: 4 }] })
  const g = guard.address().port
  assert.deepEqual(await get(g, `http://public.test:${port}/a?b=1`), { status: 200, text: 'page /a?b=1' })
  assert.match(await connect(g, `public.test:${port}`), /page \/tunnel/)
  const r = await get(g, `http://public.test:${port}/go`)
  assert.equal(r.status, 302, 'the redirect itself goes back to the browser, which must ask the guard again')
  assert.equal((await get(g, `http://127.0.0.1:${port}/secret`)).status, 403)
  assert.ok(!seen.includes('/secret'))
  for (const s of [site, real, guard]) { s.closeAllConnections(); s.close() }
})
