# Voice tracking: follow the reader

The reader clicks Start reading, reads aloud, then clicks Stop. Entering hidden mode also turns voice tracking on.

```mermaid
sequenceDiagram
    autonumber
    actor Reader
    participant Teleprompter as Main window<br/>Teleprompter.tsx, speechSession.ts
    participant Mic as Microphone<br/>micStream.ts
    participant Main as Main process<br/>speechSessionIpc.ts
    participant Model as Speech model<br/>whisper/ or sherpa/

    Reader->>Teleprompter: click Start reading
    Teleprompter->>Mic: open mic
    Teleprompter->>Main: speech.openSession
    Main->>Model: openSession(recentWordsReceiver)

    loop every 100 ms while listening
        Mic->>Teleprompter: batch of sound
        Teleprompter-)Main: speech.acceptAudio (samples)
        Main->>Model: acceptAudio(samples)
    end

    loop when model hear new words
        Model-)Main: onRecentWords(recentWords)
        Main-)Teleprompter: speech.onRecentWords (recentWords)
        Teleprompter->>Teleprompter: alignRecentWordsAndMarkRead(recentWords)
        opt nextWordIndex changed
            Teleprompter-)Main: hiddenMode.reportProgressToOverlay (progress)
            Teleprompter-)Main: speech.acceptHint (wordsAlreadyRead)
        end
    end

    Reader->>Teleprompter: click Stop
    Teleprompter->>Main: speech.closeSession
    Teleprompter->>Mic: release mic
```

1. [Teleprompter.tsx:183](../../src/ui/teleprompter/Teleprompter.tsx#L183) Reader click button.
2. [Teleprompter.tsx:134](../../src/ui/teleprompter/Teleprompter.tsx#L134) Ask for chosen mic, or default if none chosen or it is unplugged. Not allowed? Show error, stop.
3. [speechSession.ts:8](../../src/ui/voice/speechSession.ts#L8) Wait until model loaded. Load fail? Show error, mic off.
4. [speechSessionIpc.ts:41](../../src/electron/voice/speechSessionIpc.ts#L41) Get model, then open session. Main not know which model. Only [selectRecognizer.ts](../../src/electron/voice/selectRecognizer.ts) know.
5. [micStream.ts:90](../../src/ui/voice/micStream.ts#L90) Sound keep coming in, silence too.
6. [speechSession.ts:13](../../src/ui/voice/speechSession.ts#L13) Pass it on.
7. [speechSessionIpc.ts:54](../../src/electron/voice/speechSessionIpc.ts#L54) Model decide what to do with it. See below.
8. [speechSessionIpc.ts:15](../../src/electron/voice/speechSessionIpc.ts#L15) Only newest words. Can repeat old words.
9. Same line. Send to main window.
10. [Teleprompter.tsx:109](../../src/ui/teleprompter/Teleprompter.tsx#L109) Find heard words in script, move position. No match? Stay.
11. [Teleprompter.tsx:69](../../src/ui/teleprompter/Teleprompter.tsx#L69) Tell main new position. Not in hidden mode? Main ignore it.
12. [Teleprompter.tsx:84](../../src/ui/teleprompter/Teleprompter.tsx#L84) Hint for model. Whisper use it as prompt. Sherpa ignore it.
13. [Teleprompter.tsx:183](../../src/ui/teleprompter/Teleprompter.tsx#L183) Reader click button again.
14. [Teleprompter.tsx:104](../../src/ui/teleprompter/Teleprompter.tsx#L104) Close session. Late words thrown away.
15. Same line. Turn mic off.

## What each model do with sound

- Whisper cannot stream. [whisperRecognizer.ts:50](../../src/electron/voice/whisper/whisperRecognizer.ts#L50) Keep newest 3 seconds. [whisperRecognizer.ts:59](../../src/electron/voice/whisper/whisperRecognizer.ts#L59) Not silent? Send it to whisper server again and again.
- Sherpa can stream. [sherpaModel.ts:51](../../src/electron/voice/sherpa/sherpaModel.ts#L51) Decode right away, text grow word by word. Happen in sherpa process, [sherpaRecognizer.ts:104](../../src/electron/voice/sherpa/sherpaRecognizer.ts#L104) only pass sound there.

## Add new model

1. Make folder in `src/electron/voice/`. Implement `SpeechRecognizer` from [speechRecognizer.ts](../../src/electron/voice/speechRecognizer.ts). Last word in `onRecentWords` can be half heard, matcher handle it.
2. Add one line to `lazilyImportedRecognizers` in [selectRecognizer.ts](../../src/electron/voice/selectRecognizer.ts).
3. Add name to `ModelName` in [speechApi.d.ts](../../src/shared/speechApi.d.ts) and label to `MODEL_LABELS` in [ModelPicker.tsx](../../src/ui/voice/ModelPicker.tsx). Then pick it in the app.
4. Want it in installer? Add model files to `extraResources` in `electron-builder.json`.

## Notes

- Model fail or mic unplugged while listening? Show error, mic off, position kept. In hidden mode, overlay stay open and show red crossed mic. Line step still work.
- What overlay do after step 11: see [hidden-mode-line-step.md](hidden-mode-line-step.md) steps 9 to 11.
- Preload not shown. It only pass messages through.
