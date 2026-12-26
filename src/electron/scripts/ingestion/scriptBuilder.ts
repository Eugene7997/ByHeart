import type { Script, ScriptFormat } from "../../../shared/scriptApi.js";
import { isClearlyNotEnglish } from "./isClearlyNotEnglish.js";
import { normalizeText } from "./normalize.js";
import { IngestError } from "./types.js";

export interface CreateScriptInput {
  title: string;
  format: ScriptFormat;
  rawText: string;
}

export function splitIntoParagraphs(normalizedText: string): string[] {
  return normalizedText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export function countWords(text: string): number {
  return text
    .split(/\s+/)
    .filter((word) => word !== "")
    .length;
}

export function createScript({
  title,
  format,
  rawText,
}: CreateScriptInput): Script {
  
  const text = normalizeText(rawText);
  
  if (text.length === 0) {
    throw new IngestError("EMPTY_FILE", "This file has no text in it.");
  }

  const paragraphs = splitIntoParagraphs(text);

  if (isClearlyNotEnglish(paragraphs)) {
    throw new IngestError(
      "NOT_ENGLISH",
      "ByHeart only follows English scripts for now.",
    );
  }

  return {
    title,
    format,
    text,
    paragraphs,
    wordCount: countWords(text),
  };
}
