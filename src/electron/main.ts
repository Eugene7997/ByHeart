import { app, BrowserWindow, globalShortcut } from "electron";
import { registerHiddenModeIpc } from "./hiddenMode/hiddenMode.js";
import {
  loadUi,
  preventDroppedFilesFromReplacingUi,
  preloadFor,
} from "./platform/uiWindow.js";
import { registerScriptIpc } from "./scripts/scriptIpc.js";
import {
  loadSelectedRecognizer,
  unloadSelectedRecognizer,
} from "./voice/selectRecognizer.js";
import { registerSpeechSessionIpc } from "./voice/speechSessionIpc.js";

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
registerSpeechSessionIpc();

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  unloadSelectedRecognizer();
});

app.on("ready", () => {
  loadSelectedRecognizer().catch((err) => console.error(err));
  mainWindow = createMainWindow();
  mainWindow.on("closed", quitEvenIfOverlayIsOpen);
  preventDroppedFilesFromReplacingUi(mainWindow);
  loadUi(mainWindow);
});
