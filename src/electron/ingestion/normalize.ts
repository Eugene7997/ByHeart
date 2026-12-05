const ODD_WHITESPACE = /[\t\u00a0\u2000-\u200a\u202f\u205f\u3000]/g;
const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff]/g;

export function normalizeText(rawText: string): string {
  return rawText
    .replace(/\r\n?/g, "\n")
    .replace(ODD_WHITESPACE, " ")
    .replace(ZERO_WIDTH, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}
