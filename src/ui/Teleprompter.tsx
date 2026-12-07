import { useEffect, useMemo, useRef, useState } from "react";
import type { Script } from "../shared/scriptApi";
import { MicStream, rootMeanSquare } from "./micStream";
import {
  applyTranscript,
  initialMatchState,
  scriptWords,
  type MatchState,
  type ScriptWord,
} from "./scriptMatcher";
import { encodeWav, WHISPER_SAMPLE_RATE } from "./whisperWav";
import "./Teleprompter.css";

// Must stay under the 5 s that AUDIO_CONTEXT_FOR_5_SECONDS in
// src/electron/whisper.ts lets whisper hear.
const TRANSCRIBED_SECONDS_PER_PASS = 3;
const SILENCE_CHECK_SECONDS = 0.5;
const SILENCE_RMS = 0.01;
const SILENCE_RECHECK_MS = 100;
// Only words already read go in the prompt. Given upcoming words, whisper
// echoes them back on noise or unclear audio, marking unspoken words as read.
const PROMPT_WORDS_ALREADY_READ = 30;

type Status = "idle" | "starting" | "listening";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function isSilent(mic: MicStream): boolean {
  return rootMeanSquare(mic.recent(SILENCE_CHECK_SECONDS)) < SILENCE_RMS;
}

function wordsAlreadyRead(words: ScriptWord[], nextWordIndex: number): string {
  return words
    .slice(Math.max(0, nextWordIndex - PROMPT_WORDS_ALREADY_READ), nextWordIndex)
    .map((w) => w.displayText)
    .join(" ");
}

function wordIndicesByParagraph(words: ScriptWord[]): number[][] {
  const paragraphs: number[][] = [];
  words.forEach((w, i) => (paragraphs[w.paragraph] ??= []).push(i));
  return paragraphs;
}

function Teleprompter({ script }: { script: Script }) {
  const words = useMemo(() => scriptWords(script), [script]);
  const paragraphs = useMemo(() => wordIndicesByParagraph(words), [words]);
  const [match, setMatch] = useState<MatchState>(() =>
    initialMatchState(words),
  );
  const [status, setStatus] = useState<Status>("idle");
  const [lastHeard, setLastHeard] = useState("");
  const [error, setError] = useState("");
  const micRef = useRef<MicStream | null>(null);
  const nextWordElementRef = useRef<HTMLSpanElement | null>(null);
  const nextWordIndexForListenLoop = useRef(0);

  useEffect(() => {
    nextWordIndexForListenLoop.current = match.nextWordIndex;
    nextWordElementRef.current?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [match.nextWordIndex]);

  const stopMicOnUnmount = () => () => void stopMic();
  useEffect(stopMicOnUnmount, []);

  async function stopMic() {
    const mic = micRef.current;
    micRef.current = null;
    await mic?.stop();
  }

  async function listen(mic: MicStream) {
    const stillListening = () => micRef.current === mic;
    while (stillListening()) {
      if (isSilent(mic)) {
        await sleep(SILENCE_RECHECK_MS);
        continue;
      }
      const wav = encodeWav(
        mic.recent(TRANSCRIBED_SECONDS_PER_PASS),
        WHISPER_SAMPLE_RATE,
      );
      const expectedWords = wordsAlreadyRead(
        words,
        nextWordIndexForListenLoop.current,
      );
      try {
        const text = await window.whisper.transcribe(wav, expectedWords);
        if (!stillListening()) break;
        setLastHeard(text);
        setMatch((m) => applyTranscript(words, m, text));
      } catch (e) {
        setError(errorMessage(e));
        await stopMic();
        setStatus("idle");
        return;
      }
    }
  }

  async function start() {
    setError("");
    setStatus("starting");
    try {
      const mic = await MicStream.start(TRANSCRIBED_SECONDS_PER_PASS);
      micRef.current = mic;
      setStatus("listening");
      void listen(mic);
    } catch (e) {
      setError(errorMessage(e));
      setStatus("idle");
    }
  }

  async function stop() {
    await stopMic();
    setStatus("idle");
  }

  function reset() {
    setMatch(initialMatchState(words));
    setLastHeard("");
  }

  const doneCount = match.statuses.filter((s) => s === "done").length;
  const skippedCount = match.statuses.filter((s) => s === "skipped").length;

  return (
    <div className="teleprompter">
      <div className="controls">
        <button
          type="button"
          className="primary"
          onClick={status === "listening" ? stop : start}
          disabled={status === "starting"}
        >
          {status === "listening" ? "Stop" : "Start reading"}
        </button>
        <button
          type="button"
          className="primary"
          onClick={reset}
          disabled={match.nextWordIndex === 0}
        >
          Reset
        </button>
        <span className="progress">
          {doneCount} read · {skippedCount} skipped · {words.length} total
        </span>
      </div>

      <div className="script">
        {paragraphs.map((indices, p) => (
          <p key={p}>
            {indices.map((i) => {
              const isNextWord = i === match.nextWordIndex;
              return (
                <span
                  key={i}
                  ref={isNextWord ? nextWordElementRef : undefined}
                  className={`word ${match.statuses[i]}${isNextWord ? " current" : ""}`}
                >
                  {words[i].displayText}{" "}
                </span>
              );
            })}
          </p>
        ))}
      </div>

      {status === "listening" && (
        <p className="heard">
          Heard: <em>{lastHeard || "…"}</em>
        </p>
      )}
      {error && (
        <p className="status error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default Teleprompter;
