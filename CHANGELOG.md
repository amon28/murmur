# Changelog

## 0.9.0 — 2026-12-23
**New**
- **Themes for the season:** Halloween (Oct 15–31), Christmas (Dec 1–26), New Year (Dec 27–Jan 5) and Valentine (Feb 7–14) come on by themselves. Keep one all the time, or turn them off, in Settings › App › Theme.
- **Find in a conversation** (Ctrl+F or `/find`), and searching all chats (Ctrl+K) opens the one you pick at the words you looked for.
- **Repeating reminders:** every day, on weekdays, every week or every month, set with the bell in a note. When a reminder comes up you can snooze it: 10 minutes, an hour, or tomorrow morning.
- **Export a conversation** as a Markdown file, from the Chats list or with `/export`.
- **Keys:** Ctrl+N new conversation, Ctrl+Shift+N new note, Ctrl+, settings, ↑ in an empty box edits your last message. `/help` lists them.
- **Older messages** of a long conversation can be shown; before, only the last 80 were on screen.

**Tidier**
- The message box has the full width, with its buttons underneath. The conversation's name has room in the title bar.
- Settings shows what most people need; the rest is under Advanced. Hotkeys are set by pressing them, and one that another app already uses is marked. Changes you have not saved stay when you look at another tab.
- Everything fits in the smallest window; before, some buttons were cut off.
- Scrolling up while a reply is being written stays where you are.

**Fixed**
- **Copy** buttons work again: the window was refusing its own permission.
- **Web search:** a page could still reach your local network by redirecting there or through a websocket. All its traffic now passes a check that connects only to public addresses.
- **A message could land in the wrong conversation** if you opened another one right after sending it. Leaving a chat while its reply is written and coming back now shows the reply.
- **A damaged notes file** was restored from the backup only until the next start, and could then come up empty.
- **Microphone:** stopping while it was still opening could leave it on.
- Short words like "hi" are no longer dropped when they happen to be inside a name in your notes.
- An AI summary or to-do list is no longer lost when the note is changed meanwhile; your own chat title is no longer replaced; learning no longer removes the wrong fact.
- With web search off, or only with the button, the model can't start a search by itself.
- A server program that can't run, or a full disk during a download, is reported instead of crashing Murmur. An error in the middle of a reply is shown.

## 0.8.4 — 2026-12-20
**Fixed**
- **Chat:** sending a new message while a reply (especially a web search) is still running no longer mixes up or loses replies; Stop also stops searches and memory lookups at once.
- **Web search:** local and network pages are blocked more completely, including IPv4-mapped IPv6 addresses.
- **Servers:** if the chat model, voice recognition or memory stops, Murmur restarts it a few times on its own; another program squatting on its port is no longer mistaken for it.
- **Type by voice:** your clipboard is put back only if Murmur’s text is still on it — a fresh copy is never overwritten.
- **Misc:** a conversation a reply is still being written into can’t be deleted; an interrupted memory-model download now resumes instead of failing forever; the window comes back on screen after a monitor change; the update-check setting applies immediately; very large imported files are refused with a message instead of freezing Murmur.

## 0.8.3 — 2026-12-20
**Fixed**
- **Memory:** if the embedding model process stops, waiting searches now fail with an error instead of hanging.
- **Web search:** pages can no longer use scripts or requests to reach this PC or the local network; only public web addresses are opened.
- **Already-running chat model:** Murmur now checks that the server on its port is the configured model before using it.
- **Snippets:** typed and copied text containing `$` sequences (like `$&`) now stays exactly as written.
- **Settings:** saved settings are checked for known keys and sane values, so a bad value cannot be stored by mistake.

## 0.8.2 — 2026-11-25
**New**
- **Edit and branches:** ✎ under your message changes it and sends it again; ↻ under a reply writes it again. The old versions stay: switch with ‹ 2/3 › under the message, and everything after it switches too.
- **Under every message,** always shown: copy, edit or regenerate, 🔊 read aloud (Windows' own voice, offline), save as note, 👍/👎, and the time.
- **Richer replies:** full Markdown (tables, numbered lists, links, quotes, task lists), code with colours and a Copy button, and Mermaid diagrams drawn in the chat. An HTML page the model writes can be opened with **Preview**, in its own window, offline and sandboxed.
- **/ commands:** type / for the list: /new, /web, /note, /remind, /notes, /chats, /regen, /edit, /copy, /read, /stop, /think, /help and more.
- **Snippets:** your own prompts as /name, e.g. /summarize with whatever you copied. Make them in Settings › Snippets.
- **Undo** on every saved note: in replies, Save as note, /note and dictation.
- **How full the chat is:** a small ring by the status dots; hover it for the numbers. A dashed line in the chat shows which older messages the model no longer sees.

**Fixed**
- "hello" and other small talk no longer bring up unrelated notes or past chats: memory now asks a match to stand out clearly (tuned for EmbeddingGemma 2).
- The About tab names EmbeddingGemma 2.
- Links can no longer take over the Murmur window; they open in your browser.

## 0.8.1 — 2026-11-25
**New**
- **Settings in tabs:** Chat, Listening, Memory and App, instead of one long page. Save still saves all of them.

**Fixed**
- **Microphone:** if the mic picked in Settings is unplugged or Windows gave it a new ID, Murmur now uses the default mic and says so, instead of failing with "OverconstrainedError".
- The Microphone box in Settings shows "System default" instead of a blank when the saved mic is missing.
- Microphone problems are explained in plain words (no permission, no mic found, mic busy in another app), with what to do.

## 0.8.0 — 2026-11-25
**New**
- **Lives in the tray.** Closing the window keeps Murmur running, so reminders still come. Right-click the tray icon for Dictate, Ask about the screen, Type what I say, Start with Windows, and Quit.
- **Ask about the screen** (Ctrl+Alt+S or the 📷 button): drag a box around anything on screen and ask about it.
- **Type what I say** (Ctrl+Alt+T): talk, and your words are typed into whatever app is in front.
- **Better listening:** a small speech detector (Silero) tells your voice from fans, typing and music, and Whisper is told the names in your notes so it spells them right.
- **Automatic updates:** new versions download by themselves; you choose when to restart.
- **This window:** after each update it shows what changed. Open it any time from ⓘ › What's new.

**Faster and steadier**
- Replies start sooner: Murmur works out what a message is for and searches your notes at the same time.
- Long conversations stay fast: the history is trimmed in steps, not one message at a time.
- Files can no longer overflow the model: long ones are cut, and Murmur says how much it reads.
- The chat model and Whisper free their video memory when idle, and start again when needed.

**Fixed**
- Changing a model or its settings now really restarts it.
- Stop works right away, even before the reply has started.
- A stopped or failed reply is kept as far as it got, and never confuses the next one.
- Learning about you no longer skips messages.
- Chats and your profile are backed up every day too (not only notes), and a damaged file is restored from the newest backup.
- Downloads are checked against the published file hash.
- Web search can no longer be redirected to pages on your own network.
- The local chat server needs a password only Murmur knows, so other programs and web pages can't use it.

## 0.7.2 — 2026-11-25
- Faster replies: the chat model reuses what it already read instead of reading the whole conversation again.
- Side jobs (titles, learning) wait until a reply is done and never slow it down.
- A damaged notes file is set aside and restored from the newest backup instead of being lost.
- The memory index is smaller and saves faster.
- Deleting a chat deletes its attachments.
- "Remind me…" without a time now asks when, instead of guessing.
- A save makes one note, not extra ones nobody asked for.
