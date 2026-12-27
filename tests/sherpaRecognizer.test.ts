import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSherpaRecognizer } from "../src/electron/voice/sherpa/sherpaRecognizer";

class FakeSherpaProcess extends EventEmitter {
  stderr = new EventEmitter();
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

afterEach(() => {
  vi.useRealTimers();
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

  it("gives up when the model takes too long to load, then can try again", async () => {
    vi.useFakeTimers();
    const recognizer = createSherpaRecognizer();
    const stuckLoad = recognizer.loadModel();
    const stuckProcess = newestProcess();
    const expectTimeout = expect(stuckLoad).rejects.toThrow(
      "Sherpa did not load its model in time.",
    );

    await vi.advanceTimersByTimeAsync(30_000);

    await expectTimeout;
    expect(stuckProcess.kill).toHaveBeenCalled();
    void recognizer.loadModel().catch(() => {});
    expect(launched.processes).toHaveLength(2);
    recognizer.unloadModel();
  });

  it("does not time out after the model loads", async () => {
    vi.useFakeTimers();
    await loadSherpaRecognizer();

    await vi.advanceTimersByTimeAsync(30_000);

    expect(newestProcess().kill).not.toHaveBeenCalled();
  });

  it("says why it crashed while loading", async () => {
    const loading = createSherpaRecognizer().loadModel();

    newestProcess().stderr.emit("data", Buffer.from("bad model file"));
    newestProcess().emit("exit", 3);

    await expect(loading).rejects.toThrow("Exit code 3. bad model file");
  });

  it("says why it crashed while listening", async () => {
    const recognizer = await loadSherpaRecognizer();
    const receiver = createReceiver();
    recognizer.openSession(receiver);

    newestProcess().stderr.emit("data", Buffer.from("out of memory"));
    newestProcess().emit("exit", 3);

    expect(receiver.onError.mock.calls[0][0].message).toContain(
      "Exit code 3. out of memory",
    );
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
