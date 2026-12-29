// electron-builder skips missing files without failing, which would ship a broken app.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VISUAL_CPP_RUNTIME_DLLS } from "./visualCppRuntimeDlls.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  "whisper/bin/whisper-server.exe",
  ...VISUAL_CPP_RUNTIME_DLLS.map((dll) => `whisper/bin/${dll}`),
  "whisper/models/ggml-base.en-q5_1.bin",
  "sherpa/model/encoder.int8.onnx",
  "sherpa/model/decoder.int8.onnx",
  "sherpa/model/joiner.int8.onnx",
  "sherpa/model/tokens.txt",
];

const missing = requiredFiles.filter(
  (file) => !existsSync(path.join(root, "resources", file)),
);
if (missing.length > 0) {
  console.error(
    `Missing from resources/:\n  ${missing.join("\n  ")}\n` +
      `Run "npm run setup:whisper" and "npm run setup:sherpa" first.`,
  );
  process.exit(1);
}

function toolsetVersion(exePath) {
  const exe = readFileSync(exePath);
  const peHeader = exe.readUInt32LE(0x3c);
  return { major: exe[peHeader + 26], minor: exe[peHeader + 27] };
}

function fileVersion(dllPath) {
  const dll = readFileSync(dllPath);
  const versionInfoSignature = Buffer.from([0xbd, 0x04, 0xef, 0xfe]);
  const versionInfo = dll.indexOf(versionInfoSignature);
  if (versionInfo === -1) throw new Error(`${dllPath} has no file version.`);
  return {
    major: dll.readUInt16LE(versionInfo + 10),
    minor: dll.readUInt16LE(versionInfo + 8),
  };
}

const isOlder = (a, b) =>
  a.major < b.major || (a.major === b.major && a.minor < b.minor);

// Microsoft only supports a runtime at least as new as the toolset.
const whisperBin = path.join(root, "resources", "whisper", "bin");
const toolset = toolsetVersion(path.join(whisperBin, "whisper-server.exe"));
for (const dll of VISUAL_CPP_RUNTIME_DLLS) {
  const runtime = fileVersion(path.join(whisperBin, dll));
  if (isOlder(runtime, toolset)) {
    console.warn(
      `Warning: ${dll} is ${runtime.major}.${runtime.minor}, but whisper-server was built with ${toolset.major}.${toolset.minor}.\n` +
        `Update Visual Studio, then run "npm run setup:whisper".`,
    );
  }
}
