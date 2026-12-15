import { app, BrowserWindow, globalShortcut } from "electron";
import { registerHiddenModeIpc } from "./hiddenMode.js";
import { handleFromOurOwnUiOnly } from "./ipcSecurity.js";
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

handleFromOurOwnUiOnly("whisper.transcribe", (_event, wav, prompt) => {
  if (!(wav instanceof ArrayBuffer)) {
    throw new Error("That audio could not be transcribed.");
  }
  return transcribe(wav, typeof prompt === "string" ? prompt : undefined);
});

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
