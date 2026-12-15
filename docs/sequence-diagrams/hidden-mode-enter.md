# Hidden mode: enter

The reader clicks Hidden mode while a script is loaded.

```mermaid
sequenceDiagram
    autonumber
    actor Reader
    participant Overlay as Overlay window<br/>Overlay.tsx
    participant Main as Main process<br/>hiddenMode.ts
    participant Teleprompter as Main window<br/>Teleprompter.tsx

    Reader->>Teleprompter: click Hidden mode
    Teleprompter->>Main: hiddenMode.enter (paragraphs, progress)
    Main->>Main: register global shortcuts
    Main->>Main: save session
    Main->>Overlay: create overlay
    Main->>Teleprompter: hide main window
    Main-->>Teleprompter: ok

    par fill overlay
        Overlay->>Main: hiddenMode.currentSession
        Main-->>Overlay: paragraphs and progress
        Overlay->>Main: hiddenMode.shortcuts
        Main-->>Overlay: shortcuts
        Overlay->>Overlay: wrap script into lines and show
    and follow the reader
        opt voice tracking is off
            Teleprompter->>Teleprompter: turn on voice tracking
        end
    end
```

1. [Teleprompter.tsx:194](../../src/ui/teleprompter/Teleprompter.tsx#L194) Reader click button.
2. [Teleprompter.tsx:150](../../src/ui/teleprompter/Teleprompter.tsx#L150) Send script and current position to main.
3. [hiddenMode.ts:182](../../src/electron/hiddenMode/hiddenMode.ts#L182) Grab 3 shortcuts. Other app has one? Give back error, stay in main window.
4. [hiddenMode.ts:189](../../src/electron/hiddenMode/hiddenMode.ts#L189) Main remember script and position. Overlay ask for it later.
5. [hiddenMode.ts:190](../../src/electron/hiddenMode/hiddenMode.ts#L190) Make strip at top of screen. Always on top, hidden from screen share.
6. [hiddenMode.ts:194](../../src/electron/hiddenMode/hiddenMode.ts#L194) Hide main window. It still run in background.
7. [hiddenMode.ts:195](../../src/electron/hiddenMode/hiddenMode.ts#L195) Tell main window it worked.
8. [Overlay.tsx:48](../../src/ui/hiddenMode/Overlay.tsx#L48) Overlay loaded, ask for script.
9. [hiddenMode.ts:213](../../src/electron/hiddenMode/hiddenMode.ts#L213) Give saved script and position.
10. [Overlay.tsx:53](../../src/ui/hiddenMode/Overlay.tsx#L53) Ask shortcut keys, for button hints.
11. [hiddenMode.ts:222](../../src/electron/hiddenMode/hiddenMode.ts#L222) Give shortcut keys.
12. [Overlay.tsx:66](../../src/ui/hiddenMode/Overlay.tsx#L66) Cut script into lines that fit strip. Show current and next line.
13. [Teleprompter.tsx:159](../../src/ui/teleprompter/Teleprompter.tsx#L159) Turn mic on if off. Mic fail? Error show in hidden main window, so reader not see it.

## Notes

- On macOS, some screen share apps may still see overlay.
- Voice tracking steps: see [voice-tracking.md](voice-tracking.md).
- Preload not shown. It only pass messages through.
- `par` = parallel. Both parts happen at same time, so step 13 not wait for step 12.
