import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mic, MicOff, X } from "lucide-react";
import type {
  HiddenModeShortcuts,
  LineDirection,
  ReadingProgress,
  VoiceTrackingStatus,
} from "../../shared/hiddenModeApi";
import {
  canvasTextMeasurer,
  lineIndexContainingWord,
  wrapParagraphsIntoLines,
  type WrappedLine,
} from "./lineWrap";
import { formatAcceleratorForDisplay } from "./formatAcceleratorForDisplay";
import "./Overlay.css";

type WrapConstraints = {
  maxLineWidth: number;
  font: string;
};

function useLineWrapWidthAndFont(
  lineRef: React.RefObject<HTMLElement | null>,
): WrapConstraints | null {
  const [constraints, setConstraints] = useState<WrapConstraints | null>(null);

  useLayoutEffect(() => {
    const line = lineRef.current;
    if (!line) return;
    setConstraints({
      maxLineWidth: line.clientWidth,
      font: getComputedStyle(line).font,
    });
  }, [lineRef]);

  return constraints;
}

function MicIcon({ voiceTracking }: { voiceTracking: VoiceTrackingStatus }) {
  const labels: Record<VoiceTrackingStatus, string> = {
    idle: "Not listening",
    openingMic: "Opening microphone",
    listening: "Listening",
    failed: "Microphone failed",
  };
  const Icon = voiceTracking === "failed" ? MicOff : Mic;
  return (
    <span
      className={`overlay-mic ${voiceTracking}`}
      role="img"
      aria-label={labels[voiceTracking]}
    >
      <Icon size={16} aria-hidden="true" />
    </span>
  );
}

function Overlay() {
  const [paragraphs, setParagraphs] = useState<string[] | null>(null);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);
  const [shortcuts, setShortcuts] = useState<HiddenModeShortcuts | null>(null);
  const currentLineRef = useRef<HTMLParagraphElement | null>(null);
  const wrapConstraints = useLineWrapWidthAndFont(currentLineRef);

  useEffect(() => {
    const unsubscribe = window.hiddenMode.onProgressFromMainWindow(setProgress);
    window.hiddenMode.currentSession().then((session) => {
      if (!session) return;
      setParagraphs(session.paragraphs);
      setProgress((p) => p ?? session.progress);
    });
    window.hiddenMode.shortcuts().then(setShortcuts);
    return unsubscribe;
  }, []);

  function showLineWithoutWaitingForVoiceTracking(firstWordIndex: number) {
    setProgress((p) => ({
      nextWordIndex: firstWordIndex,
      voiceTracking: p?.voiceTracking ?? "idle",
    }));
  }

  let lines: WrappedLine[] = [];
  if (paragraphs && wrapConstraints && wrapConstraints.maxLineWidth > 0) {
    lines = wrapParagraphsIntoLines(
      paragraphs,
      wrapConstraints.maxLineWidth,
      canvasTextMeasurer(wrapConstraints.font),
    );
  }

  const nextWordIndex = progress?.nextWordIndex ?? 0;
  const current = lineIndexContainingWord(lines, nextWordIndex);
  const lastIndex = Math.max(0, lines.length - 1);

  useEffect(() => {
    function moveReaderByOneLine(direction: LineDirection) {
      const lineWithinScript = Math.max(
        0,
        Math.min(lastIndex, current + direction),
      );
      const targetLine = lines[lineWithinScript];
      if (!targetLine) return;

      const firstWordIndexOfTargetLine = targetLine.scriptIndexOfLineFirstWord;
      showLineWithoutWaitingForVoiceTracking(firstWordIndexOfTargetLine);
      window.hiddenMode.jumpVoiceTrackingTo(firstWordIndexOfTargetLine);
    }

    const unsubscribe =
      window.hiddenMode.onLineDirectionShortcut(moveReaderByOneLine);
    return unsubscribe;
  }, [lines, current, lastIndex]);

  const line = lines[current];
  const wordsReadInLine = line
    ? Math.max(0, nextWordIndex - line.scriptIndexOfLineFirstWord)
    : 0;
  const finished = lines.length > 0 && current === lastIndex;

  const exitHint = shortcuts
    ? ` (${formatAcceleratorForDisplay(shortcuts.exit)})`
    : "";
  const stepHint = shortcuts
    ? `${formatAcceleratorForDisplay(shortcuts.previous)} / ${formatAcceleratorForDisplay(shortcuts.next)}`
    : "";

  return (
    <div className="overlay">
      <div className="overlay-text">
        <p ref={currentLineRef} className="overlay-line current">
          {line && (
            <>
              <span className="read">
                {line.words.slice(0, wordsReadInLine).join(" ")}
              </span>
              {wordsReadInLine > 0 && " "}
              {line.words.slice(wordsReadInLine).join(" ")}
            </>
          )}
        </p>
        <p className="overlay-line next">
          {finished ? "End of script" : lines[current + 1]?.words.join(" ")}
        </p>
      </div>
      <div className="overlay-meta">
        <button
          type="button"
          className="overlay-exit"
          onMouseEnter={() => window.hiddenMode.setOverlayToBeClickThrough(false)}
          onMouseLeave={() => window.hiddenMode.setOverlayToBeClickThrough(true)}
          onClick={() => void window.hiddenMode.exit()}
          // TODO: Remove this tooltip and the one on overlay-position.
          // Screen share may show them, as a tooltip is its own window.
          title={`Exit hidden mode${exitHint}`}
          aria-label="Exit hidden mode"
        >
          <X size={16} aria-hidden="true" />
        </button>
        <MicIcon voiceTracking={progress?.voiceTracking ?? "idle"} />
        <span className="overlay-position" title={stepHint}>
          {lines.length > 0 ? `${current + 1}/${lines.length}` : ""}
        </span>
      </div>
    </div>
  );
}

export default Overlay;
