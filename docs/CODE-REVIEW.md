# Code review, 23 December 2026

All of the code was read at 0.8.4. Overall it is careful work: writes are atomic, the renderer is isolated, model output is
sanitized, and the comments say why. Most bugs were in what happens *between* two steps: something changes while the app waits.

## Fixed

"Reproduced" means a scripted run of the real app (with a fake model server) failed before the change and passes after it.

| | Problem | Where | Checked |
|---|---|---|---|
| High | A web page could reach the local network by redirecting there or with a websocket; request interception sees neither | `websearch.js` | reproduced, unit test |
| High | A message went to another conversation if that was opened right after sending | `chat:send` | reproduced |
| High | Damaged `notes.json`: the restored backup was never written back, so the start after that came up empty | `readData` | reproduced |
| High | Copy buttons did nothing: the permission handler refused the clipboard | `createWindow` | reproduced |
| High | Discarding a dictation while the mic was opening left the mic on | `Recorder` | reproduced |
| High | A server file that can't be run crashed the app (no `error` handler on the process) | `startProcess` | reproduced |
| Medium | Leaving a chat during a reply and coming back: the reply never appeared | `showConv` | reproduced |
| Medium | A message sent third waited for the whole answer to the second | `chat:send` | reproduced |
| Medium | A second start read, and could repair, files the running Murmur was using | start of `main.js` | reproduced |
| Medium | A model error in mid-stream was shown as "(no answer)" | `complete` | reproduced |
| Medium | A note's AI summary was lost if the note changed meanwhile | `notes:ai` | reproduced |
| Medium | Learning removed the wrong fact if the list was edited meanwhile | `reflect` | reproduced |
| Medium | With web search off, a model that wrote `<search>` still searched | `sendChat` | reproduced |
| Medium | Speech such as "Hi" was dropped when a known name contained it ("C**hi**cago") | `transcribe` | unit test |
| Medium | A full disk during a download was an unhandled error | `download` | by reading |
| Low | Searching notes quickly doubled the list; your chat title was overwritten by the model's; the reply pulled the view down while you read | | reproduced |
| Low | A sleeping chat model was reported as "not running"; Whisper was not restarted after a crash, though it was meant to be | `sendChat`, `earsReady` | by reading |

## Not changed: worth a decision

1. **The API key of an external server is stored as plain text** in `settings.json`. Electron's `safeStorage` would encrypt it.
2. **The installer is not signed**, so an update is only as safe as the GitHub account that publishes it.
3. **`electron-updater` brings in a `semver` with a known slow-regex issue** (moderate). It only reads your own `latest.yml`, and npm's fix is a downgrade, so it was left.
4. **A note open in the editor wins** over text the chat adds to it at the same moment.
5. **Web search now connects directly**, not through a proxy set in Windows. Where only a proxy has internet access, search will not work.
6. **"Remind me every day…" in the chat sets it once.** Repeats are set in the note. Teaching the model needs a prompt change measured with `npm run eval:intent`.
7. **No checks run on GitHub.** A workflow with `npm test` would catch slips before a release.
8. **`main.js` is 1,900 lines.** If it grows, notes, chat and speech are the natural files to split off.

## Not tested

This was done on Linux. Not run: Windows itself, Edge, the real models, typing into other apps, screen capture, the installer and updates.
