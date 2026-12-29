# Hidden mode: exit

The reader presses Ctrl+Alt+H, or clicks the X on the overlay.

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

1. [hiddenMode.ts:139](../../src/electron/hiddenMode/hiddenMode.ts#L139) Reader press shortcut. Go straight to main.
2. [Overlay.tsx:148](../../src/ui/hiddenMode/Overlay.tsx#L148) Overlay ignore clicks but still see mouse move. So it know mouse is on X.
3. [hiddenMode.ts:244](../../src/electron/hiddenMode/hiddenMode.ts#L244) Main make overlay take clicks.
4. [Overlay.tsx:150](../../src/ui/hiddenMode/Overlay.tsx#L150) Reader click X.
5. [hiddenMode.ts:230](../../src/electron/hiddenMode/hiddenMode.ts#L230) Main get exit message. Same exit code as shortcut.
6. [hiddenMode.ts:165](../../src/electron/hiddenMode/hiddenMode.ts#L165) Give shortcuts back to other apps.
7. [hiddenMode.ts:167](../../src/electron/hiddenMode/hiddenMode.ts#L167) Clear first, so closing overlay not run exit twice.
8. [hiddenMode.ts:170](../../src/electron/hiddenMode/hiddenMode.ts#L170) Close strip.
9. [hiddenMode.ts:174](../../src/electron/hiddenMode/hiddenMode.ts#L174) Main window back, at same reading position.

## Notes

- Mouse leave X without click? Overlay go back to click-through.
- Voice tracking not turned off by exit. Mic on before = mic still on after.
- Overlay closed some other way? Same exit code run.
- Preload not shown. It only pass messages through.
