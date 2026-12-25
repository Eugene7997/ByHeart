import { describe, expect, it } from "vitest";
import { RollingSampleBuffer } from "../src/electron/voice/whisper/rollingSampleBuffer";
import { encodeWav } from "../src/electron/voice/whisper/wav";

function createBufferWithChunks(capacity: number, chunks: number[][]) {
  const buffer = new RollingSampleBuffer(capacity);
  chunks.forEach((chunk) => buffer.append(new Float32Array(chunk)));
  return buffer;
}

function readNewestSamples(buffer: RollingSampleBuffer, count: number) {
  return Array.from(buffer.mostRecentChrono(count));
}

describe("Rolling sample buffer", () => {
  it("gives the newest samples in order after it wraps", () => {
    const buffer = createBufferWithChunks(5, [
      [1, 2, 3],
      [4, 5, 6, 7],
    ]);

    expect(readNewestSamples(buffer, 5)).toEqual([3, 4, 5, 6, 7]);
    expect(readNewestSamples(buffer, 2)).toEqual([6, 7]);
  });

  it("keeps the newest samples of a chunk larger than the buffer", () => {
    const buffer = createBufferWithChunks(3, [[1], [2, 3, 4, 5, 6, 7, 8]]);

    expect(readNewestSamples(buffer, 3)).toEqual([6, 7, 8]);
  });

  it("gives fewer samples when not enough have arrived", () => {
    const buffer = createBufferWithChunks(5, [[1, 2]]);

    expect(readNewestSamples(buffer, 4)).toEqual([1, 2]);
  });

  it("gives no samples before any audio arrives", () => {
    const buffer = createBufferWithChunks(5, []);

    expect(readNewestSamples(buffer, 5)).toEqual([]);
  });

  it("gives no more samples than it can hold", () => {
    const buffer = createBufferWithChunks(3, [[1, 2, 3, 4, 5]]);

    expect(readNewestSamples(buffer, 5)).toEqual([3, 4, 5]);
  });

  it("does not change samples already given when new audio arrives", () => {
    const buffer = createBufferWithChunks(3, [[1, 2, 3]]);
    const samplesGiven = buffer.mostRecentChrono(3);

    buffer.append(new Float32Array([4, 5, 6]));

    expect(Array.from(samplesGiven)).toEqual([1, 2, 3]);
  });
});

// Field offsets come from the WAV format, not from our encoder.
function readWav(wav: ArrayBuffer) {
  const bytes = Buffer.from(wav);
  return {
    riffId: bytes.toString("ascii", 0, 4),
    bytesAfterRiffSize: bytes.readUInt32LE(4),
    waveId: bytes.toString("ascii", 8, 12),
    formatId: bytes.toString("ascii", 12, 16),
    formatBytes: bytes.readUInt32LE(16),
    encoding: bytes.readUInt16LE(20),
    channels: bytes.readUInt16LE(22),
    sampleRate: bytes.readUInt32LE(24),
    bytesPerSecond: bytes.readUInt32LE(28),
    bytesPerFrame: bytes.readUInt16LE(32),
    bitsPerSample: bytes.readUInt16LE(34),
    dataId: bytes.toString("ascii", 36, 40),
    dataBytes: bytes.readUInt32LE(40),
    samples: Array.from({ length: (bytes.length - 44) / 2 }, (_, i) =>
      bytes.readInt16LE(44 + i * 2),
    ),
  };
}

describe("WAV for whisper", () => {
  it("writes a 16 kHz mono 16-bit header", () => {
    const wav = readWav(encodeWav(new Float32Array(3), 16000));

    expect(wav).toEqual({
      riffId: "RIFF",
      bytesAfterRiffSize: 42,
      waveId: "WAVE",
      formatId: "fmt ",
      formatBytes: 16,
      encoding: 1,
      channels: 1,
      sampleRate: 16000,
      bytesPerSecond: 32000,
      bytesPerFrame: 2,
      bitsPerSample: 16,
      dataId: "data",
      dataBytes: 6,
      samples: [0, 0, 0],
    });
  });

  it("keeps the order, sign and volume of the samples", () => {
    const samples = new Float32Array([0.5, -0.5, 0.25, 0, -0.125]);

    const wav = readWav(encodeWav(samples, 16000));

    const volumes = wav.samples.map((sample) => sample / 0x8000);
    expect(volumes).toHaveLength(samples.length);
    volumes.forEach((volume, i) => expect(volume).toBeCloseTo(samples[i], 3));
  });

  it("clips samples louder than full scale", () => {
    const samples = new Float32Array([1, 1.5, -1, -1.5]);

    const wav = readWav(encodeWav(samples, 16000));

    expect(wav.samples).toEqual([32767, 32767, -32768, -32768]);
  });
});
