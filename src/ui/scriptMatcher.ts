import type { Script } from "../shared/scriptApi";

export type WordStatus = "pending" | "done" | "skipped";

export type ScriptWord = {
  displayText: string;
  comparisonText: string;
  paragraphIndex: number;
};

// TODO: Review usage in Teleprompter. It does
// not store words, drift can happen. Janky.
export type WordTracking = {
  statuses: WordStatus[];
  nextWordIndex: number;
};

type HeardWordAlignment = number[];

export function normalizeWord(word: string): string {
  const nonLetterOrDigit = /[^\p{L}\p{N}]/gu;
  return word.toLowerCase().replace(nonLetterOrDigit, "");
}

export function splitTextIntoWords(text: string): string[] {
  return text.split(/\s+/).filter((w) => w !== "");
}

export function wordsFromScript(script: Script): ScriptWord[] {
  return script.paragraphs.flatMap((text, paragraphIndex) =>
    splitTextIntoWords(text).map((displayText) => ({
      displayText,
      comparisonText: normalizeWord(displayText),
      paragraphIndex,
    })),
  );
}

export function initialWordTracking(words: ScriptWord[]): WordTracking {
  return {
    statuses: words.map(() => "pending"),
    nextWordIndex: 0,
  };
}

export function wordsHeard(transcript: string): string[] {
  const whisperNonSpeechTags = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g;
  return transcript
    .replace(whisperNonSpeechTags, " ")
    .split(/\s+/)
    .map(normalizeWord)
    .filter((w) => w !== "");
}

function sameWord(a: string, b: string): boolean {
  if (a === "" || b === "") return false;
  if (a === b) return true;
  const minLengthForTypoTolerance = 5;
  const longEnoughToForgiveTypo =
    Math.min(a.length, b.length) >= minLengthForTypoTolerance;
  return longEnoughToForgiveTypo && isAtMostOneEditApart(a, b);
}

function isAtMostOneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function followingWordAlsoMatches(
  words: ScriptWord[],
  heard: string[],
  heardIndex: number,
  scriptIndex: number,
): boolean {
  const nextScript = words[scriptIndex + 1];
  const nextHeard = heard[heardIndex + 1];
  if (nextScript === undefined || nextHeard === undefined) {
    return false;
  }
  return sameWord(nextScript.comparisonText, nextHeard);
}

const MAX_WORDS_TO_LOOK_AHEAD = 8;

function findAhead(
  words: ScriptWord[],
  heardWord: string,
  from: number,
): number | undefined {
  const end = Math.min(words.length, from + MAX_WORDS_TO_LOOK_AHEAD);
  for (let j = from; j < end; j++) {
    if (sameWord(words[j].comparisonText, heardWord)) return j;
  }
  return undefined;
}

const NOT_IN_SCRIPT = -1;

function alignFromAnchor(
  words: ScriptWord[],
  heard: string[],
  nextWordIndex: number,
  anchorHeardIndex: number,
  anchorScriptIndex: number,
): HeardWordAlignment {
  const alignment: HeardWordAlignment = heard.map(() => NOT_IN_SCRIPT);
  alignment[anchorHeardIndex] = anchorScriptIndex;
  let searchFrom = anchorScriptIndex + 1;
  for (let i = anchorHeardIndex + 1; i < heard.length; i++) {
    const scriptIndex = findAhead(words, heard[i], searchFrom);
    const misheardOrAdLibbed = scriptIndex === undefined;
    if (misheardOrAdLibbed) continue;
    const skipsUnreadWords = scriptIndex > Math.max(searchFrom, nextWordIndex);
    if (
      skipsUnreadWords &&
      !followingWordAlsoMatches(words, heard, i, scriptIndex)
    )
      continue;
    alignment[i] = scriptIndex;
    searchFrom = scriptIndex + 1;
  }
  return alignment;
}

function bestAlignment(
  words: ScriptWord[],
  heard: string[],
  nextWordIndex: number,
): HeardWordAlignment | undefined {
  const wordsRepeatedFromPreviousTranscript = 20;
  const from = Math.max(0, nextWordIndex - wordsRepeatedFromPreviousTranscript);
  const to = Math.min(words.length, nextWordIndex + MAX_WORDS_TO_LOOK_AHEAD);
  let best: HeardWordAlignment | undefined;
  let bestCount = 0;

  for (let heardIndex = 0; heardIndex < heard.length; heardIndex++) {
    for (let scriptIndex = from; scriptIndex < to; scriptIndex++) {
      if (!sameWord(words[scriptIndex].comparisonText, heard[heardIndex]))
        continue;
      const skipsUnreadWords = scriptIndex > nextWordIndex;
      if (
        skipsUnreadWords &&
        !followingWordAlsoMatches(words, heard, heardIndex, scriptIndex)
      )
        continue;
      const alignment = alignFromAnchor(
        words,
        heard,
        nextWordIndex,
        heardIndex,
        scriptIndex,
      );
      const count = alignment.filter((j) => j !== NOT_IN_SCRIPT).length;
      if (count > bestCount) {
        best = alignment;
        bestCount = count;
      }
    }
  }
  return best;
}

function markReadAndSkipped(
  state: WordTracking,
  alignment: HeardWordAlignment,
): WordTracking {
  const statuses = [...state.statuses];
  let nextWordIndex = state.nextWordIndex;
  for (const scriptIndex of alignment) {
    const alreadyReadOrUnmatched = scriptIndex < nextWordIndex;
    if (alreadyReadOrUnmatched) continue;
    for (let k = nextWordIndex; k < scriptIndex; k++) {
      if (statuses[k] === "pending") statuses[k] = "skipped";
    }
    statuses[scriptIndex] = "done";
    nextWordIndex = scriptIndex + 1;
  }
  return { statuses, nextWordIndex };
}

export function applyTranscript(
  words: ScriptWord[],
  state: WordTracking,
  transcript: string,
): WordTracking {
  const heard = wordsHeard(transcript);
  const alignment = bestAlignment(words, heard, state.nextWordIndex);
  return alignment ? markReadAndSkipped(state, alignment) : state;
}

export function jumpReaderTo(
  words: ScriptWord[],
  state: WordTracking,
  wordIndex: number,
): WordTracking {
  const target = Math.max(0, Math.min(words.length, wordIndex));
  const statuses = state.statuses.map((status, i): WordStatus => {
    const notReachedYet = i >= target;
    if (notReachedYet) return "pending";
    const passedOverUnread = status === "pending";
    return passedOverUnread ? "skipped" : status;
  });
  return { statuses, nextWordIndex: target };
}
