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

1. [hiddenMode.ts:140](../../src/electron/hiddenMode/hiddenMode.ts#L140) Reader press shortcut. Go straight to main.
2. [Overlay.tsx:151](../../src/ui/hiddenMode/Overlay.tsx#L151) Overlay ignore clicks but still see mouse move. So it know mouse is on X.
3. [hiddenMode.ts:245](../../src/electron/hiddenMode/hiddenMode.ts#L245) Main make overlay take clicks.
4. [Overlay.tsx:153](../../src/ui/hiddenMode/Overlay.tsx#L153) Reader click X.
5. [hiddenMode.ts:231](../../src/electron/hiddenMode/hiddenMode.ts#L231) Main get exit message. Same exit code as shortcut.
6. [hiddenMode.ts:166](../../src/electron/hiddenMode/hiddenMode.ts#L166) Give shortcuts back to other apps.
7. [hiddenMode.ts:168](../../src/electron/hiddenMode/hiddenMode.ts#L168) Clear first, so closing overlay not run exit twice.
8. [hiddenMode.ts:171](../../src/electron/hiddenMode/hiddenMode.ts#L171) Close strip.
9. [hiddenMode.ts:175](../../src/electron/hiddenMode/hiddenMode.ts#L175) Main window back, at same reading position.

## Notes

- Mouse leave X without click? Overlay go back to click-through.
- On Linux, X probably not clickable (not tested). Electron only report mouse moves to click-through windows on Windows and macOS. Shortcut still work.
- Voice tracking not turned off by exit. Mic on before = mic still on after.
- Overlay closed some other way? Same exit code run.
- Preload not shown. It only pass messages through.
