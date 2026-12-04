import { app } from "electron";
import { execFile } from "child_process";
import { existsSync, readdirSync } from "fs";
import { mkdtemp, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const DEFAULT_MODEL = "ggml-base.en-q5_1.bin";

function whisperDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "whisper")
    : path.join(app.getAppPath(), "resources", "whisper");
}

function cliPath(): string {
  const exe = process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli";
  const bundled = path.join(whisperDir(), "bin", exe);
  if (existsSync(bundled)) return bundled;
  if (process.platform === "darwin") {
    const brew = ["/opt/homebrew/bin", "/usr/local/bin"]
      .map((dir) => path.join(dir, exe))
      .find(existsSync);
    if (brew) return brew;
  }
  return exe;
}

function modelPath(): string {
  const dir = path.join(whisperDir(), "models");
  if (existsSync(path.join(dir, DEFAULT_MODEL)))
    return path.join(dir, DEFAULT_MODEL);
  const found = existsSync(dir)
    ? readdirSync(dir).find((f) => f.endsWith(".bin"))
    : undefined;
  if (!found)
    throw new Error(
      `No whisper model found in ${dir}. Run "npm run setup:whisper".`,
    );
  return path.join(dir, found);
}

// Transcribes a 16 kHz mono 16-bit PCM WAV file's bytes and returns the text.
export async function transcribe(wav: Uint8Array): Promise<string> {
  // TODO: Temp file for now for prototyping.
  const tmp = await mkdtemp(path.join(os.tmpdir(), "byheart-"));
  const file = path.join(tmp, "input.wav");
  try {
    await writeFile(file, wav);
    const args = [
      "-m",
      modelPath(),
      "-f",
      file,
      "-t",
      String(Math.min(8, os.availableParallelism())),
      "-nt", // no timestamps
      "-np", // only print the transcript
    ];
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        cliPath(),
        args,
        { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
        (err, out, stderr) => {
          if (err)
            reject(new Error(`whisper-cli failed: ${stderr || err.message}`));
          else resolve(out);
        },
      );
    });
    return stdout.replace(/\s+/g, " ").trim();
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
