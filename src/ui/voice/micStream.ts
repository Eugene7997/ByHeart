import type { SpeechSampleRate } from "../../shared/speechApi";
import monoPcmTapUrl from "./monoPcmTap.worklet.ts?worker&url";
import { MONO_PCM_TAP } from "./monoPcmTap";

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

const SPEECH_SAMPLE_RATE: SpeechSampleRate = 16000;

function createContextResamplingToSpeechRate(): AudioContext {
  return new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
}

function stopTracks(media: MediaStream) {
  media.getTracks().forEach((track) => track.stop());
}

export class MicStream {
  private readonly ctx: AudioContext;
  private readonly media: MediaStream;
  private readonly tap: AudioWorkletNode;

  private constructor(ctx: AudioContext, media: MediaStream) {
    this.ctx = ctx;
    this.media = media;
    this.tap = new AudioWorkletNode(ctx, MONO_PCM_TAP);
    ctx.createMediaStreamSource(media).connect(this.tap);
  }

  static async start(): Promise<MicStream> {
    const media = await openMic();
    const ctx = createContextResamplingToSpeechRate();
    try {
      await ctx.audioWorklet.addModule(monoPcmTapUrl);
      return new MicStream(ctx, media);
    } catch (e) {
      stopTracks(media);
      await ctx.close();
      throw e;
    }
  }

  onAudio(
    secondsPerBatch: number,
    listener: (samples: Float32Array) => void,
  ): () => void {
    const batch = new Float32Array(
      Math.round(secondsPerBatch * SPEECH_SAMPLE_RATE),
    );
    let filled = 0;
    this.tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
      for (const sample of e.data) {
        batch[filled++] = sample;
        if (filled === batch.length) {
          listener(batch.slice());
          filled = 0;
        }
      }
    };
    return () => {
      // Takes one listener at a time.
      // Returns a function that disconnects it.
      this.tap.port.onmessage = null;
    };
  }

  async stop() {
    stopTracks(this.media);
    await this.ctx.close();
  }
}
