import { useEffect, useRef, useState, type ReactNode } from "react";
import type { VoiceTrackingStatus } from "../../shared/hiddenModeApi";
import type { Script } from "../../shared/scriptApi";
import { readChosenMicId } from "../voice/chosenMicStorage";
import { MicStream } from "../voice/micStream";
import {
  alignRecentWordsAndMarkRead,
  initialWordTracking,
  jumpReaderTo,
  wordsFromScript,
  type WordTracking,
  type ScriptWord,
} from "./scriptMatcher";
import { openSpeechSession } from "../voice/speechSession";
import "./Teleprompter.css";

const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

function collectWordsAlreadyRead(
  words: ScriptWord[],
  nextWordIndex: number,
): string {
  const enoughWordsForContext = 30;
  return words
    .slice(Math.max(0, nextWordIndex - enoughWordsForContext), nextWordIndex)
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

function Teleprompter({
  script,
  openScriptButton,
  onMicInUseChange,
}: {
  script: Script;
  openScriptButton: ReactNode;
  onMicInUseChange: (micInUse: boolean) => void;
}) {
  const words = wordsFromScript(script);
  const wordIndicesPerParagraph = wordIndicesByParagraph(words);
  const [match, setMatch] = useState<WordTracking>(() =>
    initialWordTracking(words),
  );
  const [status, setStatus] = useState<VoiceTrackingStatus>("idle");
  const [recentWords, setRecentWords] = useState("");
  const [error, setError] = useState("");
  const micRef = useRef<MicStream | null>(null);
  const closeSpeechSessionRef = useRef<(() => Promise<void>) | null>(null);
  const nextWordElementRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    nextWordElementRef.current?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [match.nextWordIndex]);

  const listening = status === "listening";
  useEffect(() => {
    window.hiddenMode.reportProgressToOverlay({
      nextWordIndex: match.nextWordIndex,
      voiceTracking: status,
    });
  }, [match.nextWordIndex, status]);

  const micInUse = status === "openingMic" || status === "listening";
  useEffect(() => {
    onMicInUseChange(micInUse);
    return () => onMicInUseChange(false);
  }, [micInUse, onMicInUseChange]);

  const wordsAlreadyRead = collectWordsAlreadyRead(words, match.nextWordIndex);
  useEffect(() => {
    if (listening) {
      window.speech.acceptHint(wordsAlreadyRead);
    }
  }, [wordsAlreadyRead, listening]);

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
    const closeSpeechSession = closeSpeechSessionRef.current;
    closeSpeechSessionRef.current = null;
    await Promise.all([closeSpeechSession?.(), mic?.stop()]);
  }

  function findRecentWordsAndMoveNextWord(recentWords: string) {
    setRecentWords(recentWords);
    setMatch((m) => alignRecentWordsAndMarkRead(words, m, recentWords));
  }

  async function giveUpListening(e: unknown) {
    setError(errorMessage(e));
    await releaseMic();
    setStatus("failed");
  }

  async function connectMicToRecognizer(mic: MicStream) {
    const closeSpeechSession = await openSpeechSession(
      mic,
      findRecentWordsAndMoveNextWord,
      giveUpListening,
    );
    const isMicReleasedMeanwhile = micRef.current !== mic;
    if (isMicReleasedMeanwhile) {
      await closeSpeechSession();
    } else closeSpeechSessionRef.current = closeSpeechSession;
  }

  async function turnOnVoiceTracking() {
    setError("");
    setStatus("openingMic");
    try {
      const mic = await MicStream.start(readChosenMicId());
      micRef.current = mic;
      mic.onMicLost(() =>
        giveUpListening(
          "The microphone was disconnected. Click Start reading to try again.",
        ),
      );
      await connectMicToRecognizer(mic);
      const isMicStillOpen = micRef.current === mic;
      if (isMicStillOpen) setStatus("listening");
    } catch (e) {
      await giveUpListening(e);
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
      voiceTracking: status,
    });
    if (result.status === "error") {
      setError(result.message);
      return;
    }
    if (!micInUse) await turnOnVoiceTracking();
  }

  function reset() {
    setMatch(initialWordTracking(words));
    setRecentWords("");
  }

  const doneCount = match.statuses.filter((s) => s === "done").length;
  const skippedCount = match.statuses.filter((s) => s === "skipped").length;

  return (
    <div className="teleprompter">
      <div className="toolbar">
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
            onClick={reset}
            disabled={match.nextWordIndex === 0}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={enterHiddenModeWithVoiceTracking}
            disabled={status === "openingMic"}
            title="Show the script in a strip at the top of the screen that screen share can't see"
          >
            Hidden mode
          </button>
          {openScriptButton}
        </div>
        <div className="progress">
          <div className="progress-counts">
            <span>
              Read <b>{doneCount}</b>
            </span>
            <span>
              Skipped <b>{skippedCount}</b>
            </span>
            <span>
              Total <b>{words.length}</b>
            </span>
          </div>
          <progress
            aria-label="Position in script"
            value={match.nextWordIndex}
            max={words.length}
          />
        </div>
      </div>

      {error && (
        <p className="status error" role="alert">
          {error}
        </p>
      )}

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

      <p className="heard">
        {listening && (
          <>
            Heard: <em>{recentWords || "…"}</em>
          </>
        )}
      </p>
    </div>
  );
}

export default Teleprompter;
