import { app, utilityProcess, type UtilityProcess } from "electron";
import process from "node:process";
import path from "path";
import type {
  RecentWordsReceiver,
  SpeechRecognizer,
  SpeechSession,
} from "../speechRecognizer.js";
import type { MessageFromSherpa, MessageToSherpa } from "./sherpaProcess.js";

function sherpaModelDir(): string {
  const resources = app.isPackaged
    ? process.resourcesPath
    : path.join(app.getAppPath(), "resources");
  return path.join(resources, "sherpa", "model");
}

function launchSherpaProcess(): UtilityProcess {
  return utilityProcess.fork(
    path.join(import.meta.dirname, "sherpaProcess.js"),
    [sherpaModelDir()],
    {
      serviceName: "ByHeart Sherpa",
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
}

type DescribeExit = (exitCode: number) => string;

function keepExitDetails(sherpaProcess: UtilityProcess): DescribeExit {
  const maxStderrChars = 2000;
  let stderrTail = "";
  sherpaProcess.stderr?.on("data", (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-maxStderrChars);
  });
  return (exitCode) => `Exit code ${exitCode}. ${stderrTail}`.trim();
}

function waitUntilModelLoaded(
  sherpaProcess: UtilityProcess,
  describeExit: DescribeExit,
): Promise<void> {
  const loadTimeoutMs = 30_000;
  let loadTimeout: NodeJS.Timeout | undefined;

  return new Promise<void>((resolve, reject) => {
    loadTimeout = setTimeout(
      () => reject(new Error("Sherpa did not load its model in time.")),
      loadTimeoutMs,
    );
    sherpaProcess.on("message", (message: MessageFromSherpa) => {
      if (message.type === "modelLoaded") {
        resolve();
      }
      if (message.type === "modelLoadFailed") {
        reject(new Error(message.message));
      }
    });
    sherpaProcess.once("exit", (exitCode) =>
      reject(
        new Error(
          `Sherpa stopped before its model loaded. ${describeExit(exitCode)}`,
        ),
      ),
    );
  }).finally(() => clearTimeout(loadTimeout));
}

function openSessionInSherpaProcess(
  sherpaProcess: UtilityProcess,
  describeExit: DescribeExit,
  sessionId: number,
  { onRecentWords, onError }: RecentWordsReceiver,
): SpeechSession {
  const send = (message: MessageToSherpa) => sherpaProcess.postMessage(message);
  let closed = false;

  // Words from the last session can still arrive after a new one opens.
  function handleMessage(message: MessageFromSherpa): void {
    if (message.type === "recentWords" && message.sessionId === sessionId) {
      onRecentWords(message.recentWords);
    }
    if (message.type === "sessionFailed" && message.sessionId === sessionId) {
      onError(new Error(message.message));
    }
  }

  function reportUnexpectedExit(exitCode: number): void {
    onError(
      new Error(
        `Sherpa stopped unexpectedly. Try again. ${describeExit(exitCode)}`,
      ),
    );
  }

  sherpaProcess.on("message", handleMessage);
  sherpaProcess.once("exit", reportUnexpectedExit);
  send({ type: "openSession", sessionId });

  return {
    acceptAudio(samples) {
      if (!closed) {
        send({ type: "acceptAudio", samples });
      }
    },
    acceptHint() {},
    closeAndSendNoMoreWords() {
      if (closed) return;
      closed = true;
      sherpaProcess.off("message", handleMessage);
      sherpaProcess.off("exit", reportUnexpectedExit);
      send({ type: "closeSession" });
    },
  };
}

export function createSherpaRecognizer(): SpeechRecognizer {
  let sherpaProcess: UtilityProcess | undefined;
  let describeExit: DescribeExit | undefined;
  let modelLoad: Promise<void> | undefined;
  let lastSessionId = 0;

  function forgetSherpaProcess(): void {
    sherpaProcess = undefined;
    describeExit = undefined;
    modelLoad = undefined;
  }

  function killSherpaProcess(): void {
    sherpaProcess?.kill();
    forgetSherpaProcess();
  }

  function loadModel(): Promise<void> {
    if (modelLoad) return modelLoad;

    const launched = launchSherpaProcess();
    sherpaProcess = launched;
    describeExit = keepExitDetails(launched);
    launched.once("exit", () => {
      if (sherpaProcess === launched) {
        forgetSherpaProcess();
      }
    });
    modelLoad = waitUntilModelLoaded(launched, describeExit).catch(
      (error) => {
        if (sherpaProcess === launched) {
          killSherpaProcess();
        }
        throw error;
      },
    );
    return modelLoad;
  }

  return {
    loadModel,
    openSession(recentWordsReceiver) {
      if (!sherpaProcess || !describeExit) {
        throw new Error("The sherpa model is not loaded yet.");
      }
      lastSessionId++;
      return openSessionInSherpaProcess(
        sherpaProcess,
        describeExit,
        lastSessionId,
        recentWordsReceiver,
      );
    },
    unloadModel: killSherpaProcess,
  };
}
