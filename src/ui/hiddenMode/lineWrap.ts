import { splitTextIntoWords } from "../text/splitTextIntoWords";

export type WrappedLine = {
  words: string[];
  scriptIndexOfLineFirstWord: number;
};

type MeasureTextWidth = (text: string) => number;

export function wrapParagraphsIntoLines(
  paragraphs: string[],
  maxWidth: number,
  measure: MeasureTextWidth,
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  // TODO: Consider how to simplify this indexing.
  let paragraphStartWordIndex = 0;
  for (const paragraph of paragraphs) {
    const words = splitTextIntoWords(paragraph);
    lines.push(...wrapParagraph(words, paragraphStartWordIndex, maxWidth, measure));
    paragraphStartWordIndex += words.length;
  }
  return lines;
}

function wrapParagraph(
  words: string[],
  scriptIndexOfParagraphFirstWord: number,
  maxWidth: number,
  measure: MeasureTextWidth,
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let line: WrappedLine = {
    words: [],
    scriptIndexOfLineFirstWord: scriptIndexOfParagraphFirstWord,
  };
  words.forEach((word, i) => {
    const overflowsLine =
      line.words.length > 0 &&
      measure([...line.words, word].join(" ")) > maxWidth;
    if (overflowsLine) {
      lines.push(line);
      line = {
        words: [],
        scriptIndexOfLineFirstWord: scriptIndexOfParagraphFirstWord + i,
      };
    }
    line.words.push(word);
  });
  if (line.words.length > 0) lines.push(line);
  return lines;
}

export function lineIndexContainingWord(
  lines: WrappedLine[],
  wordIndex: number,
): number {
  const lineAfterWord = lines.findIndex(
    (l) => l.scriptIndexOfLineFirstWord > wordIndex,
  );
  const wordIsOnLastLine = lineAfterWord === -1;
  return Math.max(0, wordIsOnLastLine ? lines.length - 1 : lineAfterWord - 1);
}

export function canvasTextMeasurer(font: string): MeasureTextWidth {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return (text) => text.length * 16;
  context.font = font;
  return (text) => context.measureText(text).width;
}
