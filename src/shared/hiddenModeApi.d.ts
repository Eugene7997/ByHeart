// window.hiddenMode, shared by the main process, the preload and the UI
import type { Script } from "./scriptApi.js";

// 1 moves to the next line, -1 to the previous line
export type LineDirection = 1 | -1;

export type EnterHiddenModeResult =
  | { status: "ok" }
  | { status: "error"; message: string };

export type ElectronAccelerator = string;

export type HiddenModeShortcuts = {
  next: ElectronAccelerator;
  previous: ElectronAccelerator;
  exit: ElectronAccelerator;
};

export type VoiceTrackingStatus =
  | "idle"
  | "openingMic"
  | "listening"
  | "failed";

export type ReadingProgress = {
  nextWordIndex: number;
  voiceTracking: VoiceTrackingStatus;
};

export type HiddenModeSession = {
  paragraphs: Script["paragraphs"];
  progress: ReadingProgress;
};

type Unsubscribe = () => void;

export interface HiddenModeApi {
  enter(
    paragraphs: Script["paragraphs"],
    progress: ReadingProgress,
  ): Promise<EnterHiddenModeResult>;
  exit(): Promise<void>;
  shortcuts(): Promise<HiddenModeShortcuts>;

  reportProgressToOverlay(progress: ReadingProgress): void;
  onJumpFromOverlay(listener: (wordIndex: number) => void): Unsubscribe;

  currentSession(): Promise<HiddenModeSession | null>;
  jumpVoiceTrackingTo(wordIndex: number): void;
  setOverlayToBeClickThrough(clickThrough: boolean): void;
  onLineDirectionShortcut(
    listener: (direction: LineDirection) => void,
  ): Unsubscribe;
  onProgressFromMainWindow(
    listener: (progress: ReadingProgress) => void,
  ): Unsubscribe;
}
