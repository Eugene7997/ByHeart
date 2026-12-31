---
status: accepted
date: 2026-12-15
decision-makers: Eugene
commits: "6603189"
confidence: medium (it works well so far, but folder layout is a matter of judgment)
---

# Group files by feature

## Context and Problem Statement

Nearly every file in `src/ui` sat in one flat folder, and `src/electron` was similar. Nothing showed which files belonged together or which feature they served.

## Decision Drivers

- Folder names should say what the app does
- A feature should be easy to trace across both processes
- Keep the real boundary between Electron processes visible

## Considered Options

- **Group by feature inside each process.** Chosen.
- **Keep the flat folders.** No work, but unclear, and worse with every new file.
- **Group by file type** (`components/`, `audio/`, `utils/`). Familiar, but one feature is spread over several folders, and `utils/` tends to become the next messy folder.
- **Group by window, then feature** (`mainWindow/`, `overlayWindow/`). Mirrors how the app runs, but nests deeper.

## Decision Outcome

We keep `electron`, `ui` and `shared` at the top, because they mark a real process boundary. Inside `electron` and `ui`, we group files by feature, because that shows what the app does. A feature that spans both uses the same folder name on both sides.

The layout on the decision date:

```
src/
  shared/         types used by both sides
  electron/
    main.ts       startup and shutdown only
    preload.cts
    scripts/      scriptIpc.ts, ingestion/
    voice/        whisper.ts, whisperIpc.ts
    hiddenMode/   hiddenMode.ts
    platform/     ipcSecurity.ts, uiWindow.ts
  ui/
    main.tsx, App.tsx, App.css, index.css, window.d.ts
    scripts/      ScriptLoader
    teleprompter/ Teleprompter, scriptMatcher.ts
    voice/        micStream.ts, monoPcmTap, whisperWav.ts
    hiddenMode/   Overlay, lineWrap.ts, formatAcceleratorForDisplay.ts
    text/         splitTextIntoWords.ts
```

- `platform/` holds Electron code that no single feature owns.
- `text/` holds [splitTextIntoWords.ts](../../src/ui/text/splitTextIntoWords.ts), so the overlay does not depend on the teleprompter.

### Consequences

Good:

- A feature has the same folder name in both processes.
- `main.ts` only handles startup and shutdown.

Bad:

- Some folders hold a single file, such as `electron/hiddenMode/` and `ui/text/`.
- Import paths are longer.
- `main.ts` and `preload.cts` must stay at the root of `src/electron`. `package.json` points to `dist-electron/main.js`, and `preloadFor` looks for `preload.cjs` one folder above `platform/`.
- `tsc` does not delete old output. After moving files, clear `dist-electron` before packaging, or the stale files ship too.

### Confirmation

Nil

## Revisit When

- A feature no longer fits in one folder name on both sides.
- We fix the audio worklet types. Worklets run in their own environment, and `@types/audioworklet` conflicts with the DOM types. The worklet files would move to `src/audioWorklets/`, with their own `tsconfig.json` without the `DOM` lib.
