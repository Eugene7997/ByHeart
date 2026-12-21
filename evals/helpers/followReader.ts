import type { SpeechRecognizer } from "../../src/electron/voice/speechRecognizer";
import { createVoiceTracking } from "../../tests/helpers/createVoiceTracking";
import type { loadEvalCase } from "./loadEvalCase";
import { playInRealTime } from "./playInRealTime";

export type EvalRun = {
  scorePercent: number;
  wrongWords: string[];
  heard: string[];
};

export async function followReader(
  recognizer: SpeechRecognizer,
  { scriptText, expectedStatuses, samples }: ReturnType<typeof loadEvalCase>,
): Promise<EvalRun> {
  const voiceTracking = createVoiceTracking(scriptText);
  const heard: string[] = [];
  const errors: unknown[] = [];

  const speechSession = recognizer.openSession({
    onRecentWords(recentWords) {
      heard.push(recentWords);
      voiceTracking.matchRecentWords(recentWords);
      speechSession.acceptHint(voiceTracking.getWordsAlreadyRead());
    },
    onError: (error) => errors.push(error),
  });
  await playInRealTime(samples, speechSession);
  speechSession.closeAndSendNoMoreWords();
  if (errors.length > 0) throw errors[0];

  const words = voiceTracking.getWordsWithStatuses();
  const wrongWords = words.flatMap(({ word, status }, i) =>
    status === expectedStatuses[i]
      ? []
      : [`${word} (expected ${expectedStatuses[i]}, got ${status})`],
  );
  const correctShare = (words.length - wrongWords.length) / words.length;
  return {
    scorePercent: Math.round(correctShare * 1000) / 10,
    wrongWords,
    heard,
  };
}
