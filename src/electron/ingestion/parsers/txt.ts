import { IngestError, type ScriptParser } from "../types.js";

const BYTE_ORDER_MARKS: { bytes: number[]; encoding: string }[] = [
  {
    bytes: [0xef, 0xbb, 0xbf],
    encoding: "utf-8",
  },
  {
    bytes: [0xff, 0xfe],
    encoding: "utf-16le",
  },
  {
    bytes: [0xfe, 0xff],
    encoding: "utf-16be",
  },
];

const LEGACY_WINDOWS_ENCODING = "windows-1252";

export function decodeText(data: Buffer): string {
  const encodingFromBom = detectBomEncoding(data);

  if (encodingFromBom) {
    return new TextDecoder(encodingFromBom).decode(data);
  }

  if (containsNulByte(data)) {
    throw new IngestError(
      "PARSE_FAILED",
      "This file does not look like plain text.",
    );
  }

  return decodeAsUtf8OrLegacyWindows(data);
}

function detectBomEncoding(data: Buffer): string | undefined {
  return BYTE_ORDER_MARKS.find(({ bytes }) =>
    bytes.every((byte, i) => data[i] === byte),
  )?.encoding;
}

function containsNulByte(data: Buffer): boolean {
  return data.includes(0);
}

function decodeAsUtf8OrLegacyWindows(data: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder(LEGACY_WINDOWS_ENCODING).decode(data);
  }
}

export const txtParser: ScriptParser = {
  format: "txt",
  extensions: [".txt"],
  mimeTypes: ["text/plain"],
  label: "Text files",
  maxBytes: 5 * 1024 * 1024,
  parse: decodeText,
};
