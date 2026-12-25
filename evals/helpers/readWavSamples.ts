import { readFileSync } from "node:fs";
import { SPEECH_SAMPLE_RATE } from "../../src/electron/voice/speechRecognizer";

export function readWavSamples(filePath: string): Float32Array {
  const wav = readFileSync(filePath);
  let sampleFormat = "";
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString("ascii", offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (chunkId === "fmt ") {
      const encoding = wav.readUInt16LE(start);
      const channels = wav.readUInt16LE(start + 2);
      const sampleRate = wav.readUInt32LE(start + 4);
      const bits = wav.readUInt16LE(start + 14);
      sampleFormat = `${encoding}/${channels}/${sampleRate}/${bits}`;
    }
    if (chunkId === "data") {
      const mono16BitPcm = `1/1/${SPEECH_SAMPLE_RATE}/16`;
      if (sampleFormat !== mono16BitPcm) {
        throw new Error(`${filePath} must be a 16 kHz mono 16-bit PCM WAV.`);
      }
      const end = Math.min(start + chunkSize, wav.length);
      return Float32Array.from(
        { length: Math.floor((end - start) / 2) },
        (_, i) => wav.readInt16LE(start + i * 2) / 0x8000,
      );
    }
    offset = start + chunkSize + (chunkSize % 2);
  }
  throw new Error(`${filePath} has no audio data.`);
}
