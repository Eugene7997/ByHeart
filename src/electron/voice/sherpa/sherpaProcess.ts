// Runs in its own process, because loading the model blocks for about a second.
// In the main process that would freeze every window.
import process from "node:process";
import type { SpeechSession } from "../speechRecognizer.js";
import { loadSherpaModel, openSherpaSession } from "./sherpaModel.js";

export type MessageToSherpa =
  | { type: "openSession"; sessionId: number }
  | { type: "acceptAudio"; samples: Float32Array }
  | { type: "closeSession" };

export type MessageFromSherpa =
  | { type: "modelLoaded" }
  | { type: "modelLoadFailed"; message: string }
  | { type: "recentWords"; sessionId: number; recentWords: string }
  | { type: "sessionFailed"; sessionId: number; message: string };

function send(message: MessageFromSherpa): void {
  process.parentPort.postMessage(message);
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function answerMessagesFromMainProcess(modelDir: string): void {
  const sherpaModel = loadSherpaModel(modelDir);
  let session: SpeechSession | undefined;
  let currentSessionId = 0;

  function openSession(sessionId: number): void {
    session?.closeAndSendNoMoreWords();
    currentSessionId = sessionId;
    session = openSherpaSession(sherpaModel, {
      onRecentWords: (recentWords) =>
        send({ type: "recentWords", sessionId, recentWords }),
      onError: (error) =>
        send({ type: "sessionFailed", sessionId, message: errorMessage(error) }),
    });
  }

  function closeSession(): void {
    session?.closeAndSendNoMoreWords();
    session = undefined;
  }

  function handleMessage(message: MessageToSherpa): void {
    switch (message.type) {
      case "openSession":
        return openSession(message.sessionId);
      case "acceptAudio":
        return session?.acceptAudio(message.samples);
      case "closeSession":
        return closeSession();
    }
  }

  process.parentPort.on("message", ({ data }) => {
    const message = data as MessageToSherpa;
    try {
      handleMessage(message);
    } catch (error) {
      closeSession();
      send({
        type: "sessionFailed",
        sessionId: currentSessionId,
        message: errorMessage(error),
      });
    }
  });
}

const [modelDir] = process.argv.slice(2);
try {
  answerMessagesFromMainProcess(modelDir);
  send({ type: "modelLoaded" });
} catch (error) {
  send({ type: "modelLoadFailed", message: errorMessage(error) });
}
