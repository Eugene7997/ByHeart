import type { IngestErrorCode, ScriptFormat } from "../../../shared/scriptApi.js";

/**
 * A parser turns the raw bytes of one file format into plain text.
 * Normalization (line endings, paragraphs, word count) happens afterwards in one shared place, so parsers only deal with their own format.
 */
export interface ScriptParser {
  format: ScriptFormat;
  extensions: string[]; // e.g. [".txt"]
  mimeTypes: string[];  // e.g. ["text/plain"]
  label: string; // For open dialog display name
  maxBytes: number;
  parse(data: Buffer): string | Promise<string>;
}

export class IngestError extends Error {
  readonly code: IngestErrorCode;

  constructor(code: IngestErrorCode, message: string) {
    super(message);
    this.name = "IngestError";
    this.code = code;
  }
}
