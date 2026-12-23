# Code map

Murmur is one Electron app: a main process that owns all data and starts the AI servers, and one window. No framework and
no build step; the only thing generated is `renderer/vendor` (copied by `scripts/vendor.js`).

```mermaid
flowchart LR
  subgraph window["Window (renderer/)"]
    app[app.js] --- mic[Recorder + worklet.js]
  end
  preload[preload.js: window.murmur]
  subgraph main["Main process"]
    m[main.js] --- lib[lib.js: pure helpers]
    m --- vec[vecstore.js]
    m --- web[websearch.js + guard proxy]
  end
  app <--> preload <--> m
  m -- HTTP :8091 --> llama[llama-server]
  m -- HTTP :8097 --> whisper[whisper-server]
  m -- messages --> emb[embedder.mjs: EmbeddingGemma]
  web --> edge[headless Edge]
  m --> data[(%APPDATA%/Murmur)]
```

## Files

| File | What is in it |
|---|---|
| `main.js` | Everything with side effects, in sections marked `// ----------`: servers, embedder, notes, chat, learning, recall, attachments, speech, typing by voice, screen capture, settings, downloads, window and tray, updates. |
| `lib.js` | Pure functions, all testable: intent prompt and word lists, note blocks, history window, branches, repeating reminders, themes by date, export text, changelog. |
| `vecstore.js` | Vectors on disk: one append-only binary file, compacted when half of it is dead. |
| `embedder.mjs` | Child process that turns text into vectors, so loading the model never freezes the window. |
| `websearch.js` | Asks Bing, Brave and Google through Edge, merges, reads the top pages. `startGuard` is the proxy that lets Edge reach public addresses only. |
| `preload.js` | The whole API between window and main process (`window.murmur`). A new IPC call needs a line here. |
| `renderer/app.js` | The window: chat, `/` commands, find, microphone, drawer (chats, notes, you, settings). |
| `renderer/snip.*`, `snip-preload.js` | The box you draw for "Ask about the screen". |
| `tests/` | `npm test` for the pure parts and the guard; `intent-eval.js` scores the intent prompt with a real model. |

## What happens to a message

1. `sendChat` (app.js) → `chat:send` (main.js). The conversation and its stop switch are fixed there and then; turns run one at a time (`chatRun`).
2. At the same time: `readIntent` (save, remind, show a note, or chat) and the message's vector.
3. `searchNotes` and `searchChats` find related notes and past talks.
4. `buildMessages`: a system prompt that never changes, the history from `windowFrom` on, and everything that changes per turn in a context block on the new message. This order keeps llama.cpp's prompt cache valid; **putting anything variable in the system prompt makes every reply slow.**
5. The reply streams as `chat:token` (all the text so far each time). If it opens with `<search>`, the web is searched and the model asked again, once.
6. `<note …>` blocks are taken out and saved, but only when the intent was save or remind.
7. Stored, `chat:done`; then in the background: title, learning, indexing. These wait while any reply is being written (`background: true`).

`live` holds the reply being written, so a window that comes back to the conversation continues it.

## Data (`%APPDATA%\Murmur`)

| File | Holds |
|---|---|
| `settings.json` | Settings; only keys known to `cleanSettingsUpdate` get in. A new setting goes in `DEFAULTS`, there, and in `FIELDS` (app.js). |
| `notes.json`, `trash.json` | Notes: `{ id, title, text, source, created, updated, pinned?, transcript?, remind?, reminded?, repeat?, repeatFrom? }`. `repeatFrom` is the first time a repeating reminder was set for; `remind` is the next one. |
| `chats/<id>.json` | One conversation. `messages` is the branch on screen; other branches sit in `fork.tails` of the message where they part. A message's `at` is its id. |
| `profile.json` | Learned facts and the personality. |
| `vectors.bin`, `chat-vectors.bin` | Can always be rebuilt. |
| `attachments/`, `models/`, `backups/`, `murmur.log` | Files sent, downloaded models, 14 daily copies, the log (starts over at 5 MB). |

## Try it without the models

`MURMUR_DATA=<folder>` uses a separate copy of all data. With `"llmMode": "external"` and `"externalUrl"` in that folder's
`settings.json`, any OpenAI-compatible server will do, a small fake one included.
