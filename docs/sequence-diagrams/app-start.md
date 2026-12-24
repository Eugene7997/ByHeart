# App: start

The user opens ByHeart.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Window as Main window<br/>main.tsx, ScriptLoader.tsx, MicStatus.tsx
    participant Main as Main process<br/>main.ts, selectRecognizer.ts, whisperServer.ts
    participant Whisper as Whisper server<br/>separate program

    User->>Main: open app
    par load speech model
        Main-)Whisper: launch
        Main->>Whisper: poll until it answers
    and show window
        Main->>Window: create window
        Main->>Window: load UI
        Window->>Window: pick view from window.uiView
        Window->>Main: scripts.acceptedFileTypes
        Main-->>Window: file types
        Window->>Window: detect default mic
    end
```

1. [main.ts:50](../../src/electron/main.ts#L50) Electron ready. App begin here.
2. [main.ts:51](../../src/electron/main.ts#L51) Load selected model early, so Start reading not slow. For whisper, this launch server. No wait for it.
3. [whisperServer.ts:89](../../src/electron/voice/whisper/whisperServer.ts#L89) Keep asking until server answer. Give up after 30 s, or right away if server die. Fail? Only log it. Start reading try again.
4. [main.ts:52](../../src/electron/main.ts#L52) Make main window.
5. [main.ts:55](../../src/electron/main.ts#L55) Load UI. Dev = Vite server, packaged = built file.
6. [main.tsx:8](../../src/ui/main.tsx#L8) Same UI code for both windows. This one say main, so show App.
7. [ScriptLoader.tsx:23](../../src/ui/scripts/ScriptLoader.tsx#L23) Ask which files allowed.
8. [scriptIpc.ts:38](../../src/electron/scripts/scriptIpc.ts#L38) Give list. Drag and drop stay off until this arrive.
9. [MicStatus.tsx:59](../../src/ui/voice/MicStatus.tsx#L59) Find default mic, show name at bottom. Check again on every plug or unplug.

## Notes

- Preload not shown. It only pass messages through.
- `par` = parallel. Both parts happen at same time, so step 4 not wait for step 3.
- Diagram show whisper, the default model. `BYHEART_RECOGNIZER=sherpa` load sherpa inside main process instead. No server.
