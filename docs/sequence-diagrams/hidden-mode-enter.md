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
    Main->>Overlay: create click-through overlay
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

1. [Teleprompter.tsx:198](../../src/ui/teleprompter/Teleprompter.tsx#L198) Reader click button.
2. [Teleprompter.tsx:156](../../src/ui/teleprompter/Teleprompter.tsx#L156) Send script and current position to main.
3. [hiddenMode.ts:201](../../src/electron/hiddenMode/hiddenMode.ts#L201) Grab 3 shortcuts. Other app has one? Give back error, stay in main window.
4. [hiddenMode.ts:208](../../src/electron/hiddenMode/hiddenMode.ts#L208) Main remember script and position. Overlay ask for it later.
5. [hiddenMode.ts:209](../../src/electron/hiddenMode/hiddenMode.ts#L209) Make strip at top of screen. Always on top, hidden from screen share. Clicks pass through to app underneath.
6. [hiddenMode.ts:213](../../src/electron/hiddenMode/hiddenMode.ts#L213) Hide main window. It still run in background.
7. [hiddenMode.ts:214](../../src/electron/hiddenMode/hiddenMode.ts#L214) Tell main window it worked.
8. [Overlay.tsx:68](../../src/ui/hiddenMode/Overlay.tsx#L68) Overlay loaded, ask for script.
9. [hiddenMode.ts:232](../../src/electron/hiddenMode/hiddenMode.ts#L232) Give saved script and position.
10. [Overlay.tsx:73](../../src/ui/hiddenMode/Overlay.tsx#L73) Ask shortcut keys, for button hints.
11. [hiddenMode.ts:248](../../src/electron/hiddenMode/hiddenMode.ts#L248) Give shortcut keys.
12. [Overlay.tsx:86](../../src/ui/hiddenMode/Overlay.tsx#L86) Cut script into lines that fit strip. Show current and next line.
13. [Teleprompter.tsx:164](../../src/ui/teleprompter/Teleprompter.tsx#L164) Turn mic on if off. Mic fail? Error text show in hidden main window, overlay show red crossed mic.

## Notes

- On macOS, some screen share apps may still see overlay.
- How X still get clicked: see [hidden-mode-exit.md](hidden-mode-exit.md).
- Voice tracking steps: see [voice-tracking.md](voice-tracking.md).
- Preload not shown. It only pass messages through.
- `par` = parallel. Both parts happen at same time, so step 13 not wait for step 12.
