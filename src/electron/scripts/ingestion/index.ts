import { readFile, stat } from "fs/promises";
import path from "path";
import type {
  AcceptedFileTypes,
  IngestResult,
  Script,
} from "../../../shared/scriptApi.js";
import { createScript } from "./scriptBuilder.js";
import { txtParser } from "./parsers/txt.js";
import { IngestError, type ScriptParser } from "./types.js";

const PARSERS: ScriptParser[] = [txtParser];

const extensionsToParsers = new Map<string, ScriptParser>(
  PARSERS.flatMap((p) => p.extensions.map((ext) => [ext, p] as const)),
);

export function supportedExtensions(): string[] {
  return [...extensionsToParsers.keys()];
}

export function acceptedFileTypes(): AcceptedFileTypes {
  const listOfAcceptedFileTypes: AcceptedFileTypes = {};
  for (const parser of PARSERS) {
    for (const mime of parser.mimeTypes) {
      listOfAcceptedFileTypes[mime] = [
        ...(listOfAcceptedFileTypes[mime] ?? []),
        ...parser.extensions,
      ];
    }
  }
  return listOfAcceptedFileTypes;
}

// Electron's FileFilter wants extensions without the dot.
function fileExtensionsWithoutDot(extensions: string[]): string[] {
  return extensions.map((ext) => ext.slice(1));
}

// For the Dropdown Options in native file dialog ("OS' file opener"),
export function dialogFilters(): Electron.FileFilter[] {
  // Default option
  const allSupported = {
    name: "All supported scripts",
    extensions: fileExtensionsWithoutDot(supportedExtensions()),
  };

  // The rest
  const onePerFormat = PARSERS.map((parser) => ({
    name: parser.label,
    extensions: fileExtensionsWithoutDot(parser.extensions),
  }));

  return [allSupported, ...onePerFormat];
}

function extensionOf(filePath: string): string {
  return path.extname(filePath).toLowerCase();
}

async function ingestFileOrThrow(filePath: string): Promise<Script> {
  const ext = extensionOf(filePath);
  const parser = extensionsToParsers.get(ext);

  if (!parser) {
    const list = supportedExtensions().join(", ");
    throw new IngestError(
      "UNSUPPORTED_FORMAT",
      `${ext ? `${ext} files are` : "This file is"} not supported yet. Supported: ${list}.`,
    );
  }

  let data: Buffer;

  try {
    const info = await stat(filePath);
    if (!info.isFile()) {
      throw new IngestError("READ_FAILED", "That is not a file.");
    }
    if (info.size > parser.maxBytes) {
      const mb = (parser.maxBytes / 1024 / 1024).toFixed(0);
      throw new IngestError(
        "FILE_TOO_LARGE",
        `This file is too large. The limit for ${parser.label.toLowerCase()} is ${mb} MB.`,
      );
    }
    data = await readFile(filePath);
  } catch (err) {
    if (err instanceof IngestError) throw err;
    throw new IngestError(
      "READ_FAILED",
      `Could not read the file (${(err as NodeJS.ErrnoException).code ?? "unknown error"}).`,
    );
  }

  let rawText: string;

  try {
    rawText = await parser.parse(data);
  } catch (err) {
    if (err instanceof IngestError) throw err;
    throw new IngestError("PARSE_FAILED", "The file could not be parsed.");
  }

  const title = path.basename(filePath, path.extname(filePath));
  return createScript({ title, format: parser.format, rawText });
}

export async function ingestFile(filePath: string): Promise<IngestResult> {
  try {
    return {
      status: "ok",
      script: await ingestFileOrThrow(filePath),
    };
  } catch (err) {
    if (err instanceof IngestError) {
      return {
        status: "error",
        code: err.code,
        message: err.message,
      };
    }
    console.error("Unexpected ingestion failure", err);
    return {
      status: "error",
      code: "PARSE_FAILED",
      message: "Something went wrong while reading the file.",
    };
  }
}
