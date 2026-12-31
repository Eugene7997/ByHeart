# Architecture

How ByHeart works today, and why. Update this page in the same pull request as a change that makes it wrong.

ByHeart is a Windows teleprompter that follows the reader's voice. Three needs shape the design:

- **Private and offline.** Speech recognition runs on the reader's computer.
- **Live.** The script has to move while the reader is still speaking.
- **Hidden from screen share.** The reader can present without the audience seeing the script.

## The parts

```mermaid
flowchart LR
    Mic([Microphone])

    subgraph UI[Electron windows, React]
        Main[Main window<br/>script and matcher]
        Overlay[Overlay<br/>hidden mode]
    end

    MainProcess[Main process<br/>files, shortcuts, speech sessions]

    subgraph Models[Speech models, one at a time]
        Whisper[whisper-server<br/>default]
        Sherpa[sherpa process]
    end

    Mic -->|sound| Main
    Main -->|audio| MainProcess
    MainProcess -->|recent words| Main
    MainProcess <-->|localhost HTTP| Whisper
    MainProcess <-->|messages| Sherpa
    Main <-->|progress and jumps, through the main process| Overlay
```

| Part | Job | Code |
|---|---|---|
| Main window | Shows the script, opens the mic, runs the matcher. Owns the next word, even when hidden | [src/ui](../src/ui) |
| Overlay | Shows the current and next line in hidden mode | [src/ui/hiddenMode](../src/ui/hiddenMode) |
| Main process | Ingests files, registers shortcuts, passes audio to the chosen model | [src/electron](../src/electron) |
| Speech model | Turns audio into recent words, in its own process | [src/electron/voice](../src/electron/voice) |

Types used by both sides live in [src/shared](../src/shared). Speech model setup lives in [scripts](../scripts).

## From voice to script movement

1. The main window records the mic as 16 kHz mono audio, and sends a batch every 100 ms.
2. The main process passes it to the recognizer. Whisper transcribes the newest 3 seconds in a loop. Sherpa streams.
3. The recognizer returns recent words. They may repeat old words, and the last one may be half heard.
4. The [matcher](../src/ui/teleprompter/scriptMatcher.ts) finds them in the script and moves the next word.

The matcher only searches near the next word, up to 8 words ahead. Before it skips any words, the following word must match too. This stops one common word, such as "the", from moving the script too far.

See the full [voice tracking sequence](sequence-diagrams/voice-tracking.md).

## Privacy and security

- Audio and script text are not sent over the internet. `whisper-server` listens on `127.0.0.1` only.
- The main process rejects IPC calls that don't come from ByHeart's own UI ([ipcSecurity.ts](../src/electron/platform/ipcSecurity.ts)).
- The overlay uses Electron's `setContentProtection` to stay out of screen capture.

To see other privacy and security risks, check README which lists them under [known limitations](../README.md#known-limitations).

## Testing

- Unit tests (`npm test`) cover ingestion, the matcher, line wrapping, IPC checks and the recognizers.
- An eval (`npm run eval`) plays speech to the real whisper model and scores how well voice tracking follows it. It has one case so far, with a computer voice, and does not cover sherpa.

## Decisions

| ADR | Decision |
|---|---|
| [1](adr/0001-run-speech-recognition-locally.md) | Run speech recognition locally with whisper.cpp |
| [2](adr/0002-name-ipc-channels-after-window-methods.md) | Name IPC channels after their window methods |
| [3](adr/0003-group-files-by-feature.md) | Group files by feature |
| [4](adr/0004-wrap-overlay-lines-with-canvas.md) | Wrap overlay lines with canvas, not the browser |
| [5](adr/0005-use-aria-lightly.md) | Use ARIA lightly |
| [6](adr/0006-use-nsis-for-windows-installer.md) | Use NSIS for the installer, and a zip for no install |
| [7](adr/0007-ship-visual-cpp-runtime-dlls.md) | Ship the Visual C++ runtime next to `whisper-server` |
| [8](adr/0008-release-for-windows-only.md) | Release for Windows only for now |

Each ADR describes the code on its date, so some names have changed since. When a decision changes, add a new ADR and mark the old one as superseded.

## More detail

- [Class diagrams](class-diagrams.md)
- [Sequence diagrams](sequence-diagrams)
- [README](../README.md) for setup, commands and known limitations
