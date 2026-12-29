<div align="center">

<img src="icon.png" alt="ByHeart icon" width="112">

# ByHeart

**A desktop teleprompter that follows your voice.**

Read your script aloud and it keeps up with you. Everything runs on your computer.

[Using ByHeart](#using-byheart) · [Developing ByHeart](#developing-byheart)

</div>

## Why ByHeart?

- **It follows you.** Pause, slow down or speed up. The script moves when you speak, not on a timer.
- **It stays out of screen share.** Hidden mode shows your script in a thin strip at the top of your screen. Screen share can't see it on Windows and most macOS apps ([details](#known-limitations)).
- **It is private.** Speech recognition works offline. Your voice and your script never leave your computer.

## Using ByHeart

### Install

There is no public release yet. For now, [run it from source](#quick-start).

### Read your first script

1. Save your script as a `.txt` file (up to 5 MB).
2. Drop the file into ByHeart, or click **Open script…**.
3. Click **Start reading** and allow microphone access if asked.
4. Read aloud. The script scrolls to your next word.

Click **Stop** to turn the microphone off, or **Reset** to go back to the first word.

ByHeart uses your system default microphone. To use another one, pick it at the bottom of the window before you start reading. ByHeart remembers your choice.

### Present with hidden mode

Click **Hidden mode**. The main window hides, the overlay appears at the top of your screen, and voice tracking turns on if it was off. If the microphone fails, the overlay shows a red crossed-out microphone. You can still move through the script with the line shortcuts.

These shortcuts work while any app is in focus:

| Action | Windows and Linux | macOS |
|---|---|---|
| Next line | `Ctrl+Alt+Down` | `Cmd+Alt+Down` |
| Previous line | `Ctrl+Alt+Up` | `Cmd+Alt+Up` |
| Leave hidden mode | `Ctrl+Alt+H` | `Cmd+Alt+H` |

Test hidden mode with your own meeting app before an important call.

### Known limitations

- **Screen share on macOS:** some newer capture apps may still show the overlay.
- **Screen share on Linux:** the overlay is not hidden from capture.
- **Language:** English only. ByHeart rejects a script that is mostly in another language, but may miss very short ones.
- **Numbers:** "100" in a script doesn't match "one hundred" spoken aloud. Write numbers as words.

### Troubleshooting

| Problem | Try this |
|---|---|
| The script doesn't move | Check that your system allows ByHeart to use the microphone, and that the microphone named at the bottom of the window is the one you want. To pick another one, click **Stop** first. The **Heard** text under the script shows what was recognized. |
| ByHeart lost your place | In hidden mode, step to the right line with the shortcuts. |
| Hidden mode says a shortcut is already used | Close the other app that uses it, then try again. |

## Developing ByHeart

Built with Electron, React, TypeScript and Vite.

### Quick start

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.13 or newer (22.x), or 24 and up.

```sh
git clone https://github.com/Eugene7997/ByHeart.git
cd ByHeart
npm install
npm run setup:whisper
npm run dev
```

`setup:whisper` downloads [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and the `base.en-q5_1` model into `resources/whisper/`.

On macOS, while this repo is private, it also needs the [GitHub CLI](https://cli.github.com) signed in with `gh auth login`.

### Speech models

| Name | Runs on | Setup |
|---|---|---|
| `whisper` (default) | whisper.cpp, as a local server | `npm run setup:whisper` |
| `sherpa` | [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), streaming | `npm run setup:sherpa` |

Pick one at the bottom right of the main window. ByHeart remembers the choice.

To try another whisper model, run `npm run setup:whisper -- small.en`. ByHeart always prefers `ggml-base.en-q5_1.bin`, so move that file out of `resources/whisper/models/` first. Keep only the model you want in that folder.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs Vite and Electron together |
| `npm run lint` | Runs ESLint |
| `npm run build` | Type checks and builds the UI |
| `npm run transpile:electron` | Type checks and compiles the main process |

### Build installers

Run `npm run setup:whisper` and `npm run setup:sherpa` first, because the installer bundles both models. Of the whisper models, only `base.en-q5_1` is bundled. Output goes to `dist/`.

| Command | Output |
|---|---|
| `npm run dist:win` | Windows installer, and a zip that runs without installing |
| `npm run dist:mac` | macOS DMGs for Apple silicon and Intel |
| `npm run dist:linux` | Linux AppImage |
| `npm run dist:dir` | Unpacked app, for testing |

- On Linux or macOS, build the Windows installer with GitHub Actions. You need write access to the repo. Run `gh workflow run dist-windows.yml --ref your-branch`, then download `ByHeart-windows` from the finished run.
- Building the Windows installer locally needs a Windows PC with the Visual Studio C++ build tools. `setup:whisper` copies the Visual C++ runtime from them, so ByHeart also works on PCs without it.
- To use the zip, extract all of it, then run `ByHeart.exe`.
- The Windows builds are not signed. If SmartScreen warns you, click **More info > Run anyway**.
- macOS builds are ad-hoc signed, not notarized. On first launch, allow the app in **System Settings > Privacy & Security > Open Anyway**.

### Architecture

```
src/
  electron/          main process
    hiddenMode/      overlay window and global shortcuts
    platform/        window loading and IPC security
    scripts/         ingestion of script files
    voice/           recognizers (whisper/, sherpa/) and speech session IPC
  ui/                renderer (React)
    hiddenMode/      overlay view
    scripts/         script loading view
    teleprompter/    script view and the matcher
    voice/           mic stream and speech session
  shared/            types used by both sides
scripts/             speech model setup
docs/                class and sequence diagrams
```

Start with [voice tracking](docs/sequence-diagrams/voice-tracking.md), the core of the app. Then see the [class diagrams](docs/class-diagrams.md) and the other [sequence diagrams](docs/sequence-diagrams).

### Contributing

Found a bug or have an idea? [Open an issue](https://github.com/Eugene7997/ByHeart/issues). Before opening a pull request, run `npm run lint`, `npm run build` and `npm run transpile:electron`.
