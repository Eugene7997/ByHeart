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
        Reader->>Overlay: move mouse onto X
        Overlay->>Main: hiddenMode.setOverlayToBeClickThrough (false)
        Reader->>Overlay: click X
        Overlay->>Main: hiddenMode.exit
    end

    Main->>Main: release global shortcuts
    Main->>Main: forget overlay and session
    Main->>Overlay: close
    Main->>Teleprompter: show and focus main window
```

1. [hiddenMode.ts:127](../../src/electron/hiddenMode/hiddenMode.ts#L127) Reader press shortcut. Go straight to main.
2. [Overlay.tsx:131](../../src/ui/hiddenMode/Overlay.tsx#L131) Overlay ignore clicks but still see mouse move. So it know mouse is on X.
3. [hiddenMode.ts:232](../../src/electron/hiddenMode/hiddenMode.ts#L232) Main make overlay take clicks.
4. [Overlay.tsx:133](../../src/ui/hiddenMode/Overlay.tsx#L133) Reader click X.
5. [hiddenMode.ts:218](../../src/electron/hiddenMode/hiddenMode.ts#L218) Main get exit message. Same exit code as shortcut.
6. [hiddenMode.ts:153](../../src/electron/hiddenMode/hiddenMode.ts#L153) Give shortcuts back to other apps.
7. [hiddenMode.ts:155](../../src/electron/hiddenMode/hiddenMode.ts#L155) Clear first, so closing overlay not run exit twice.
8. [hiddenMode.ts:158](../../src/electron/hiddenMode/hiddenMode.ts#L158) Close strip.
9. [hiddenMode.ts:162](../../src/electron/hiddenMode/hiddenMode.ts#L162) Main window back, at same reading position.

## Notes

- Mouse leave X without click? Overlay go back to click-through.
- On Linux, X probably not clickable (not tested). Electron only report mouse moves to click-through windows on Windows and macOS. Shortcut still work.
- Voice tracking not turned off by exit. Mic on before = mic still on after.
- Overlay closed some other way? Same exit code run.
- Preload not shown. It only pass messages through.
