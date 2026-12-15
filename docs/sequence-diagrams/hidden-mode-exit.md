# Hidden mode: exit

The reader presses Ctrl+Alt+H, or clicks the X on the overlay. On macOS, Cmd replaces Ctrl.

```mermaid
sequenceDiagram
    autonumber
    actor Reader
    participant Overlay as Overlay window<br/>Overlay.tsx
    participant Main as Main process<br/>hiddenMode.ts
    participant Teleprompter as Main window (hidden)<br/>Teleprompter.tsx

    alt shortcut
        Reader->>Main: global shortcut
    else X button
        Reader->>Overlay: click X
        Overlay->>Main: hiddenMode.exit
    end

    Main->>Main: release global shortcuts
    Main->>Main: forget overlay and session
    Main->>Overlay: close
    Main->>Teleprompter: show and focus main window
```

1. [hiddenMode.ts:121](../../src/electron/hiddenMode/hiddenMode.ts#L121) Reader press shortcut. Go straight to main.
2. [Overlay.tsx:131](../../src/ui/hiddenMode/Overlay.tsx#L131) Reader click X.
3. [hiddenMode.ts:212](../../src/electron/hiddenMode/hiddenMode.ts#L212) Main get exit message. Same exit code as shortcut.
4. [hiddenMode.ts:147](../../src/electron/hiddenMode/hiddenMode.ts#L147) Give shortcuts back to other apps.
5. [hiddenMode.ts:149](../../src/electron/hiddenMode/hiddenMode.ts#L149) Clear first, so closing overlay not run exit twice.
6. [hiddenMode.ts:152](../../src/electron/hiddenMode/hiddenMode.ts#L152) Close strip.
7. [hiddenMode.ts:156](../../src/electron/hiddenMode/hiddenMode.ts#L156) Main window back, at same reading position.

## Notes

- Voice tracking not turned off by exit. Mic on before = mic still on after.
- Overlay closed some other way? Same exit code run.
- Preload not shown. It only pass messages through.
