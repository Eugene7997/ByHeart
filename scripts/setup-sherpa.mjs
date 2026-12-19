import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODEL =
  "sherpa-onnx-nemo-streaming-fast-conformer-transducer-en-80ms-int8";

async function downloadVerified(dest) {
  const url = 
    `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${MODEL}.tar.bz2`;
  const expectedSha256 =
    "7bd33a914e93370a1ba9c2066d9e841bdcad8613fa2a00537c1ae15d851a14d8";
  
  console.log(`Downloading ${url}`);
  
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}): ${url}`);
  }
  
  const archive = Buffer.from(await res.arrayBuffer());
  const sha256 = createHash("sha256").update(archive).digest("hex");
  
  if (sha256 !== expectedSha256) {
    throw new Error(`Checksum mismatch for ${url}: got ${sha256}`);
  }
  
  writeFileSync(dest, archive);
}

function extract(archiveFilePath, destinationFolder) {
  // Git Bash puts a GNU tar first in PATH that misreads Windows drive paths.
  const tar =
    process.platform === "win32"
      ? path.join(
          process.env.SystemRoot ?? "C:\\Windows",
          "System32",
          "tar.exe",
        )
      : "tar";
  execFileSync(tar, ["-xf", archiveFilePath, "-C", destinationFolder], { stdio: "inherit" });
}

async function setupModel() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const modelDir = path.join(root, "resources", "sherpa", "model");
  if (existsSync(modelDir)) {
    console.log(`Sherpa model already present in ${modelDir}`);
    return;
  }
  const extractionHolderTempDir = mkdtempSync(path.join(os.tmpdir(), "sherpa-"));
  const incompleteModelDir = `${modelDir}.part`;
  try {
    const archive = path.join(extractionHolderTempDir, "model.tar.bz2");
    await downloadVerified(archive);
    extract(archive, extractionHolderTempDir);
    
    rmSync(incompleteModelDir, { recursive: true, force: true });
    mkdirSync(incompleteModelDir, { recursive: true });
    
    const modelFiles = [
      "encoder.int8.onnx",
      "decoder.int8.onnx",
      "joiner.int8.onnx",
      "tokens.txt",
    ];
    // Get only the files we need
    for (const file of modelFiles)
      copyFileSync(
        path.join(extractionHolderTempDir, MODEL, file),
        path.join(incompleteModelDir, file),
      );
    renameSync(incompleteModelDir, modelDir);
    
    console.log(`Installed ${MODEL} to ${modelDir}`);
  } finally {
    rmSync(extractionHolderTempDir, { recursive: true, force: true });
  }
}

await setupModel();
