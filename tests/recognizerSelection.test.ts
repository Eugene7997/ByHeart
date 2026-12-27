import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeRecognizers = vi.hoisted(() => {
  function createFakeRecognizer() {
    const recognizer = {
      modelLoaded: false,
      loadModel: vi.fn(async () => {
        recognizer.modelLoaded = true;
      }),
      openSession: vi.fn(),
      unloadModel: vi.fn(() => {
        recognizer.modelLoaded = false;
      }),
    };
    return recognizer;
  }
  return {
    createFakeRecognizer,
    whisper: createFakeRecognizer(),
    sherpa: createFakeRecognizer(),
  };
});

vi.mock("../src/electron/voice/whisper/whisperRecognizer", () => ({
  createWhisperRecognizer: () => fakeRecognizers.whisper,
}));

vi.mock("../src/electron/voice/sherpa/sherpaRecognizer", () => ({
  createSherpaRecognizer: () => fakeRecognizers.sherpa,
}));

beforeEach(() => {
  fakeRecognizers.whisper = fakeRecognizers.createFakeRecognizer();
  fakeRecognizers.sherpa = fakeRecognizers.createFakeRecognizer();
  vi.resetModules();
});

function importRecognizerSelection() {
  return import("../src/electron/voice/selectRecognizer");
}

function makeNextWhisperLoadHang() {
  let resolveLoad!: () => void;
  let rejectLoad!: (error: Error) => void;
  fakeRecognizers.whisper.loadModel.mockImplementationOnce(
    () =>
      new Promise<void>((resolve, reject) => {
        resolveLoad = resolve;
        rejectLoad = reject;
      }),
  );
  return {
    finishLoad: () => resolveLoad(),
    failLoad: (error: Error) => rejectLoad(error),
  };
}

async function waitForWhisperLoads(count: number) {
  await vi.waitFor(() =>
    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(count),
  );
}

describe("Recognizer selection", () => {
  it("uses whisper when no model is selected", async () => {
    const { loadSelectedRecognizer } = await importRecognizerSelection();

    const recognizer = await loadSelectedRecognizer();

    expect(recognizer).toBe(fakeRecognizers.whisper);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(true);
    expect(fakeRecognizers.sherpa.modelLoaded).toBe(false);
  });

  it("uses the selected model", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    selectModel("sherpa");

    const recognizer = await loadSelectedRecognizer();

    expect(recognizer).toBe(fakeRecognizers.sherpa);
    expect(fakeRecognizers.sherpa.modelLoaded).toBe(true);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(false);
  });

  it.each(["wisper", "toString", undefined])(
    "rejects the unknown name %s and lists the valid names",
    async (unknownName) => {
      const { selectModel } = await importRecognizerSelection();

      expect(() => selectModel(unknownName)).toThrow(
        `Unknown model "${unknownName}". Use one of: whisper, sherpa.`,
      );
    },
  );

  it("keeps the model loaded when an unknown name is selected", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    await loadSelectedRecognizer();

    expect(() => selectModel("wisper")).toThrow("Unknown model");

    expect(fakeRecognizers.whisper.unloadModel).not.toHaveBeenCalled();
  });

  it("unloads the old model when another is selected", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    await loadSelectedRecognizer();

    selectModel("sherpa");
    const recognizer = await loadSelectedRecognizer();

    expect(recognizer).toBe(fakeRecognizers.sherpa);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(false);
    expect(fakeRecognizers.sherpa.modelLoaded).toBe(true);
  });

  it("keeps the model loaded when it is selected again", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    await loadSelectedRecognizer();

    selectModel("whisper");
    await loadSelectedRecognizer();

    expect(fakeRecognizers.whisper.unloadModel).not.toHaveBeenCalled();
    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(1);
  });

  it("switches models while the old one is still loading", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    const hangingLoad = makeNextWhisperLoadHang();
    const whisperLoad = loadSelectedRecognizer();
    await waitForWhisperLoads(1);

    selectModel("sherpa");
    const recognizer = await loadSelectedRecognizer();
    hangingLoad.failLoad(new Error("whisper-server was killed"));

    expect(recognizer).toBe(fakeRecognizers.sherpa);
    await expect(whisperLoad).rejects.toThrow("whisper-server was killed");
    expect(fakeRecognizers.whisper.unloadModel).toHaveBeenCalledTimes(1);
  });

  it("does not give out the old model when its load finishes after a switch", async () => {
    const { loadSelectedRecognizer, selectModel } =
      await importRecognizerSelection();
    const hangingLoad = makeNextWhisperLoadHang();
    const whisperLoad = loadSelectedRecognizer();
    await waitForWhisperLoads(1);

    selectModel("sherpa");
    hangingLoad.finishLoad();

    await expect(whisperLoad).rejects.toThrow("unloaded while loading");
  });

  it("loads the model only once when asked twice", async () => {
    const { loadSelectedRecognizer } = await importRecognizerSelection();

    await Promise.all([loadSelectedRecognizer(), loadSelectedRecognizer()]);
    await loadSelectedRecognizer();

    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(1);
  });

  it("tries again after a failed load", async () => {
    const { loadSelectedRecognizer } = await importRecognizerSelection();
    fakeRecognizers.whisper.loadModel.mockRejectedValueOnce(
      new Error("No whisper model found"),
    );
    const failedLoad = loadSelectedRecognizer();
    await expect(failedLoad).rejects.toThrow("No whisper model found");

    await loadSelectedRecognizer();

    expect(fakeRecognizers.whisper.modelLoaded).toBe(true);
  });

  it("loads again after an unload", async () => {
    const { loadSelectedRecognizer, unloadSelectedRecognizer } =
      await importRecognizerSelection();
    await loadSelectedRecognizer();
    unloadSelectedRecognizer();
    const loadedAfterUnload = fakeRecognizers.whisper.modelLoaded;

    await loadSelectedRecognizer();

    expect(loadedAfterUnload).toBe(false);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(true);
  });

  it("does not leave the model loaded when the app quits during startup", async () => {
    const { loadSelectedRecognizer, unloadSelectedRecognizer } =
      await importRecognizerSelection();

    const loading = loadSelectedRecognizer();
    unloadSelectedRecognizer();
    await Promise.allSettled([loading]);

    expect(fakeRecognizers.whisper.modelLoaded).toBe(false);
  });

  it("loads the model when asked again after an unload during startup", async () => {
    const { loadSelectedRecognizer, unloadSelectedRecognizer } =
      await importRecognizerSelection();
    const olderLoad = loadSelectedRecognizer();
    unloadSelectedRecognizer();

    const newerLoad = loadSelectedRecognizer();
    await Promise.allSettled([olderLoad, newerLoad]);

    await expect(newerLoad).resolves.toBe(fakeRecognizers.whisper);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(true);
    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(1);
  });

  it("keeps the newer load when an older load fails late", async () => {
    const { loadSelectedRecognizer, unloadSelectedRecognizer } =
      await importRecognizerSelection();
    const hangingLoad = makeNextWhisperLoadHang();
    const olderLoad = loadSelectedRecognizer();
    await waitForWhisperLoads(1);
    unloadSelectedRecognizer();
    const newerLoad = loadSelectedRecognizer();
    await waitForWhisperLoads(2);

    hangingLoad.failLoad(new Error("whisper-server was killed"));
    await Promise.allSettled([olderLoad, newerLoad]);
    await loadSelectedRecognizer();

    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(2);
  });
});
