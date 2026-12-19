// sherpa-onnx-node ships JSDoc types, not .d.ts files. Only what we use is declared.
// Names must match the library. e.g. "Online" means streaming, not internet.
declare module "sherpa-onnx-node" {
  export interface OnlineStream {
    acceptWaveform(audio: { samples: Float32Array; sampleRate: number }): void;
  }

  export class OnlineRecognizer {
    constructor(config: {
      featConfig: { sampleRate: number; featureDim: number };
      modelConfig: {
        transducer: { encoder: string; decoder: string; joiner: string };
        tokens: string;
        numThreads: number;
        provider: "cpu";
      };
      enableEndpoint: boolean;
    });
    createStream(): OnlineStream;
    isReady(stream: OnlineStream): boolean;
    decode(stream: OnlineStream): void;
    isEndpoint(stream: OnlineStream): boolean;
    reset(stream: OnlineStream): void;
    getResult(stream: OnlineStream): { text: string };
  }

  const sherpaOnnx: { OnlineRecognizer: typeof OnlineRecognizer };
  export default sherpaOnnx;
}
