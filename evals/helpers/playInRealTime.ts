import { setTimeout as sleep } from "node:timers/promises";
import {
  SPEECH_SAMPLE_RATE,
  type SpeechSession,
} from "../../src/electron/voice/speechRecognizer";

// Whisper transcribes the newest seconds on a loop, so playing faster than
// real time would make it miss words that it hears in the app.
export async function playInRealTime(
  samples: Float32Array,
  speechSession: SpeechSession,
): Promise<void> {
  const secondsPerBatch = 0.1;
  const secondsOfSilenceToFinishLastWords = 2;
  const samplesPerBatch = secondsPerBatch * SPEECH_SAMPLE_RATE;
  const audio = new Float32Array(
    samples.length + secondsOfSilenceToFinishLastWords * SPEECH_SAMPLE_RATE,
  );
  audio.set(samples);

  const startedAt = performance.now();
  for (let from = 0; from < audio.length; from += samplesPerBatch) {
    const spokenUntil = Math.min(from + samplesPerBatch, audio.length);
    const dueAt = startedAt + (spokenUntil / SPEECH_SAMPLE_RATE) * 1000;
    await sleep(Math.max(0, dueAt - performance.now()));
    speechSession.acceptAudio(audio.slice(from, spokenUntil));
  }
}
