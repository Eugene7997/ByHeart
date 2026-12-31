---
status: accepted
date: 2026-12-15
decision-makers: Eugene
commits: 4708a98
confidence: high (the compiler catches a wrong channel name)
---

# Name IPC channels after their window methods

## Context and Problem Statement

One IPC event had two unrelated names. The channel was `hidden-mode:line-direction`, but the UI called `window.hiddenMode.onLineDirectionShortcut`. Only the preload connected them. Channels were also plain strings, so "Go to definition" stopped at the string, and a typo only showed up when the app ran. ByHeart had 13 channels.

## Decision Drivers

- Easy to trace an event from the UI to the main process
- Catch typos before the app runs
- Little extra code for a small app

## Considered Options

- **Name channels after their window methods, checked by a type.** Chosen.
- **Keep the old names.** No work, but events stay hard to trace.
- **Shared runtime constants.** Electron sandboxes preloads by default, so ours can't import local files at runtime without a bundler. Types disappear at build, so they are safe.
- **A library such as `electron-trpc`.** Too much for 13 channels.

## Decision Outcome

We name every channel `<window object>.<method>`, exactly as the UI calls it, because one name is easy to trace and a type can check it with no runtime code.

| Before | After |
|---|---|
| `hidden-mode:line-direction` | `hiddenMode.onLineDirectionShortcut` |
| `script:ingest-path` | `scripts.ingestDroppedFile` |
| `whisper:transcribe` | `whisper.transcribe` |

The `IpcChannel` type in [ipcChannel.d.ts](../../src/shared/ipcChannel.d.ts) builds the allowed names from the API interfaces. These helpers accept only an `IpcChannel`:

- Preload: `invoke` and `subscribe`
- Main process: `handleFromOurOwnUiOnly` and `sendToWindow`

### Consequences

Good:

- Searching one method name finds the sender, preload, type and listener.
- A new method on an API interface gets its channel name automatically.

Bad:

- Renaming a method means renaming its channel too. The compiler reports the ones that were missed.
- Payload types are not checked. Handlers still validate their arguments.
- Calling `ipcMain.handle`, `webContents.send` or `ipcRenderer` directly skips the check. Helpers must be used.
- Imports inside `src/shared/*.d.ts` need the `.js` ending. Without it, the type silently becomes `any` in the main process, because `skipLibCheck` hides the error.

### Confirmation

`npm run transpile:electron` fails when a helper gets an unknown channel name.

## Revisit When

- Mistakes in payloads, not names, start causing bugs.
