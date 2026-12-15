import { app, BrowserWindow, ipcMain } from "electron";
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

function createMainWindow() {
  return new BrowserWindow({
    webPreferences: preloadFor("main"),
  });
}

registerScriptIpc();

ipcMain.handle(
  "whisper:transcribe",
  (_event, wav: ArrayBuffer, prompt: unknown) =>
    transcribe(wav, typeof prompt === "string" ? prompt : undefined),
);

app.on("will-quit", stopWhisperServer);

app.on("ready", () => {
  preloadWhisperModel();
  const mainWindow = createMainWindow();
  preventDroppedFilesFromReplacingUi(mainWindow);
  loadUi(mainWindow);
});
