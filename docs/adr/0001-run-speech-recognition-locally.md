---
status: accepted
date: 2026-12-04 (recorded 2026-12-31)
decision-makers: Eugene
commits: 8a65040 (first version), 4bc9c5f (whisper-server replaces whisper-cli), c373ac2 (SpeechRecognizer interface), 15682ae (adds sherpa)
confidence: medium (running locally is a firm choice, but whisper as the default is tested on one computer voice and not compared with sherpa)
---

# Run speech recognition locally with whisper.cpp

## Context and Problem Statement

Voice tracking needs recent words while the reader is still speaking. ByHeart also promises that voice and script never leave the computer, and that it works offline right after install. Whisper can't stream. It transcribes a finished piece of audio, so following a reader live takes extra work.

## Decision Drivers

- Private: no audio leaves the computer
- Offline right after install
- Fast enough to follow a reader live
- Installer size

## Considered Options

- **whisper.cpp as a local server, with the compressed model bundled.** Chosen.
- **Web Speech API.** Built into Chromium, with no model to ship. But it needs Google's speech servers and a key that Electron does not include, so it fails with a `network` error. Where it does work, it sends audio to Google.
- **Cloud speech APIs.** They stream well. But they send the reader's voice to another company, need internet and API keys, and cost money per minute.
- **Whisper as WASM in the UI.** No separate program to ship. But we expected it to be several times slower (not measured), and it would compete with the UI for resources.
- **`whisper-cli`, one run per piece of audio.** Our first version. Simple, with no server to manage, but it starts a new process and loads the model on every call.
- **Download the model on first run.** Smaller installer, but the first run needs internet and a download screen.
- **Bundle the full `base.en` model.** Slightly more accurate, but about 148 MB instead of 57 MB.

## Decision Outcome

We run [whisper.cpp](https://github.com/ggml-org/whisper.cpp) on the reader's computer as the default model, because it is private, works offline, and is fast enough once the model stays loaded.

- It runs as `whisper-server`, a separate process that listens on `127.0.0.1` only.
- We send it the newest 3 seconds of audio in a loop, and pause while the reader is silent ([whisperRecognizer.ts](../../src/electron/voice/whisper/whisperRecognizer.ts)).
- The installer bundles the compressed `base.en-q5_1` model (about 57 MB).
- Each model sits behind the `SpeechRecognizer` interface ([speechRecognizer.ts](../../src/electron/voice/speechRecognizer.ts)). Sherpa, which can stream, is the second model.

### Consequences

Good:

- Voice tracking works offline, and no audio is sent over the internet.
- Whisper runs outside the UI, so a crash does not take down the app.
- A new model only has to implement `SpeechRecognizer`. The matcher does not change.

Bad:

- Bundling the models makes the download large.
- `.en` models only understand English.
- Recent words overlap between passes. The matcher has to handle repeated and half-heard words.
- We ship a separate program and the runtime files it needs. See [ADR 7](0007-ship-visual-cpp-runtime-dlls.md).
- `whisper-server` has no login. Another program on the same computer could send it requests while it runs.

### Confirmation

- **Speed:** limiting whisper to about 5 seconds of audio context cut a 3 second call from about 600 ms to 140 ms on the development PC. A lower limit made it repeat itself.
- **Accuracy:** in 9 eval runs on 2026-12-20 and 2026-12-21, 8 marked 94.7% of the words correctly and 1 marked 100%. The eval has one case, read by a computer voice, and does not cover sherpa.

## Revisit When

- Electron supports speech recognition on the device.
- An eval compares both models, and sherpa follows readers better. It could then become the default.

## More Information

The main choice was made on 2026-12-04, when we also looked at the Web Speech API and kept whisper.cpp. Later choices built on it:

- 2026-12-07: `whisper-server` replaced `whisper-cli`.
- 2026-12-19: we added the `SpeechRecognizer` interface and sherpa.
