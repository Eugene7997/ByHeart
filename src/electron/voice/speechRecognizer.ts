import type { SpeechSampleRate } from "../../shared/speechApi.js";

export const SPEECH_SAMPLE_RATE: SpeechSampleRate = 16000;

export interface SpeechRecognizer {
  loadModel(): Promise<void>;
  openSession(recentWordsReceiver: RecentWordsReceiver): SpeechSession;
  unloadModel(): void;
}

export interface RecentWordsReceiver {
  onRecentWords(recentWords: string): void;
  onError(error: unknown): void;
}

export interface SpeechSession {
  acceptAudio(mono16kHzSamples: Float32Array): void;
  acceptHint(wordsAlreadyRead: string): void;
  closeAndSendNoMoreWords(): void;
}
