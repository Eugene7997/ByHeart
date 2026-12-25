import { app } from "electron";
import { spawn, type ChildProcess } from "child_process";
import { existsSync, readdirSync } from "fs";
import net from "net";
import os from "os";
import path from "path";

const DEFAULT_MODEL = "ggml-base.en-q5_1.bin";
export const MAX_SECONDS_WHISPER_HEARS = 5;
// Measured: 256 covers ~5 s of audio and cut a 3 s call from ~600 ms to
// ~140 ms. Audio past 5 s is dropped. 192 made whisper repeat itself.
const AUDIO_CONTEXT_FOR_5_SECONDS = 256;
const MAX_THREADS = 8;
const STARTUP_TIMEOUT_MS = 30_000;
const STARTUP_POLL_MS = 100;
const STDERR_TAIL_CHARS = 2000;
const LOCALHOST = "127.0.0.1";
const HOMEBREW_BIN_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];

function whisperDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "whisper")
    : path.join(app.getAppPath(), "resources", "whisper");
}

function findWhisperExecutable(name: string): string {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  const bundled = path.join(whisperDir(), "bin", exe);
  if (existsSync(bundled)) return bundled;
  if (process.platform === "darwin") {
    const homebrew = HOMEBREW_BIN_DIRS.map((dir) => path.join(dir, exe)).find(
      existsSync,
    );
    if (homebrew) return homebrew;
  }
  return exe;
}

function modelPath(): string {
  const dir = path.join(whisperDir(), "models");
  if (existsSync(path.join(dir, DEFAULT_MODEL)))
    return path.join(dir, DEFAULT_MODEL);
  const anyModel = existsSync(dir)
    ? readdirSync(dir).find((f) => f.endsWith(".bin"))
    : undefined;
  if (!anyModel)
    throw new Error(
      `No whisper model found in ${dir}. Run "npm run setup:whisper".`,
    );
  return path.join(dir, anyModel);
}

function findUnusedPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, LOCALHOST, () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

const sleep = (millisecs: number) =>
  new Promise((r) => setTimeout(r, millisecs));

let serverProcess: ChildProcess | undefined;
let latestServerLaunch: Promise<string> | undefined;
let serverKillRequest = new AbortController();

function serverArgs(port: number): string[] {
  return [
    "--model",
    modelPath(),
    "--threads",
    String(Math.min(MAX_THREADS, os.availableParallelism())),
    "--audio-ctx",
    String(AUDIO_CONTEXT_FOR_5_SECONDS),
    "--flash-attn",
    "--no-fallback",
    "--no-timestamps",
    "--host",
    LOCALHOST,
    "--port",
    String(port),
  ];
}

async function pollUntilResponding(
  url: string,
  server: ChildProcess,
  stop: AbortSignal,
): Promise<void> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (stop.aborted) return;
    try {
      await fetch(url, { signal: AbortSignal.timeout(1000) });
      return;
    } catch {
      await sleep(STARTUP_POLL_MS);
    }
  }
  server.kill();
  throw new Error("whisper-server did not start in time.");
}

// Resolves when the server answers. Rejects as soon as it dies, instead of
// polling until the timeout.
async function waitUntilModelLoaded(
  url: string,
  server: ChildProcess,
  died: Promise<Error>,
): Promise<void> {
  const stopPolling = new AbortController();
  const crashed = died.then((err) => {
    throw err;
  });
  try {
    await Promise.race([
      pollUntilResponding(url, server, stopPolling.signal),
      crashed,
    ]);
  } finally {
    stopPolling.abort();
  }
}

// Keeps only the last STDERR_TAIL_CHARS of output, so a crash can report
// the server's final messages without buffering everything it ever printed.
function keepStderrTail(server: ChildProcess): () => string {
  let tail = "";
  server.stderr?.on("data", (chunk: Buffer) => {
    tail = (tail + chunk.toString()).slice(-STDERR_TAIL_CHARS);
  });
  return () => tail.trim();
}

function whenServerDies(server: ChildProcess): Promise<Error> {
  const stderrTail = keepStderrTail(server);
  return new Promise((resolve) => {
    const died = (reason: string) =>
      resolve(new Error(`whisper-server ${reason}: ${stderrTail()}`));
    server.on("error", (err) => died(`failed to start (${err.message})`));
    server.on("exit", (code, signal) =>
      died(signal ? `was killed by ${signal}` : `exited with code ${code}`),
    );
  });
}

// A dead server's late events must not wipe out a newer server's cache entry.
function clearCacheIfCurrent(server: ChildProcess): void {
  if (serverProcess !== server) return;
  serverProcess = undefined;
  latestServerLaunch = undefined;
}

async function launchServer(serverKillRequested: AbortSignal): Promise<string> {
  const port = await findUnusedPort();
  serverKillRequested.throwIfAborted();
  const url = `http://${LOCALHOST}:${port}`;
  const executable = findWhisperExecutable("whisper-server");
  const server = spawn(executable, serverArgs(port), {
    windowsHide: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  serverProcess = server;

  const died = whenServerDies(server);
  void died.then(() => clearCacheIfCurrent(server));

  await waitUntilModelLoaded(url, server, died);
  return url;
}

function serverUrl(): Promise<string> {
  if (latestServerLaunch) return latestServerLaunch;

  const currentLaunch = launchServer(serverKillRequest.signal).catch((err) => {
    const noNewerLaunch = latestServerLaunch === currentLaunch;
    if (noNewerLaunch) latestServerLaunch = undefined;
    throw err;
  });
  latestServerLaunch = currentLaunch;
  return currentLaunch;
}

export async function loadWhisperModel(): Promise<void> {
  await serverUrl();
}

export function killWhisperServer(): void {
  serverKillRequest.abort(
    new Error("whisper-server was stopped while starting."),
  );
  serverKillRequest = new AbortController();
  serverProcess?.kill();
  serverProcess = undefined;
  latestServerLaunch = undefined;
}

type InferenceResponse = { text?: string; error?: string };

// Whisper pads its output with leading spaces and line breaks between segments.
function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export async function transcribe(
  wav16kHzMono: ArrayBuffer,
  expectedWords?: string,
): Promise<string> {
  const url = await serverUrl();
  const form = new FormData();
  form.append(
    "file",
    new Blob([wav16kHzMono], { type: "audio/wav" }),
    "audio.wav",
  );
  form.append("response_format", "json");
  if (expectedWords) {
    form.append("prompt", expectedWords);
  }

  const res = await fetch(`${url}/inference`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    throw new Error(
      `whisper-server failed (${res.status}): ${await res.text()}`,
    );
  }

  const { text, error } = (await res.json()) as InferenceResponse;

  if (error) {
    throw new Error(`whisper-server failed: ${error}`);
  }

  return collapseWhitespace(text ?? "");
}
