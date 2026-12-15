import { MONO_PCM_TAP } from "./monoPcmTap";

/**
 * TODO: Reconsider @types/audioworklet
 * but keep in mind not to use in same folder
 * since different environments type checks will
 * conflict. New folder perhaps?
 */
declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  abstract process(inputs: Float32Array[][]): boolean;
}
declare function registerProcessor(
  name: string,
  processor: new () => AudioWorkletProcessor,
): void;

function downmixToMono(channels: Float32Array[]): Float32Array {
  const mono = new Float32Array(channels[0].length);
  for (const channel of channels) {
    for (let i = 0; i < mono.length; i++)
      mono[i] += channel[i] / channels.length;
  }
  return mono;
}

class MonoPcmTap extends AudioWorkletProcessor {
  process([channels]: Float32Array[][]): boolean {
    const hasInput = channels && channels.length > 0;
    if (hasInput) {
      const mono = downmixToMono(channels);
      this.port.postMessage(mono, [mono.buffer]);
    }
    return true;
  }
}

registerProcessor(MONO_PCM_TAP, MonoPcmTap);
