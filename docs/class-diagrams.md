# Class diagrams

Which parts of the code know each other. Most boxes are not real classes. UML stereotypes such as `<<module>>` say what they are. See [how to read them](#how-to-read-the-class-diagrams).

Start with the file map. Then open the feature you work on.

- [File map (dependency graph)](#file-map-dependency-graph)
- [Speech recognition, main process](#speech-recognition-main-process)
- [Voice tracking, main window](#voice-tracking-main-window)
- [Ingestion](#ingestion)
- [Hidden mode](#hidden-mode)

For what happen in which order, see [sequence-diagrams](sequence-diagrams).

## File map (dependency graph)

Shows files, not classes. Arrow = imports. Dotted = no import, goes through preload or loaded later.

```mermaid
flowchart TB
    subgraph UI["UI (src/ui)"]
        mainTsx[main.tsx] --> App[App.tsx] --> ScriptLoader[ScriptLoader.tsx] --> Teleprompter[Teleprompter.tsx]
        App --> MicStatus[MicStatus.tsx] --> detectMic[detectMic.ts]
        MicStatus --> MicPicker[MicPicker.tsx] --> chosenMicStorage[chosenMicStorage.ts]
        Teleprompter --> chosenMicStorage
        App --> ModelPicker[ModelPicker.tsx] --> chosenModelStorage[chosenModelStorage.ts]
        mainTsx --> Overlay[Overlay.tsx]
        Teleprompter --> scriptMatcher[scriptMatcher.ts]
        Teleprompter --> micStream[micStream.ts]
        Teleprompter --> speechSession[speechSession.ts]
        micStream --> worklet[monoPcmTap.worklet.ts] --> monoPcmTap[monoPcmTap.ts]
        micStream --> monoPcmTap
        Overlay --> lineWrap[lineWrap.ts]
        scriptMatcher --> splitWords[splitTextIntoWords.ts]
        lineWrap --> splitWords
    end

    preload{{"preload.cts"}}

    subgraph MAIN["Main process (src/electron)"]
        mainTs[main.ts] --> scriptIpc[scriptIpc.ts]
        mainTs --> speechSessionIpc[speechSessionIpc.ts]
        mainTs --> hiddenMode[hiddenMode.ts]
        mainTs -- "unload on quit" --> selectRecognizer[selectRecognizer.ts]
        scriptIpc --> ingestion[ingestion/]
        speechSessionIpc --> selectRecognizer
        selectRecognizer -.-> whisper[whisper/]
        selectRecognizer -.-> sherpa[sherpa/]
    end

    ScriptLoader -. "window.scripts" .-> preload
    Teleprompter -. "window.speech, window.hiddenMode" .-> preload
    speechSession -. "window.speech" .-> preload
    ModelPicker -. "window.speech" .-> preload
    Overlay -. "window.hiddenMode" .-> preload
    preload -. "scripts.*" .-> scriptIpc
    preload -. "speech.*" .-> speechSessionIpc
    preload -. "hiddenMode.*" .-> hiddenMode
```

Left out to keep map small:

- `platform/ipcSecurity.ts`: `scriptIpc.ts`, `speechSessionIpc.ts` and `hiddenMode.ts` all use it to refuse calls not from our own UI.
- `platform/uiWindow.ts`: `main.ts` and `hiddenMode.ts` use it to load UI in a window. `ipcSecurity.ts` use it for the UI address.
- `src/shared/`: types only. Both sides use it.

## How to read the class diagrams

Most code here is functions, not classes. So a box can be one of these. Private members are shown only when they help explain a relationship.

| Label | Meaning |
|---|---|
| `module` | A file with functions. `+` exported, `-` private to the file |
| `interface` | A promise of what something can do |
| `object` | Made by a function, not by `new` |
| `component` | React component |
| `type` | Only data |
| `library` | Not our code |
| no label | Real class |

| Arrow | Meaning |
|---|---|
| `..\|>` | implements |
| `--\|>` | extends |
| `*--` | is made of |
| `-->` | keeps a reference |
| `..>` | uses or creates |

## Speech recognition, main process

```mermaid
classDiagram
    class SpeechRecognizer {
        <<interface>>
        +loadModel() Promise
        +openSession(recentWordsReceiver) SpeechSession
        +unloadModel() void
    }
    class SpeechSession {
        <<interface>>
        +acceptAudio(mono16kHzSamples) void
        +acceptHint(wordsAlreadyRead) void
        +closeAndSendNoMoreWords() void
    }
    class RecentWordsReceiver {
        <<interface>>
        +onRecentWords(recentWords) void
        +onError(error) void
    }
    class speechSessionIpc {
        <<module>>
        +registerSpeechSessionIpc() void
        -passRecentWordsTo(mainWindow) RecentWordsReceiver
    }
    class selectRecognizer {
        <<module>>
        -recognizer SpeechRecognizer
        +loadSelectedRecognizer() Promise~SpeechRecognizer~
        +selectModel(name) void
        +unloadSelectedRecognizer() void
    }
    class WhisperRecognizer {
        <<object>>
    }
    class WhisperSession {
        <<object>>
        -audio RollingSampleBuffer
        -transcribeUntilSilent() Promise
    }
    class SherpaRecognizer {
        <<object>>
        -sherpaProcess UtilityProcess
    }
    class SherpaSession {
        <<object>>
    }
    class sherpaProcess {
        <<module>>
        -answerMessagesFromMainProcess(modelDir) void
    }
    class sherpaModel {
        <<module>>
        +loadSherpaModel(dir) OnlineRecognizer
        +openSherpaSession(sherpaModel, recentWordsReceiver) SpeechSession
    }
    class RollingSampleBuffer {
        +append(chunk) void
        +mostRecentChrono(count) Float32Array
    }
    class wav {
        <<module>>
        +encodeWav(samples, sampleRate) ArrayBuffer
    }
    class whisperServer {
        <<module>>
        +loadWhisperModel() Promise
        +transcribe(wav16kHzMono, expectedWords) Promise~string~
        +killWhisperServer() void
    }
    class OnlineRecognizer {
        <<library>>
    }

    speechSessionIpc ..> selectRecognizer : gets recognizer
    speechSessionIpc --> SpeechSession : the current one
    speechSessionIpc --> RecentWordsReceiver : creates
    selectRecognizer --> SpeechRecognizer : the selected one
    SpeechRecognizer ..> SpeechSession : opens
    SpeechSession ..> RecentWordsReceiver : gives recent words

    SpeechRecognizer <|.. WhisperRecognizer
    SpeechRecognizer <|.. SherpaRecognizer
    SpeechSession <|.. WhisperSession
    SpeechSession <|.. SherpaSession
    WhisperRecognizer ..> WhisperSession : opens
    SherpaRecognizer ..> SherpaSession : opens

    WhisperRecognizer ..> whisperServer : load, unload
    WhisperSession *-- RollingSampleBuffer
    WhisperSession ..> wav
    WhisperSession ..> whisperServer : transcribe
    SherpaRecognizer --> sherpaProcess : launch, kill
    SherpaSession ..> sherpaProcess : messages
    sherpaProcess ..> sherpaModel : load, open session
    sherpaModel ..> OnlineRecognizer
```

| Box | File |
|---|---|
| The three interfaces | [speechRecognizer.ts](../src/electron/voice/speechRecognizer.ts) |
| speechSessionIpc | [speechSessionIpc.ts](../src/electron/voice/speechSessionIpc.ts) |
| selectRecognizer | [selectRecognizer.ts](../src/electron/voice/selectRecognizer.ts) |
| WhisperRecognizer, WhisperSession | [whisperRecognizer.ts](../src/electron/voice/whisper/whisperRecognizer.ts), `createWhisperRecognizer` and `openWhisperSession` |
| SherpaRecognizer, SherpaSession | [sherpaRecognizer.ts](../src/electron/voice/sherpa/sherpaRecognizer.ts), `createSherpaRecognizer` and `openSessionInSherpaProcess` |
| sherpaProcess | [sherpaProcess.ts](../src/electron/voice/sherpa/sherpaProcess.ts), runs in its own process |
| sherpaModel | [sherpaModel.ts](../src/electron/voice/sherpa/sherpaModel.ts), runs in the sherpa process |
| RollingSampleBuffer | [rollingSampleBuffer.ts](../src/electron/voice/whisper/rollingSampleBuffer.ts) |
| wav | [wav.ts](../src/electron/voice/whisper/wav.ts) |
| whisperServer | [whisperServer.ts](../src/electron/voice/whisper/whisperServer.ts) |
| OnlineRecognizer | sherpa-onnx-node, types in [sherpaOnnxNode.d.ts](../src/electron/voice/sherpa/sherpaOnnxNode.d.ts) |

In main process, only `selectRecognizer` know whisper and sherpa exist. Rest see only the interfaces.

## Voice tracking, main window

```mermaid
classDiagram
    class Teleprompter {
        <<component>>
        -match WordTracking
        -turnOnVoiceTracking() Promise
        -turnOffVoiceTracking() Promise
        -findRecentWordsAndMoveNextWord(recentWords) void
        -enterHiddenModeWithVoiceTracking() Promise
    }
    class scriptMatcher {
        <<module>>
        +wordsFromScript(script) ScriptWord[]
        +initialWordTracking(words) WordTracking
        +alignRecentWordsAndMarkRead(words, state, recentWords) WordTracking
        +jumpReaderTo(words, state, wordIndex) WordTracking
    }
    class ScriptWord {
        <<type>>
        +displayText string
        +comparisonText string
        +paragraphIndex number
    }
    class WordTracking {
        <<type>>
        +statuses WordStatus[]
        +nextWordIndex number
    }
    class speechSession {
        <<module>>
        +openSpeechSession(mic, onRecentWords, onError) Promise
    }
    class MicStream {
        -tap AudioWorkletNode
        +start(chosenMicId)$ Promise~MicStream~
        +onAudio(secondsPerBatch, listener) function
        +onMicLost(listener) void
        +stop() Promise
    }
    class MonoPcmTap {
        +process(inputs) boolean
    }
    class AudioWorkletProcessor {
        <<library>>
    }
    class SpeechApi {
        <<interface>>
        +loadModel(name) Promise
        +openSession() Promise
        +acceptAudio(mono16kHzSamples) void
        +acceptHint(wordsAlreadyRead) void
        +closeSession() Promise
        +onRecentWords(listener) Unsubscribe
        +onError(listener) Unsubscribe
    }
    class HiddenModeApi {
        <<interface>>
    }

    Teleprompter ..> scriptMatcher : find heard words
    Teleprompter --> WordTracking : the reader's position
    Teleprompter --> MicStream : open mic
    Teleprompter ..> speechSession : open, close
    Teleprompter ..> SpeechApi : acceptHint only
    Teleprompter ..> HiddenModeApi : enter, report progress, get jumps
    scriptMatcher ..> ScriptWord : creates
    scriptMatcher ..> WordTracking : creates
    speechSession ..> MicStream : takes audio
    speechSession ..> SpeechApi : passes audio on
    MicStream ..> MonoPcmTap : gets samples by message
    AudioWorkletProcessor <|-- MonoPcmTap
```

| Box | File |
|---|---|
| Teleprompter | [Teleprompter.tsx](../src/ui/teleprompter/Teleprompter.tsx) |
| scriptMatcher, ScriptWord, WordTracking | [scriptMatcher.ts](../src/ui/teleprompter/scriptMatcher.ts) |
| speechSession | [speechSession.ts](../src/ui/voice/speechSession.ts) |
| MicStream | [micStream.ts](../src/ui/voice/micStream.ts) |
| MonoPcmTap | [monoPcmTap.worklet.ts](../src/ui/voice/monoPcmTap.worklet.ts), run on audio thread |
| SpeechApi | [speechApi.d.ts](../src/shared/speechApi.d.ts), made in [preload.cts](../src/electron/preload.cts) |
| HiddenModeApi | See [Hidden mode](#hidden-mode) |

Careful, similar names: `speechSession.ts` (UI) open a session through `window.speech`. `SpeechSession` (main process) is the session itself.

## Ingestion

```mermaid
classDiagram
    class ScriptLoader {
        <<component>>
        -load(request) Promise
    }
    class ScriptApi {
        <<interface>>
        +open() Promise~IngestResult~
        +ingestDroppedFile(file) Promise~IngestResult~
        +acceptedFileTypes() Promise~AcceptedFileTypes~
    }
    class scriptIpc {
        <<module>>
        +registerScriptIpc() void
        -promptUserForScriptFilePath(event) Promise
    }
    class ingestion {
        <<module>>
        +ingestFile(filePath) Promise~IngestResult~
        +acceptedFileTypes() AcceptedFileTypes
        +dialogFilters() FileFilter[]
        +supportedExtensions() string[]
    }
    class ScriptParser {
        <<interface>>
        +format ScriptFormat
        +extensions string[]
        +mimeTypes string[]
        +label string
        +maxBytes number
        +parse(data) string or Promise~string~
    }
    class txtParser {
        <<object>>
    }
    class scriptBuilder {
        <<module>>
        +createScript(input) Script
        +splitIntoParagraphs(normalizedText) string[]
        +countWords(text) number
    }
    class isClearlyNotEnglish {
        <<module>>
        +isClearlyNotEnglish(paragraphs) boolean
    }
    class normalize {
        <<module>>
        +normalizeText(rawText) string
    }
    class Script {
        <<type>>
        +title string
        +format ScriptFormat
        +text string
        +paragraphs string[]
        +wordCount number
    }
    class IngestResult {
        <<type>>
        ok, canceled or error
    }
    class IngestError {
        +code IngestErrorCode
    }
    class Error {
        <<library>>
    }

    ScriptLoader ..> ScriptApi : window.scripts
    ScriptApi ..> scriptIpc : through preload
    scriptIpc ..> ingestion
    ingestion --> ScriptParser : one per format
    ScriptParser <|.. txtParser
    ingestion ..> scriptBuilder
    scriptBuilder ..> normalize
    scriptBuilder ..> isClearlyNotEnglish
    scriptBuilder ..> Script : creates
    ingestion ..> IngestResult : returns
    IngestResult *-- Script : when ok
    ingestion ..> IngestError : throws, turns into result
    txtParser ..> IngestError : throws
    scriptBuilder ..> IngestError : throws
    Error <|-- IngestError
```

| Box | File |
|---|---|
| ScriptLoader | [ScriptLoader.tsx](../src/ui/scripts/ScriptLoader.tsx) |
| ScriptApi, Script, IngestResult | [scriptApi.d.ts](../src/shared/scriptApi.d.ts) |
| scriptIpc | [scriptIpc.ts](../src/electron/scripts/scriptIpc.ts) |
| ingestion | [ingestion/index.ts](../src/electron/scripts/ingestion/index.ts) |
| ScriptParser, IngestError | [types.ts](../src/electron/scripts/ingestion/types.ts) |
| txtParser | [parsers/txt.ts](../src/electron/scripts/ingestion/parsers/txt.ts) |
| scriptBuilder | [scriptBuilder.ts](../src/electron/scripts/ingestion/scriptBuilder.ts) |
| isClearlyNotEnglish | [isClearlyNotEnglish.ts](../src/electron/scripts/ingestion/isClearlyNotEnglish.ts) |
| normalize | [normalize.ts](../src/electron/scripts/ingestion/normalize.ts) |

## Hidden mode

```mermaid
classDiagram
    class Teleprompter {
        <<component>>
    }
    class Overlay {
        <<component>>
        -progress ReadingProgress
        -shortcuts HiddenModeShortcuts
        -moveReaderByOneLine(direction) void
    }
    class HiddenModeApi {
        <<interface>>
        +enter(paragraphs, progress) Promise~EnterHiddenModeResult~
        +exit() Promise
        +shortcuts() Promise~HiddenModeShortcuts~
        +currentSession() Promise~HiddenModeSession~
        +reportProgressToOverlay(progress) void
        +jumpVoiceTrackingTo(wordIndex) void
        +onJumpFromOverlay(listener) Unsubscribe
        +onLineDirectionShortcut(listener) Unsubscribe
        +setOverlayToBeClickThrough(clickThrough) void
        +onProgressFromMainWindow(listener) Unsubscribe
    }
    class hiddenMode {
        <<module>>
        -session HiddenModeSession
        +registerHiddenModeIpc(getMainWindow) void
        -enterHiddenMode(paragraphs, progress) EnterHiddenModeResult
        -exitHiddenMode() void
        -forwardProgressToOverlay(progress) void
        -forwardJumpToMainWindow(wordIndex) void
        -setOverlayToBeClickThrough(window, clickThrough) void
    }
    class HiddenModeSession {
        <<type>>
        +paragraphs string[]
        +progress ReadingProgress
    }
    class ReadingProgress {
        <<type>>
        +nextWordIndex number
        +voiceTracking VoiceTrackingStatus
    }
    class HiddenModeShortcuts {
        <<type>>
        +next string
        +previous string
        +exit string
    }
    class lineWrap {
        <<module>>
        +wrapParagraphsIntoLines(paragraphs, maxWidth, measure) WrappedLine[]
        +lineIndexContainingWord(lines, wordIndex) number
        +canvasTextMeasurer(font) MeasureTextWidth
    }
    class WrappedLine {
        <<type>>
        +words string[]
        +scriptIndexOfLineFirstWord number
    }

    Teleprompter ..> HiddenModeApi : enter, report progress, get jumps
    Overlay ..> HiddenModeApi : get progress, jump, set click-through, exit
    HiddenModeApi ..> hiddenMode : through preload
    hiddenMode --> HiddenModeSession : while hidden
    HiddenModeSession *-- ReadingProgress
    hiddenMode --> HiddenModeShortcuts : registers
    Overlay --> ReadingProgress : shows
    Overlay ..> lineWrap
    lineWrap ..> WrappedLine : creates
```

| Box | File |
|---|---|
| Teleprompter | [Teleprompter.tsx](../src/ui/teleprompter/Teleprompter.tsx) |
| Overlay | [Overlay.tsx](../src/ui/hiddenMode/Overlay.tsx) |
| HiddenModeApi and its types | [hiddenModeApi.d.ts](../src/shared/hiddenModeApi.d.ts) |
| hiddenMode | [hiddenMode.ts](../src/electron/hiddenMode/hiddenMode.ts) |
| lineWrap, WrappedLine | [lineWrap.ts](../src/ui/hiddenMode/lineWrap.ts) |

Teleprompter and Overlay are in different windows. They never talk directly, `hiddenMode.ts` pass everything between them.
