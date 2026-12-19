import { useEffect, useRef, useState } from "react";
import type { Script } from "../../shared/scriptApi";
import { MicStream, rootMeanSquare } from "../voice/micStream";
import {
  alignRecentWordsAndMarkRead,
  initialWordTracking,
  jumpReaderTo,
  wordsFromScript,
  type WordTracking,
  type ScriptWord,
} from "./scriptMatcher";
import { encodeWav, WHISPER_SAMPLE_RATE } from "../voice/whisperWav";
import "./Teleprompter.css";

// Must stay under the 5 s that AUDIO_CONTEXT_FOR_5_SECONDS in
// src/electron/voice/whisper.ts lets whisper hear.
const TRANSCRIBED_SECONDS_PER_PASS = 3;
const SILENCE_CHECK_SECONDS = 0.5;
const SILENCE_RMS = 0.01;
const SILENCE_RECHECK_MS = 100;
// Only words already read go in the prompt. Given upcoming words, whisper
// echoes them back on noise or unclear audio, marking unspoken words as read.
const PROMPT_WORDS_ALREADY_READ = 30;

type Status = "idle" | "openingMic" | "listening";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

function isSilent(mic: MicStream): boolean {
  return rootMeanSquare(mic.recent(SILENCE_CHECK_SECONDS)) < SILENCE_RMS;
}

function wordsAlreadyRead(words: ScriptWord[], nextWordIndex: number): string {
  return words
    .slice(
      Math.max(0, nextWordIndex - PROMPT_WORDS_ALREADY_READ),
      nextWordIndex,
    )
    .map((w) => w.displayText)
    .join(" ");
}

function wordIndicesByParagraph(words: ScriptWord[]): number[][] {
  const indicesOfEveryWordPerParagraph: number[][] = [];
  words.forEach((w, i) =>
    (indicesOfEveryWordPerParagraph[w.paragraphIndex] ??= []).push(i),
  );
  return indicesOfEveryWordPerParagraph;
}

function Teleprompter({ script }: { script: Script }) {
  const words = wordsFromScript(script);
  const wordIndicesPerParagraph = wordIndicesByParagraph(words);
  const [match, setMatch] = useState<WordTracking>(() =>
    initialWordTracking(words),
  );
  const [status, setStatus] = useState<Status>("idle");
  const [recentWords, setRecentWords] = useState("");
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

  const listening = status === "listening";
  useEffect(() => {
    window.hiddenMode.reportProgressToOverlay({
      nextWordIndex: match.nextWordIndex,
      listening,
    });
  }, [match.nextWordIndex, listening]);

  useEffect(
    () =>
      window.hiddenMode.onJumpFromOverlay((wordIndex) =>
        setMatch((m) => jumpReaderTo(words, m, wordIndex)),
      ),
    [words],
  );

  const releaseMicOnUnmount = () => () => void releaseMic();
  useEffect(releaseMicOnUnmount, []);

  async function releaseMic() {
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
        setRecentWords(text);
        setMatch((m) => alignRecentWordsAndMarkRead(words, m, text));
      } catch (e) {
        setError(errorMessage(e));
        await releaseMic();
        setStatus("idle");
        return;
      }
    }
  }

  async function turnOnVoiceTracking() {
    setError("");
    setStatus("openingMic");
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

  async function turnOffVoiceTracking() {
    await releaseMic();
    setStatus("idle");
  }

  async function enterHiddenModeWithVoiceTracking() {
    setError("");
    const result = await window.hiddenMode.enter(script.paragraphs, {
      nextWordIndex: match.nextWordIndex,
      listening,
    });
    if (result.status === "error") {
      setError(result.message);
      return;
    }
    const voiceTrackingOff = status === "idle";
    if (voiceTrackingOff) await turnOnVoiceTracking();
  }

  function reset() {
    setMatch(initialWordTracking(words));
    setRecentWords("");
  }

  const doneCount = match.statuses.filter((s) => s === "done").length;
  const skippedCount = match.statuses.filter((s) => s === "skipped").length;

  return (
    <div className="teleprompter">
      <div className="controls">
        <button
          type="button"
          className="primary"
          onClick={
            status === "listening" ? turnOffVoiceTracking : turnOnVoiceTracking
          }
          disabled={status === "openingMic"}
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
        <button
          type="button"
          className="primary"
          onClick={enterHiddenModeWithVoiceTracking}
          disabled={status === "openingMic"}
          title="Show the script in a strip at the top of the screen that screen share can't see"
        >
          Hidden mode
        </button>
        <span className="progress">
          {doneCount} read · {skippedCount} skipped · {words.length} total
        </span>
      </div>

      <div className="script">
        {wordIndicesPerParagraph.map((wordIndices, paragraphIndex) => (
          <p key={paragraphIndex}>
            {wordIndices.map((i) => {
              const isNextWord = i === match.nextWordIndex;
              return (
                <span
                  key={i}
                  ref={isNextWord ? nextWordElementRef : undefined}
                  className={`word ${match.statuses[i]}${isNextWord ? " next" : ""}`}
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
          Heard: <em>{recentWords || "…"}</em>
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
