import { describe, expect, it } from "vitest";
import { createScript } from "../src/electron/scripts/ingestion/scriptBuilder";

function createScriptFromText(rawText: string) {
  return createScript({ title: "Test script", format: "txt", rawText });
}

describe("Script creation", () => {
  it("splits text into paragraphs at blank lines", () => {
    const blankLineWithSpaces = "\n   \n";
    const severalBlankLines = "\n\n\n\n";

    const script = createScriptFromText(
      `First.${blankLineWithSpaces}Second.${severalBlankLines}Third.`,
    );

    expect(script.paragraphs).toEqual(["First.", "Second.", "Third."]);
  });

  it("does not start a new paragraph at a single line break", () => {
    const script = createScriptFromText("The quick\nbrown fox");

    expect(script.paragraphs).toHaveLength(1);
  });

  it("counts the words across all paragraphs", () => {
    const script = createScriptFromText("The quick\nbrown fox\n\njumps  high.");

    expect(script.wordCount).toBe(6);
  });

  it("treats Windows line endings like any other line break", () => {
    const script = createScriptFromText("The quick\r\nbrown fox\r\n\r\njumps.");

    expect(script.paragraphs).toEqual(["The quick\nbrown fox", "jumps."]);
  });

  it("rejects a file with no visible text", () => {
    const spacesAndZeroWidthCharacter = " \n\t\u200b\n ";

    expect(() => createScriptFromText(spacesAndZeroWidthCharacter)).toThrow(
      expect.objectContaining({ code: "EMPTY_FILE" }),
    );
  });
});
