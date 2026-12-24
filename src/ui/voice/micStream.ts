import type { SpeechSampleRate } from "../../shared/speechApi";
import monoPcmTapUrl from "./monoPcmTap.worklet.ts?worker&url";
import { MONO_PCM_TAP } from "./monoPcmTap";

// TODO: Consider renaming for mono audio
function openDefaultMic(): Promise<MediaStream> {
  return requestAudio({});
}

function openExactMic(micId: string): Promise<MediaStream> {
  // Without "exact", Chromium ignores the id and opens the default mic.
  return requestAudio({ deviceId: { exact: micId } });
}

function requestAudio(device: MediaTrackConstraints): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      ...device,
      channelCount: 1, // Rmb, its a preference, not constrainted! Worklet has downmix to enforce otherwise too rigid.
      echoCancellation: true,
      noiseSuppression: true,
    },
  });
}

async function openChosenOrDefaultMic(
  chosenMicId: string | null,
): Promise<MediaStream> {
  if (chosenMicId === null) {
    return openDefaultMic();
  }
  try {
    return await openExactMic(chosenMicId);
  } catch (e) {
    const isChosenMicUnplugged = e instanceof OverconstrainedError;
    if (isChosenMicUnplugged) {
      return openDefaultMic();
    }
    throw e;
  }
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

  static async start(chosenMicId: string | null): Promise<MicStream> {
    const media = await openChosenOrDefaultMic(chosenMicId);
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

  onMicLost(listener: () => void) {
    // The browser fires "ended" when the mic is unplugged, not when we stop it.
    this.media
      .getAudioTracks()
      .forEach((track) => track.addEventListener("ended", listener));
  }

  async stop() {
    stopTracks(this.media);
    await this.ctx.close();
  }
}
