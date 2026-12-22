import { describe, expect, it } from "vitest";
import {
  lineIndexContainingWord,
  wrapParagraphsIntoLines,
} from "../src/ui/hiddenMode/lineWrap";

// TODO: Test canvasTextMeasurer, including its fallback when there is no canvas context. It needs a DOM (jsdom or e2e).

function wrapByCharacterCount(paragraphs: string[], maxCharacters: number) {
  return wrapParagraphsIntoLines(
    paragraphs,
    maxCharacters,
    (text) => text.length,
  );
}

function listLineTexts(lines: ReturnType<typeof wrapByCharacterCount>) {
  return lines.map((line) => line.words.join(" "));
}

describe("Overlay lines", () => {
  it("puts as many words on a line as fit", () => {
    const exactWidthOfFirstLine = "The quick".length;

    const lines = wrapByCharacterCount(
      ["The quick brown fox jumps."],
      exactWidthOfFirstLine,
    );

    expect(listLineTexts(lines)).toEqual(["The quick", "brown fox", "jumps."]);
  });

  it("starts a new line for each paragraph", () => {
    const lines = wrapByCharacterCount(["Hello.", "Welcome."], 100);

    expect(listLineTexts(lines)).toEqual(["Hello.", "Welcome."]);
  });

  it("gives a word wider than the overlay its own line", () => {
    const lines = wrapByCharacterCount(["Extraordinary day everyone"], 5);

    expect(listLineTexts(lines)).toEqual(["Extraordinary", "day", "everyone"]);
  });

  it("counts the first word of each line across the whole script", () => {
    const lines = wrapByCharacterCount(["The quick brown fox", "jumps."], 9);

    expect(lines.map((line) => line.scriptIndexOfLineFirstWord)).toEqual([
      0, 2, 4,
    ]);
  });

  it("skips an empty paragraph without shifting word indexes", () => {
    const lines = wrapByCharacterCount(["Hello.", "", "Welcome."], 100);

    expect(listLineTexts(lines)).toEqual(["Hello.", "Welcome."]);
    expect(lines.map((line) => line.scriptIndexOfLineFirstWord)).toEqual([
      0, 1,
    ]);
  });
});

describe("Line containing the next word", () => {
  const lines = wrapByCharacterCount(["The quick brown fox", "jumps high."], 11);

  it.each([
    { position: "first word of the script", wordIndex: 0, lineIndex: 0 },
    { position: "last word of the first line", wordIndex: 1, lineIndex: 0 },
    { position: "first word of a line", wordIndex: 2, lineIndex: 1 },
    { position: "last word of a line", wordIndex: 3, lineIndex: 1 },
    { position: "first word of a paragraph", wordIndex: 4, lineIndex: 2 },
  ])("finds the line from the $position", ({ wordIndex, lineIndex }) => {
    expect(lineIndexContainingWord(lines, wordIndex)).toBe(lineIndex);
  });

  it("stays on the last line when the script is finished", () => {
    const wordIndexAfterLastWord = 6;

    expect(lineIndexContainingWord(lines, wordIndexAfterLastWord)).toBe(2);
  });

  it("stays on the first line when the word index is before the script", () => {
    expect(lineIndexContainingWord(lines, -1)).toBe(0);
  });

  it("returns the first line when there are no lines", () => {
    expect(lineIndexContainingWord([], 0)).toBe(0);
  });
});
