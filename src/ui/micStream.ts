import monoPcmTapUrl from "./monoPcmTap.worklet.ts?worker&url";
import { MONO_PCM_TAP } from "./monoPcmTap";
import { WHISPER_SAMPLE_RATE } from "./whisperWav";

class RollingSampleBuffer {
  private readonly ring: Float32Array;
  private totalSamplesAppended = 0;

  constructor(capacity: number) {
    this.ring = new Float32Array(capacity);
  }

  append(chunk: Float32Array) {
    for (let i = 0; i < chunk.length; i++) {
      this.ring[this.toRingIndex(this.totalSamplesAppended + i)] = chunk[i];
    }
    this.totalSamplesAppended += chunk.length;
  }

  /** Returns up to `count` of the newest samples, chronologically. */
  mostRecentChrono(count: number): Float32Array {
    const available = Math.min(this.totalSamplesAppended, this.ring.length);
    const n = Math.min(count, available);
    const firstIndex = this.totalSamplesAppended - n;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = this.ring[this.toRingIndex(firstIndex + i)];
    }
    return out;
  }

  private toRingIndex(sampleIndex: number): number {
    return sampleIndex % this.ring.length;
  }
}

// TODO: Consider renaming for mono audio
function openMic(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1, // Rmb, its a preference, not constrainted! Worklet has downmix to enforce otherwise too rigid.
      echoCancellation: true,
      noiseSuppression: true,
    },
  });
}

function createContextResamplingToWhisperRate(): AudioContext {
  return new AudioContext({ sampleRate: WHISPER_SAMPLE_RATE });
}

function stopTracks(media: MediaStream) {
  media.getTracks().forEach((track) => track.stop());
}

function secondsToSamples(seconds: number): number {
  return Math.round(seconds * WHISPER_SAMPLE_RATE);
}

export class MicStream {
  private readonly ctx: AudioContext;
  private readonly media: MediaStream;
  private readonly buffer: RollingSampleBuffer;

  private constructor(
    ctx: AudioContext,
    media: MediaStream,
    maxSeconds: number,
  ) {
    this.ctx = ctx;
    this.media = media;
    this.buffer = new RollingSampleBuffer(secondsToSamples(maxSeconds));
  }

  static async start(maxSeconds: number): Promise<MicStream> {
    const media = await openMic();
    const ctx = createContextResamplingToWhisperRate();
    try {
      await ctx.audioWorklet.addModule(monoPcmTapUrl);
      const stream = new MicStream(ctx, media, maxSeconds);
      stream.connectTap();
      return stream;
    } catch (e) {
      stopTracks(media);
      await ctx.close();
      throw e;
    }
  }

  private connectTap() {
    const tap = new AudioWorkletNode(this.ctx, MONO_PCM_TAP);
    tap.port.onmessage = (e: MessageEvent<Float32Array>) =>
      this.buffer.append(e.data);
    this.ctx.createMediaStreamSource(this.media).connect(tap);
  }

  recent(seconds: number): Float32Array {
    return this.buffer.mostRecentChrono(secondsToSamples(seconds));
  }

  async stop() {
    stopTracks(this.media);
    await this.ctx.close();
  }
}

export function rootMeanSquare(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumOfSquares = 0;
  for (const s of samples) sumOfSquares += s * s;
  return Math.sqrt(sumOfSquares / samples.length);
}
