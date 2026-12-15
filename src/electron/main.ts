import { app, BrowserWindow, globalShortcut, ipcMain } from "electron";
import type { IpcChannel } from "../shared/ipcChannel.js";
import { registerHiddenModeIpc } from "./hiddenMode.js";
import { registerScriptIpc } from "./scriptIpc.js";
import {
  loadUi,
  preventDroppedFilesFromReplacingUi,
  preloadFor,
} from "./utils.js";
import {
  preloadWhisperModel,
  stopWhisperServer,
  transcribe,
} from "./whisper.js";

let mainWindow: BrowserWindow | null = null;

const KEEP_VOICE_TRACKING_RUNNING_WHILE_HIDDEN = {
  backgroundThrottling: false,
};

function createMainWindow() {
  return new BrowserWindow({
    webPreferences: {
      ...preloadFor("main"),
      ...KEEP_VOICE_TRACKING_RUNNING_WHILE_HIDDEN,
    },
  });
}

function quitEvenIfOverlayIsOpen() {
  mainWindow = null;
  app.quit();
}

registerScriptIpc();
registerHiddenModeIpc(() => mainWindow);

ipcMain.handle(
  "whisper.transcribe" satisfies IpcChannel,
  (_event, wav: ArrayBuffer, prompt: unknown) =>
    transcribe(wav, typeof prompt === "string" ? prompt : undefined),
);

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  stopWhisperServer();
});

app.on("ready", () => {
  preloadWhisperModel();
  mainWindow = createMainWindow();
  mainWindow.on("closed", quitEvenIfOverlayIsOpen);
  preventDroppedFilesFromReplacingUi(mainWindow);
  loadUi(mainWindow);
});
