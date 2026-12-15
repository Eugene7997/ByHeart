import { app, BrowserWindow, globalShortcut } from "electron";
import { registerHiddenModeIpc } from "./hiddenMode/hiddenMode.js";
import {
  loadUi,
  preventDroppedFilesFromReplacingUi,
  preloadFor,
} from "./platform/uiWindow.js";
import { registerScriptIpc } from "./scripts/scriptIpc.js";
import { preloadWhisperModel, stopWhisperServer } from "./voice/whisper.js";
import { registerWhisperIpc } from "./voice/whisperIpc.js";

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
registerWhisperIpc();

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
