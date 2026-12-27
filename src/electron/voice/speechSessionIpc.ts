import type { WebContents } from "electron";
import type { IpcChannel } from "../../shared/ipcChannel.js";
import { handleFromOurOwnUiOnly } from "../platform/ipcSecurity.js";
import { loadSelectedRecognizer, selectModel } from "./selectRecognizer.js";
import type { RecentWordsReceiver, SpeechSession } from "./speechRecognizer.js";

function passRecentWordsTo(mainWindow: WebContents): RecentWordsReceiver {
  const sendIfMainWindowStillOpen = (channel: IpcChannel, text: string) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.send(channel, text);
    }
  };
  return {
    onRecentWords: (recentWords) =>
      sendIfMainWindowStillOpen("speech.onRecentWords", recentWords),
    onError: (error) =>
      sendIfMainWindowStillOpen(
        "speech.onError",
        error instanceof Error ? error.message : String(error),
      ),
  };
}

export function registerSpeechSessionIpc(): void {
  let speechSession: SpeechSession | undefined;
  let recentWordsReceiver: RecentWordsReceiver | undefined;

  function closeSpeechSession(): void {
    speechSession?.closeAndSendNoMoreWords();
    speechSession = undefined;
  }

  handleFromOurOwnUiOnly("speech.loadModel", async (_event, name) => {
    selectModel(name);
    await loadSelectedRecognizer();
  });

  handleFromOurOwnUiOnly(
    "speech.openSession",
    async ({ sender: mainWindow }) => {
      const recognizer = await loadSelectedRecognizer();
      await recognizer.loadModel();
      closeSpeechSession();
      recentWordsReceiver = passRecentWordsTo(mainWindow);
      speechSession = recognizer.openSession(recentWordsReceiver);
    },
  );

  handleFromOurOwnUiOnly("speech.acceptAudio", (_event, samples) => {
    if (!(samples instanceof Float32Array)) {
      throw new Error("That audio could not be transcribed.");
    }
    try {
      speechSession?.acceptAudio(samples);
    } catch (error) {
      closeSpeechSession();
      recentWordsReceiver?.onError(error);
    }
  });

  handleFromOurOwnUiOnly("speech.acceptHint", (_event, wordsAlreadyRead) => {
    if (typeof wordsAlreadyRead === "string") {
      speechSession?.acceptHint(wordsAlreadyRead);
    }
  });

  handleFromOurOwnUiOnly("speech.closeSession", closeSpeechSession);
}
