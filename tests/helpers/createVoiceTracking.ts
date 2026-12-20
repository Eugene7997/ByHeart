import { createScript } from "../../src/electron/scripts/ingestion/scriptBuilder";
import {
  alignRecentWordsAndMarkRead,
  initialWordTracking,
  wordsFromScript,
  type WordStatus,
} from "../../src/ui/teleprompter/scriptMatcher";

export function createVoiceTracking(rawText: string) {
  const script = createScript({ title: "Test script", format: "txt", rawText });
  const words = wordsFromScript(script);
  let tracking = initialWordTracking(words);

  function wordsWithStatus(status: WordStatus): string[] {
    return words
      .filter((_, i) => tracking.statuses[i] === status)
      .map((word) => word.displayText);
  }

  return {
    matchRecentWords(recentWords: string) {
      tracking = alignRecentWordsAndMarkRead(words, tracking, recentWords);
    },
    getNextWord: () => words[tracking.nextWordIndex]?.displayText,
    getSkippedWords: () => wordsWithStatus("skipped"),
  };
}
