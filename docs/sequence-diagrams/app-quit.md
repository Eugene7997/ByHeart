# App: quit

The user closes the main window.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Main as Main process<br/>main.ts
    participant Whisper as Whisper server<br/>separate program

    User->>Main: close main window
    Main->>Main: app.quit()
    Main->>Main: release all global shortcuts
    Main->>Whisper: kill
```

1. [main.ts:54](../../src/electron/main.ts#L54) Main window gone.
2. [main.ts:33](../../src/electron/main.ts#L33) Quit whole app. Overlay still open? It close too.
3. [main.ts:47](../../src/electron/main.ts#L47) Give shortcuts back to other apps.
4. [whisper.ts:187](../../src/electron/whisper.ts#L187) Stop whisper, or it keep running with no app.

## Notes

- Quit from menu also reach steps 3 and 4.
