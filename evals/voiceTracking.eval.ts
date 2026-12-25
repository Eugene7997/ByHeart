import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createWhisperRecognizer } from "../src/electron/voice/whisper/whisperRecognizer";
import { followReader, type EvalRun } from "./helpers/followReader";
import { loadEvalCase } from "./helpers/loadEvalCase";
import { saveEvalResult } from "./helpers/saveEvalResult";

// The recognizer asks Electron where the model folder is.
vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => process.cwd() },
}));

describe("Voice tracking with whisper", () => {
  const recognizer = createWhisperRecognizer();
  beforeAll(() => recognizer.loadModel());
  afterAll(() => recognizer.unloadModel());

  it("follows a reader who skips two phrases", async () => {
    const evalCase = "skips-two-phrases";
    const reader = "windows-voice-zira";
    const loadedCase = loadEvalCase(evalCase, reader);
    const runsToShowVariation = 3;

    const runs: EvalRun[] = [];
    while (runs.length < runsToShowVariation) {
      const run = await followReader(recognizer, loadedCase);
      runs.push(run);
      console.log(
        `Run ${runs.length}: ${run.scorePercent}%, wrong: ${run.wrongWords.join(", ") || "none"}`,
      );
    }
    const filePath = saveEvalResult({
      recognizer: "whisper",
      evalCase,
      reader,
      runs,
    });
    console.log(`Saved to ${filePath}`);

    const noWrongWords = runs.map(() => []);
    expect(runs.map((run) => run.wrongWords)).toEqual(noWrongWords);
  });
});
