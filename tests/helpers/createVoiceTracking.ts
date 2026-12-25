import { createScript } from "../../src/electron/scripts/ingestion/scriptBuilder";
import {
  alignRecentWordsAndMarkRead,
  initialWordTracking,
  jumpReaderTo,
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
    jumpReaderTo(wordIndex: number) {
      tracking = jumpReaderTo(words, tracking, wordIndex);
    },
    getNextWord: () => words[tracking.nextWordIndex]?.displayText,
    getSkippedWords: () => wordsWithStatus("skipped"),
    getWordsWithStatuses: () =>
      words.map(({ displayText }, i) => ({
        word: displayText,
        status: tracking.statuses[i],
      })),
    // Same as collectWordsAlreadyRead in Teleprompter.tsx.
    getWordsAlreadyRead: () =>
      words
        .slice(0, tracking.nextWordIndex)
        .slice(-30)
        .map((word) => word.displayText)
        .join(" "),
  };
}
