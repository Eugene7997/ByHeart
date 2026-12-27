# App: start

The user opens ByHeart.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Window as Main window<br/>main.tsx, ScriptLoader.tsx, MicStatus.tsx, ModelPicker.tsx
    participant Main as Main process<br/>main.ts, speechSessionIpc.ts, selectRecognizer.ts, whisperServer.ts
    participant Whisper as Whisper server<br/>separate program

    User->>Main: open app
    Main->>Window: create window
    Main->>Window: load UI
    Window->>Window: pick view from window.uiView
    par load chosen model
        Window->>Main: speech.loadModel
        Main-)Whisper: launch
        Main->>Whisper: poll until it answers
        Main-->>Window: loaded
    and get ready for a script
        Window->>Main: scripts.acceptedFileTypes
        Main-->>Window: file types
        Window->>Window: detect mics
    end
```

1. [main.ts:47](../../src/electron/main.ts#L47) Electron ready. App begin here.
2. [main.ts:48](../../src/electron/main.ts#L48) Make main window.
3. [main.ts:51](../../src/electron/main.ts#L51) Load UI. Dev = Vite server, packaged = built file.
4. [main.tsx:8](../../src/ui/main.tsx#L8) Same UI code for both windows. This one say main, so show App.
5. [ModelPicker.tsx:34](../../src/ui/voice/ModelPicker.tsx#L34) Load chosen model early, so Start reading not slow. UI ask, because only UI know the chosen model.
6. [speechSessionIpc.ts:33](../../src/electron/voice/speechSessionIpc.ts#L33) For whisper, this launch server.
7. [whisperServer.ts:90](../../src/electron/voice/whisper/whisperServer.ts#L90) Keep asking until server answer. Give up after 30 s, or right away if server die.
8. Picker turn on. Fail? Show error next to picker. Start reading try again.
9. [ScriptLoader.tsx:27](../../src/ui/scripts/ScriptLoader.tsx#L27) Ask which files allowed.
10. [scriptIpc.ts:38](../../src/electron/scripts/scriptIpc.ts#L38) Give list. Drag and drop stay off until this arrive.
11. [MicStatus.tsx:64](../../src/ui/voice/MicStatus.tsx#L64) Find mics, show picker at bottom. Check again on every plug or unplug.

## Notes

- Preload not shown. It only pass messages through.
- `par` = parallel. Both parts happen at same time, so step 9 not wait for step 8.
- Diagram show whisper, the default model. Sherpa run in own process too, launched by Electron. It send message when loaded, no polling. In main process, loading would freeze the window.
- Reader pick other model later? Steps 5 to 8 again, but old model unload first.
