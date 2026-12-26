// window.scripts, shared by the main process, the preload and the UI

// TODO: Extend as new parsers are added.
export type ScriptFormat = "txt";

// TODO: Think about how to remove comments but still signal the "why"s.
/** A script after ingestion, normalized so the teleprompter never sees format details. */
export type Script = {
  // Display title is the file name without its extension.
  title: string;
  format: ScriptFormat;
  // Full plain text with "\n" line endings.
  text: string;
  // Text split on blank lines, trimmed, with empty entries dropped.
  paragraphs: string[];
  wordCount: number;
};

export type IngestErrorCode =
  | "UNSUPPORTED_FORMAT"
  | "FILE_TOO_LARGE"
  | "EMPTY_FILE"
  | "NOT_ENGLISH"
  | "READ_FAILED"
  | "PARSE_FAILED";

export type IngestResult =
  | { status: "ok"; script: Script }
  | { status: "canceled" }
  | { status: "error"; code: IngestErrorCode; message: string };

// MIME type to extensions, e.g. { "text/plain": [".txt"] }. Rmb react-dropzone
export type AcceptedFileTypes = Record<string, string[]>;

export interface ScriptApi {
  /** Show the native open dialog and ingest the chosen file. */
  open(): Promise<IngestResult>;
  ingestDroppedFile(file: File): Promise<IngestResult>;
  acceptedFileTypes(): Promise<AcceptedFileTypes>;
}
