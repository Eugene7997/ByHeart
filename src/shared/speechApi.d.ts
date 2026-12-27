// window.speech, shared by the main process, the preload and the UI

// Must stay 16 kHz, the rate the speech models expect. The compiler cannot check
// that, only that every declaration AGREES!
//
// The main process and the UI build separately and can only share types, so each
// declares its own SPEECH_SAMPLE_RATE. This type stops the two from differing.
export type SpeechSampleRate = 16000;

export type ModelName = "whisper" | "sherpa";

type Unsubscribe = () => void;

export interface SpeechApi {
  loadModel(name: ModelName): Promise<void>;
  openSession(): Promise<void>;
  acceptAudio(mono16kHzSamples: Float32Array): void;
  acceptHint(wordsAlreadyRead: string): void;
  closeSession(): Promise<void>;
  onRecentWords(listener: (recentWords: string) => void): Unsubscribe;
  onError(listener: (message: string) => void): Unsubscribe;
}
