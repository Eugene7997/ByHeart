import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  vi.stubEnv("BYHEART_RECOGNIZER", undefined);
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function importRecognizerSelection() {
  return import("../src/electron/voice/selectRecognizer");
}

function makeNextWhisperLoadHang() {
  let rejectLoad!: (error: Error) => void;
  fakeRecognizers.whisper.loadModel.mockImplementationOnce(
    () => new Promise<void>((_resolve, reject) => (rejectLoad = reject)),
  );
  return { failLoad: (error: Error) => rejectLoad(error) };
}

async function waitForWhisperLoads(count: number) {
  await vi.waitFor(() =>
    expect(fakeRecognizers.whisper.loadModel).toHaveBeenCalledTimes(count),
  );
}

describe("Recognizer selection", () => {
  it("uses whisper when no recognizer is set", async () => {
    const { loadSelectedRecognizer } = await importRecognizerSelection();

    const recognizer = await loadSelectedRecognizer();

    expect(recognizer).toBe(fakeRecognizers.whisper);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(true);
    expect(fakeRecognizers.sherpa.modelLoaded).toBe(false);
  });

  it("uses the recognizer set in BYHEART_RECOGNIZER", async () => {
    vi.stubEnv("BYHEART_RECOGNIZER", "sherpa");
    const { loadSelectedRecognizer } = await importRecognizerSelection();

    const recognizer = await loadSelectedRecognizer();

    expect(recognizer).toBe(fakeRecognizers.sherpa);
    expect(fakeRecognizers.sherpa.modelLoaded).toBe(true);
    expect(fakeRecognizers.whisper.modelLoaded).toBe(false);
  });

  it.each(["wisper", "toString"])(
    "rejects the unknown name %s and lists the valid names",
    async (unknownName) => {
      vi.stubEnv("BYHEART_RECOGNIZER", unknownName);
      const { loadSelectedRecognizer } = await importRecognizerSelection();

      const loading = loadSelectedRecognizer();

      await expect(loading).rejects.toThrow(
        `Unknown recognizer "${unknownName}". Use one of: whisper, sherpa.`,
      );
    },
  );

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
