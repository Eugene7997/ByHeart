# Hidden mode: step one line

The reader presses Ctrl+Alt+Down (next line) or Ctrl+Alt+Up (previous line) while the overlay is showing.

```mermaid
sequenceDiagram
    autonumber
    actor Reader
    participant Overlay as Overlay window<br/>Overlay.tsx
    participant Main as Main process<br/>hiddenMode.ts
    participant Teleprompter as Main window (hidden)<br/>Teleprompter.tsx

    Reader->>Main: global shortcut
    Main-)Overlay: hiddenMode.onLineDirectionShortcut (1 or -1)
    Overlay->>Overlay: find first word of target line
    Overlay->>Overlay: show target line immediately

    Overlay-)Main: hiddenMode.jumpVoiceTrackingTo (wordIndex)
    Main-)Teleprompter: hiddenMode.onJumpFromOverlay (wordIndex)
    Teleprompter->>Teleprompter: jumpReaderTo(wordIndex)

    opt nextWordIndex changed
        Teleprompter-)Main: hiddenMode.reportProgressToOverlay (progress)
        Main->>Main: save progress in session
        Main-)Overlay: hiddenMode.onProgressFromMainWindow (progress)
        Overlay->>Overlay: show reported progress
    end
```

1. [hiddenMode.ts:137](../../src/electron/hiddenMode/hiddenMode.ts#L137) Reader press shortcut. Down = next line, up = previous.
2. [hiddenMode.ts:124](../../src/electron/hiddenMode/hiddenMode.ts#L124) Main tell overlay which way to go.
3. [Overlay.tsx:98](../../src/ui/hiddenMode/Overlay.tsx#L98) Overlay pick target line, get its first word. Already at first/last line? Stay, go to start of same line.
4. [Overlay.tsx:106](../../src/ui/hiddenMode/Overlay.tsx#L106) Show new line now. No wait for main window, so feel instant.
5. [Overlay.tsx:107](../../src/ui/hiddenMode/Overlay.tsx#L107) Overlay tell main: reader now at this word.
6. [hiddenMode.ts:224](../../src/electron/hiddenMode/hiddenMode.ts#L224) Main pass word to hidden main window.
7. [Teleprompter.tsx:91](../../src/ui/teleprompter/Teleprompter.tsx#L91) Move reading position there. Unread words jumped over = skipped.
8. [Teleprompter.tsx:69](../../src/ui/teleprompter/Teleprompter.tsx#L69) Position changed? Report new position back. Same position = no report, stop here.
9. [hiddenMode.ts:218](../../src/electron/hiddenMode/hiddenMode.ts#L218) Main remember latest position.
10. [hiddenMode.ts:219](../../src/electron/hiddenMode/hiddenMode.ts#L219) Main send position to overlay.
11. [Overlay.tsx:66](../../src/ui/hiddenMode/Overlay.tsx#L66) Overlay use position from main window. Main window is the boss.

## Notes

- Preload not shown. It only pass messages through.
