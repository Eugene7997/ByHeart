import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  renameSync,
  statSync,
  chmodSync,
} from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

// Binary build whisper.cpp v1.9.6.
const WHISPER_BUILD = "b5907";
const RELEASE_URL = `https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_BUILD}`;
const MODEL_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";
// whisper.cpp ships no macOS CLI,
// we use GitHub Actions to build our own
const MAC_REPO = "Eugene7997/ByHeart";
const MAC_ASSET = "whisper-cli-macos-universal.tar.gz";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const whisperDir = path.join(root, "resources", "whisper");
const binDir = path.join(whisperDir, "bin");
const modelsDir = path.join(whisperDir, "models");
const model = process.argv[2] ?? "base.en-q5_1";

function binaryAsset() {
  const { platform, arch } = process;
  if (platform === "win32" && arch === "x64") return "whisper-bin-x64.zip";
  if (platform === "win32" && arch === "arm64")
    return "whisper-bin-win-cpu-arm64.zip";
  if (platform === "linux" && arch === "x64")
    return "whisper-bin-ubuntu-x64.tar.gz";
  if (platform === "linux" && arch === "arm64")
    return "whisper-bin-ubuntu-arm64.tar.gz";
  if (platform === "darwin") return MAC_ASSET; 
  return null;
}

async function fetchBinary(asset, dest) {
  if (asset !== MAC_ASSET) return download(`${RELEASE_URL}/${asset}`, dest);
  const tag = `whisper-cli-${WHISPER_BUILD}`;
  // public repo
  try {
    return await download(
      `https://github.com/${MAC_REPO}/releases/download/${tag}/${asset}`,
      dest,
    );
  } catch {
    // TODO: Temp solution, while the repo is private, let gh handle auth 
    console.log(`Public download failed, retrying with the GitHub CLI`);
  }
  try {
    execFileSync(
      "gh",
      [
        "release",
        "download",
        tag,
        "-R",
        MAC_REPO,
        "-p",
        asset,
        "-O",
        dest,
      ],
      { stdio: "inherit" },
    );
  } catch (err) {
    throw new Error(
      `Could not download ${asset} with the GitHub CLI. Install gh and run "gh auth login", ` +
        `and make sure the "Build whisper-cli (macOS)" workflow has run for ${WHISPER_BUILD}.\n${err.message}`,
    );
  }
}

async function download(url, dest) {
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok || !res.body)
    throw new Error(`Download failed (${res.status}): ${url}`);
  const tmp = `${dest}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  renameSync(tmp, dest);
}

function extract(archive, dest) {
  const tar =
    process.platform === "win32"
      ? path.join(
          process.env.SystemRoot ?? "C:\\Windows",
          "System32",
          "tar.exe",
        )
      : "tar";
  execFileSync(tar, ["-xf", archive, "-C", dest], { stdio: "inherit" });
}

function flatten(dir, target, exe) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) flatten(p, target, exe);
    else if (name === exe || /\.(dll|so|dylib)(\.\d+)*$/.test(name))
      copyFileSync(p, path.join(target, name));
  }
}

async function setupBinary() {
  const exe = process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli";
  if (existsSync(path.join(binDir, exe))) {
    console.log(`whisper-cli already present in ${binDir}`);
    return;
  }
  const asset = binaryAsset();
  if (!asset) {
    console.warn(
      `No prebuilt whisper.cpp binary for ${process.platform}/${process.arch}.\n` +
        `Build it and copy whisper-cli into ${binDir}.`,
    );
    return;
  }
  const tmp = path.join(os.tmpdir(), `whisper-${WHISPER_BUILD}-${Date.now()}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const archive = path.join(tmp, asset);
    await fetchBinary(asset, archive);
    const out = path.join(tmp, "out");
    mkdirSync(out);
    extract(archive, out);
    mkdirSync(binDir, { recursive: true });
    flatten(out, binDir, exe);
    if (!existsSync(path.join(binDir, exe)))
      throw new Error(`${exe} not found in ${asset}`);
    if (process.platform !== "win32") chmodSync(path.join(binDir, exe), 0o755);
    console.log(`Installed whisper.cpp ${WHISPER_BUILD} to ${binDir}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function setupModel() {
  const file = `ggml-${model}.bin`;
  const dest = path.join(modelsDir, file);
  if (existsSync(dest)) {
    console.log(`Model ${file} already present`);
    return;
  }
  mkdirSync(modelsDir, { recursive: true });
  await download(`${MODEL_URL}/${file}`, dest);
  console.log(`Installed model ${file}`);
}

await setupBinary();
await setupModel();
