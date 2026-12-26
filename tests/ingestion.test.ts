import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ingestFile } from "../src/electron/scripts/ingestion/index";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "byheart-ingestion-"));
});

afterEach(() => rm(folder, { recursive: true }));

async function writeAndIngestFile(fileName: string, content: string | Buffer) {
  const filePath = path.join(folder, fileName);
  await writeFile(filePath, content);
  return ingestFile(filePath);
}

describe("Ingestion", () => {
  it("turns a text file into a script titled after the file", async () => {
    const result = await writeAndIngestFile("My speech.txt", "Hello there.");

    expect(result).toMatchObject({
      status: "ok",
      script: { title: "My speech", text: "Hello there." },
    });
  });

  it("accepts a file extension in capital letters", async () => {
    const result = await writeAndIngestFile("SPEECH.TXT", "Hello there.");

    expect(result.status).toBe("ok");
  });

  const utf16LittleEndian = Buffer.from("\ufeffcafé", "utf16le");
  it.each([
    { encoding: "UTF-8", content: Buffer.from("café") },
    { encoding: "UTF-8 with BOM", content: Buffer.from("\ufeffcafé") },
    { encoding: "UTF-16 little endian", content: utf16LittleEndian },
    {
      encoding: "UTF-16 big endian",
      content: Buffer.from(utf16LittleEndian).swap16(),
    },
    {
      encoding: "legacy Windows (1252)",
      content: Buffer.from([0x63, 0x61, 0x66, 0xe9]),
    },
  ])("reads accented letters in $encoding", async ({ content }) => {
    const result = await writeAndIngestFile("menu.txt", content);

    expect(result).toMatchObject({ status: "ok", script: { text: "café" } });
  });
});

describe("Ingestion errors", () => {
  it("rejects a format that is not supported", async () => {
    const result = await writeAndIngestFile("speech.pdf", "Hello there.");

    expect(result).toMatchObject({
      status: "error",
      code: "UNSUPPORTED_FORMAT",
    });
  });

  it("accepts a text file of 5 MB but rejects a larger one", async () => {
    const fiveMegabytes = 5 * 1024 * 1024;

    const atLimit = await writeAndIngestFile(
      "at-limit.txt",
      Buffer.alloc(fiveMegabytes, "a"),
    );
    const overLimit = await writeAndIngestFile(
      "over-limit.txt",
      Buffer.alloc(fiveMegabytes + 1, "a"),
    );

    expect(atLimit.status).toBe("ok");
    expect(overLimit).toMatchObject({
      status: "error",
      code: "FILE_TOO_LARGE",
    });
  });

  it("rejects an empty file", async () => {
    const result = await writeAndIngestFile("empty.txt", "");

    expect(result).toMatchObject({ status: "error", code: "EMPTY_FILE" });
  });

  it("rejects a binary file renamed to .txt", async () => {
    const binaryContent = Buffer.from([0x50, 0x4b, 0x00, 0x04]);

    const result = await writeAndIngestFile("photo.txt", binaryContent);

    expect(result).toMatchObject({ status: "error", code: "PARSE_FAILED" });
  });

  it("reports a file that does not exist", async () => {
    const result = await ingestFile(path.join(folder, "missing.txt"));

    expect(result).toMatchObject({ status: "error", code: "READ_FAILED" });
  });

  it("rejects a folder named like a text file", async () => {
    const folderPath = path.join(folder, "folder.txt");
    await mkdir(folderPath);

    const result = await ingestFile(folderPath);

    expect(result).toMatchObject({ status: "error", code: "READ_FAILED" });
  });

  // Not in scriptLanguage.test.ts because this checks that ingestFile returns
  // the error. scriptLanuage.test.ts checks which languages are rejected instead.
  it("rejects a script that is not in English", async () => {
    const result = await writeAndIngestFile(
      "speech.txt",
      "Bonjour à tous. Aujourd'hui je voudrais vous parler de notre produit.",
    );

    expect(result).toMatchObject({ status: "error", code: "NOT_ENGLISH" });
  });
});
