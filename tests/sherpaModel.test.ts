import { existsSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { readWavSamples } from "../evals/helpers/readWavSamples";
import { createSherpaRecognizer } from "../src/electron/voice/sherpa/sherpaRecognizer";
import { SPEECH_SAMPLE_RATE } from "../src/electron/voice/speechRecognizer";

const projectRoot = path.join(import.meta.dirname, "..");
const modelDir = path.join(projectRoot, "resources", "sherpa", "model");

// The recognizer asks Electron where the model folder is.
vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getAppPath: () => path.join(import.meta.dirname, ".."),
  },
}));

async function recognizeRecording(): Promise<string[]> {
  const recentWords: string[] = [];
  const recognizer = createSherpaRecognizer();
  await recognizer.loadModel();
  const session = recognizer.openSession({
    onRecentWords: (words) => recentWords.push(words),
    onError: vi.fn(),
  });

  const samples = readWavSamples(
    path.join(
      projectRoot,
      "evals/cases/skips-two-phrases/windows-voice-zira.wav",
    ),
  );
  const samplesPerBatch = SPEECH_SAMPLE_RATE / 10;
  for (let from = 0; from < samples.length; from += samplesPerBatch) {
    session.acceptAudio(samples.slice(from, from + samplesPerBatch));
  }
  return recentWords;
}

// TODO: Consider moving this to eval. Whisper is already tested in
// eval. This is an awkward location. Either standardise for whisper
// or move to eval.

// Why this file?:
// sherpaSession.test.ts uses a fake sherpa, so it still passes
// if a model file name or setting is wrong, or if a sherpa update 
// changes how it behaves. Therefore, we run our code with the real
// sherpa model to check for such cases. This is not intended to 
// measure accuracy. Look to evals for that..

// Skipped until the model is downloaded with "npm run setup:sherpa".
describe.skipIf(!existsSync(modelDir))("Sherpa with the real model", () => {
  let recentWords: string[];

  beforeAll(async () => {
    recentWords = await recognizeRecording();
  }, 60_000);

  it("hears the words the reader says", () => {
    expect(recentWords).toContain("good morning everyone");
  });

  it("starts a new utterance after the reader pauses", () => {
    expect(recentWords).toContain("planted tomatoes");
  });
});
