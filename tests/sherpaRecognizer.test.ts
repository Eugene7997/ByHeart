import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSherpaRecognizer } from "../src/electron/voice/sherpa/sherpaRecognizer";

class FakeSherpaProcess extends EventEmitter {
  postMessage = vi.fn();
  kill = vi.fn(() => this.emit("exit", 0));
}

const launched = vi.hoisted(() => ({ processes: [] as unknown[] }));

vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => "fake-app" },
  utilityProcess: {
    fork: () => {
      const sherpaProcess = new FakeSherpaProcess();
      launched.processes.push(sherpaProcess);
      return sherpaProcess;
    },
  },
}));

beforeEach(() => {
  launched.processes = [];
});

const newestProcess = () => launched.processes.at(-1) as FakeSherpaProcess;

async function loadSherpaRecognizer() {
  const recognizer = createSherpaRecognizer();
  const loading = recognizer.loadModel();
  newestProcess().emit("message", { type: "modelLoaded" });
  await loading;
  return recognizer;
}

const createReceiver = () => ({
  onRecentWords: vi.fn(),
  onError: vi.fn(),
});

describe("Sherpa process", () => {
  it("launches only once when the model is loaded twice", async () => {
    const recognizer = await loadSherpaRecognizer();

    await recognizer.loadModel();

    expect(launched.processes).toHaveLength(1);
  });

  it("reports why the model did not load, then can try again", async () => {
    const recognizer = createSherpaRecognizer();
    const failedLoad = recognizer.loadModel();
    newestProcess().emit("message", {
      type: "modelLoadFailed",
      message: "No sherpa model found",
    });
    await expect(failedLoad).rejects.toThrow("No sherpa model found");

    const secondLoad = recognizer.loadModel();
    newestProcess().emit("message", { type: "modelLoaded" });

    await expect(secondLoad).resolves.toBeUndefined();
    expect(launched.processes).toHaveLength(2);
  });

  it("stops loading when the model is unloaded", async () => {
    const recognizer = createSherpaRecognizer();
    const loading = recognizer.loadModel();

    recognizer.unloadModel();

    await expect(loading).rejects.toThrow("Sherpa stopped");
    expect(newestProcess().kill).toHaveBeenCalled();
  });

  it("does not open a session after the model unloads", async () => {
    const recognizer = await loadSherpaRecognizer();
    recognizer.unloadModel();

    expect(() => recognizer.openSession(createReceiver())).toThrow(
      "The sherpa model is not loaded yet.",
    );
  });

  it("ignores late words from the last session", async () => {
    const recognizer = await loadSherpaRecognizer();
    recognizer.openSession(createReceiver()).closeAndSendNoMoreWords();
    const receiver = createReceiver();
    recognizer.openSession(receiver);

    const sendWords = (sessionId: number, recentWords: string) =>
      newestProcess().emit("message", {
        type: "recentWords",
        sessionId,
        recentWords,
      });
    sendWords(1, "old words");
    sendWords(2, "new words");

    expect(receiver.onRecentWords.mock.calls).toEqual([["new words"]]);
  });

  it("reports a crash while listening, then can load again", async () => {
    const recognizer = await loadSherpaRecognizer();
    const receiver = createReceiver();
    recognizer.openSession(receiver);

    newestProcess().emit("exit", 1);
    void recognizer.loadModel();

    expect(receiver.onError).toHaveBeenCalledTimes(1);
    expect(launched.processes).toHaveLength(2);
  });
});
