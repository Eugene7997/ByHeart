# Voice tracking: follow the reader

The reader clicks Start reading, reads aloud, then clicks Stop. Entering hidden mode also turns voice tracking on.

```mermaid
sequenceDiagram
    autonumber
    actor Reader
    participant Mic as Microphone<br/>micStream.ts
    participant Teleprompter as Main window<br/>Teleprompter.tsx
    participant Main as Main process<br/>whisperIpc.ts, whisper.ts
    participant Whisper as Whisper server<br/>separate program

    Reader->>Teleprompter: click Start reading
    Teleprompter->>Mic: open mic
    Mic->>Mic: keep newest 3 seconds of sound

    loop while listening
        Teleprompter->>Mic: is it silent?
        opt not silent
            Teleprompter->>Main: whisper.transcribe (wav, words already read)
            Main->>Whisper: POST /inference
            Whisper-->>Main: text
            Main-->>Teleprompter: text
            Teleprompter->>Teleprompter: applyTranscript(text)
            opt nextWordIndex changed
                Teleprompter-)Main: hiddenMode.reportProgressToOverlay (progress)
            end
        end
    end

    Reader->>Teleprompter: click Stop
    Teleprompter->>Mic: release mic
```

1. [Teleprompter.tsx:129](../../src/ui/teleprompter/Teleprompter.tsx#L129) Reader click button.
2. [Teleprompter.tsx:133](../../src/ui/teleprompter/Teleprompter.tsx#L133) Ask for mic. Not allowed? Show error, stop.
3. [micStream.ts:93](../../src/ui/voice/micStream.ts#L93) Sound keep coming in. Old sound overwritten.
4. [Teleprompter.tsx:103](../../src/ui/teleprompter/Teleprompter.tsx#L103) Last half second quiet? Wait 100 ms, check again. No send.
5. [Teleprompter.tsx:116](../../src/ui/teleprompter/Teleprompter.tsx#L116) Send last 3 seconds. Also send words already read, so whisper guess better.
6. [whisper.ts:215](../../src/electron/voice/whisper.ts#L215) Main pass sound to whisper. Server not ready? Wait. Server dead? Launch new one.
7. [whisper.ts:226](../../src/electron/voice/whisper.ts#L226) Whisper say what it heard.
8. [whisper.ts:232](../../src/electron/voice/whisper.ts#L232) Clean extra spaces, give text back.
9. [Teleprompter.tsx:119](../../src/ui/teleprompter/Teleprompter.tsx#L119) Find heard words in script, move position. No match? Stay. Reader already stop? Throw text away.
10. [Teleprompter.tsx:77](../../src/ui/teleprompter/Teleprompter.tsx#L77) Tell main new position. Not in hidden mode? Main ignore it.
11. [Teleprompter.tsx:143](../../src/ui/teleprompter/Teleprompter.tsx#L143) Reader click button again.
12. [Teleprompter.tsx:97](../../src/ui/teleprompter/Teleprompter.tsx#L97) Turn mic off. Loop see mic gone, so loop finish.

## Notes

- Transcribe fail? Show error, mic off, loop finish.
- What overlay do after step 10: see [hidden-mode-line-step.md](hidden-mode-line-step.md) steps 9 to 11.
- Preload not shown. It only pass messages through.
