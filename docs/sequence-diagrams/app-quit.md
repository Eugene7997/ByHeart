# App: quit

The user closes the main window.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Main as Main process<br/>main.ts, selectRecognizer.ts
    participant Whisper as Whisper server<br/>separate program

    User->>Main: close main window
    Main->>Main: app.quit()
    Main->>Main: release all global shortcuts
    Main->>Whisper: kill
```

1. [main.ts:47](../../src/electron/main.ts#L47) Main window gone.
2. [main.ts:32](../../src/electron/main.ts#L32) Quit whole app. Overlay still open? It close too.
3. [main.ts:40](../../src/electron/main.ts#L40) Give shortcuts back to other apps.
4. [main.ts:41](../../src/electron/main.ts#L41) Unload model. For whisper, [whisperServer.ts:187](../../src/electron/voice/whisper/whisperServer.ts#L187) kill server, or it keep running with no app.

## Notes

- Quit from menu also reach steps 3 and 4.
- Step 4 is whisper only. Sherpa live inside main process, so it die with app.
