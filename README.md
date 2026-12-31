<div align="center">

<img src="icon.png" alt="ByHeart icon" width="112">

# ByHeart

**A Windows teleprompter**

[Using ByHeart](#using-byheart) · [Developing ByHeart](#developing-byheart) · [Architecture](docs/architecture.md)

</div>

## Demo

https://github.com/user-attachments/assets/910e6b37-3d4d-48f3-a7b8-aff48c8a698f

## Main Features

- **Voice tracking.** The script scrolls and words match as you read aloud. Matches your pace when you pause, slow down, or speed up.
- **Hidden Overlay.** Hidden mode shows your script in a thin strip at the top of your screen. Screen share can't see it.
- **Private by design.** Everything runs on your computer, no internet needed. Your voice and script are never uploaded off-site.

## Using ByHeart

### Install

There is no public release yet. For now, [run it from source](#quick-start).

### Read a script

Open a `.txt` script (up to 5 MB), click **Start reading**, and read aloud.

### Present with hidden mode

Click **Hidden mode** to swap the main window for the overlay. These shortcuts work while any app is in focus:

| Action | Shortcut |
|---|---|
| Next line | `Ctrl+Alt+Down` |
| Previous line | `Ctrl+Alt+Up` |
| Leave hidden mode | `Ctrl+Alt+H` |

Test hidden mode with your own meeting app before an important call.

### Known limitations

- **Windows only:** ByHeart does not support macOS or Linux.
- **Language:** English only. ByHeart rejects a script that is mostly in another language, but may miss very short ones.
- **Numbers:** Some speech models write a spoken number as "100", others as "one hundred". It only matches if your script uses the same form. If a number doesn't match, try the other form.
- **Skipping ahead:** If you skip more than 7 words at once, voice tracking can lose your place. Step to the right line by hand in hidden mode.
- **Physical cameras:** Hidden mode only hides the overlay from screen capture software. A separate physical device pointed at your screen, such as a phone or camera, can still film it.
- **Local access:** While `whisper-server` runs, another program on your computer could send it requests, because it has no login.

### Troubleshooting

| Problem | Try this |
|---|---|
| The script doesn't move | Check that your system allows ByHeart to use the microphone, and that the microphone named at the bottom of the window is the one you want. To pick another one, click **Stop** first. The **Heard** text under the script shows what was recognized. |
| ByHeart lost your place | In hidden mode, step to the right line with the shortcuts. |
| Hidden mode says a shortcut is already used | Close the other app that uses it, then try again. |

## Developing ByHeart

Built with Electron, React, TypeScript and Vite.

### Quick start

You need Windows, [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.13 or newer.

```sh
git clone https://github.com/Eugene7997/ByHeart.git
cd ByHeart
npm install
npm run setup:whisper
npm run setup:sherpa # optional
npm run dev
```

`setup:whisper` downloads [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and the `base.en-q5_1` model into `resources/whisper/`. If it warns about missing Visual C++ DLLs, you can usually ignore it unless you are building an installer.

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
| `npm test` | Runs the unit tests once |
| `npm run test:watch` | Reruns the unit tests as you edit |
| `npm run eval` | Scores voice tracking with the real whisper model. WIP early prototype for wiring setup |
| `npm run lint` | Runs ESLint |
| `npm run build` | Type checks and builds the UI |
| `npm run transpile:electron` | Type checks and compiles the main process |

### Build installers

Run `npm run setup:whisper` and `npm run setup:sherpa` first, because the installer bundles both models. Of the whisper models, only `base.en-q5_1` is bundled to keep it lean. Output goes to `dist/`.

| Command | Output |
|---|---|
| `npm run dist:win` | Windows installer, and a zip that runs without installing |
| `npm run dist:dir` | Unpacked app, for testing |

- You can also build the installer with GitHub Actions. You need write access to the repo. Run `gh workflow run dist-windows.yml --ref your-branch`, then download `ByHeart-windows` from the finished run.
- Building the installer locally needs the Visual Studio C++ build tools. `setup:whisper` copies the Visual C++ runtime from them, so ByHeart also works on PCs without it.
- To use the zip, extract all of it, then run `ByHeart.exe`.
- The builds are not signed. If SmartScreen warns you, click **More info > Run anyway**.

### Test the installer

`npm run test:installer` tests the installer and zip from `npm run dist:win` on a clean Windows 11 PC, which is a VM inside Docker. ByHeart follows a recorded voice with both models, and the hidden mode shortcuts are pressed.

- It needs Docker Desktop with the WSL 2 backend, and 6 GB of free memory.
- The first run downloads and installs Windows, which takes about 20 minutes. Later runs reuse the VM.
- To delete the VM and its disk, run `npm run test:installer -- --delete-vm`.
- It does not test a real mic, the SmartScreen warning, or whether screen share can see the overlay.

### Architecture

See the [architecture overview](docs/architecture.md). It explains how ByHeart works, where the code lives, and the decisions behind it.

### Contributing

Found a bug or have an idea? [Open an issue](https://github.com/Eugene7997/ByHeart/issues). Before opening a pull request, run `npm run lint`, `npm run build` and `npm run transpile:electron`.

## License

ByHeart's own code is licensed under [Apache 2.0](LICENSE).

ByHeart is built with these projects, [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [OpenAI Whisper](https://github.com/openai/whisper), [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), [Electron](https://github.com/electron/electron) and [React](https://github.com/react/react).
