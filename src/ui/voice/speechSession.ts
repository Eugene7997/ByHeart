import type { MicStream } from "./micStream";

export async function openSpeechSession(
  mic: MicStream,
  onRecentWords: (recentWords: string) => void,
  onError: (message: string) => void,
): Promise<() => Promise<void>> {
  await window.speech.openSession();
  const secondsPerBatch = 0.1;
  const unsubscribers = [
    window.speech.onRecentWords(onRecentWords),
    window.speech.onError(onError),
    mic.onAudio(secondsPerBatch, window.speech.acceptAudio),
  ];

  return async function closeSpeechSession() {
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    await window.speech.closeSession();
  };
}
