import type { Script } from "../shared/scriptApi";

export type WordStatus = "pending" | "done" | "skipped";

export type ScriptWord = {
  displayText: string;
  matchKey: string;
  paragraph: number;
};

export type MatchState = {
  statuses: WordStatus[];
  nextWordIndex: number;
};

type HeardWordAlignment = number[];

const NOT_IN_SCRIPT = -1;
const MAX_WORDS_TO_LOOK_AHEAD = 8;
const WORDS_REPEATED_FROM_PREVIOUS_TRANSCRIPT = 20;
const MIN_LENGTH_FOR_TYPO_TOLERANCE = 5;
const WHISPER_NON_SPEECH_TAGS = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g;

export function toMatchKey(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function scriptWords(script: Script): ScriptWord[] {
  return script.paragraphs.flatMap((text, paragraph) =>
    text
      .split(/\s+/)
      .filter((w) => w !== "")
      .map((displayText) => ({
        displayText,
        matchKey: toMatchKey(displayText),
        paragraph,
      })),
  );
}

export function initialMatchState(words: ScriptWord[]): MatchState {
  return { statuses: words.map(() => "pending"), nextWordIndex: 0 };
}

export function heardWords(transcript: string): string[] {
  return transcript
    .replace(WHISPER_NON_SPEECH_TAGS, " ")
    .split(/\s+/)
    .map(toMatchKey)
    .filter((w) => w !== "");
}

function sameWord(a: string, b: string): boolean {
  if (a === "" || b === "") return false;
  if (a === b) return true;
  const longEnoughToForgiveTypo =
    Math.min(a.length, b.length) >= MIN_LENGTH_FOR_TYPO_TOLERANCE;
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
  return sameWord(
    words[scriptIndex + 1]?.matchKey ?? "",
    heard[heardIndex + 1] ?? "",
  );
}

function findAhead(
  words: ScriptWord[],
  heardWord: string,
  from: number,
): number | undefined {
  const end = Math.min(words.length, from + MAX_WORDS_TO_LOOK_AHEAD);
  for (let j = from; j < end; j++) {
    if (sameWord(words[j].matchKey, heardWord)) return j;
  }
  return undefined;
}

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
    if (skipsUnreadWords && !followingWordAlsoMatches(words, heard, i, scriptIndex))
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
  const from = Math.max(0, nextWordIndex - WORDS_REPEATED_FROM_PREVIOUS_TRANSCRIPT);
  const to = Math.min(words.length, nextWordIndex + MAX_WORDS_TO_LOOK_AHEAD);
  let best: HeardWordAlignment | undefined;
  let bestCount = 0;

  for (let heardIndex = 0; heardIndex < heard.length; heardIndex++) {
    for (let scriptIndex = from; scriptIndex < to; scriptIndex++) {
      if (!sameWord(words[scriptIndex].matchKey, heard[heardIndex])) continue;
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
  state: MatchState,
  alignment: HeardWordAlignment,
): MatchState {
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
  state: MatchState,
  transcript: string,
): MatchState {
  const heard = heardWords(transcript);
  const alignment = bestAlignment(words, heard, state.nextWordIndex);
  return alignment ? markReadAndSkipped(state, alignment) : state;
}
