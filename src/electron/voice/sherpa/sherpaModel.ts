import { existsSync } from "fs";
import path from "path";
import sherpaOnnx, { type OnlineRecognizer } from "sherpa-onnx-node";
import {
  SPEECH_SAMPLE_RATE,
  type RecentWordsReceiver,
  type SpeechSession,
} from "../speechRecognizer.js";

export function loadSherpaModel(dir: string): OnlineRecognizer {
  if (!existsSync(dir)) {
    throw new Error(
      `No sherpa model found in ${dir}. Run "npm run setup:sherpa".`,
    );
  }
  return new sherpaOnnx.OnlineRecognizer({
    featConfig: { sampleRate: SPEECH_SAMPLE_RATE, featureDim: 80 },
    modelConfig: {
      transducer: {
        encoder: path.join(dir, "encoder.int8.onnx"),
        decoder: path.join(dir, "decoder.int8.onnx"),
        joiner: path.join(dir, "joiner.int8.onnx"),
      },
      tokens: path.join(dir, "tokens.txt"),
      numThreads: 2,
      provider: "cpu",
    },
    enableEndpoint: true,
  });
}

// Sherpa repeats the whole utterance in every result, however long it gets.
function keepLastWords(utterance: string): string {
  const wordsSpokenInAFewSeconds = 10; // arbitrarily set
  return utterance
    .trim()
    .split(/\s+/)
    .slice(-wordsSpokenInAFewSeconds)
    .join(" ");
}

export function openSherpaSession(
  sherpaModel: OnlineRecognizer,
  { onRecentWords }: RecentWordsReceiver,
): SpeechSession {
  const stream = sherpaModel.createStream();
  let lastUtterance = "";
  let closed = false;

  return {
    acceptAudio(samples) {
      if (closed) return;
      stream.acceptWaveform({ samples, sampleRate: SPEECH_SAMPLE_RATE });
      while (sherpaModel.isReady(stream)) {
        sherpaModel.decode(stream);
      }

      const utterance = sherpaModel.getResult(stream).text;
      const heardSomethingNew = utterance !== "" && utterance !== lastUtterance;
      lastUtterance = utterance;
      if (heardSomethingNew) {
        onRecentWords(keepLastWords(utterance));
      }
      if (sherpaModel.isEndpoint(stream)) {
        sherpaModel.reset(stream);
      }
    },
    acceptHint() {},
    closeAndSendNoMoreWords() {
      closed = true;
    },
  };
}
