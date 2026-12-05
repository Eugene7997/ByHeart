import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import { registerScriptIpc } from "./scriptIpc.js";
import { DEV_SERVER_URL, isDev, PACKAGED_UI_ENTRY } from "./utils.js";
import { transcribe } from "./whisper.js";

function createMainWindow() {
  return new BrowserWindow({
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.cjs"),
    },
  });
}

function preventDroppedFilesFromReplacingUi(window: BrowserWindow) {
  window.webContents.on("will-navigate", (event) => event.preventDefault());
}

function loadUi(window: BrowserWindow) {
  if (isDev()) {
    window.loadURL(DEV_SERVER_URL);
  } else {
    window.loadFile(path.join(app.getAppPath(), PACKAGED_UI_ENTRY));
  }
}

registerScriptIpc();

ipcMain.handle("whisper:transcribe", (_event, wav: ArrayBuffer) =>
  transcribe(new Uint8Array(wav)),
);

app.on("ready", () => {
  const mainWindow = createMainWindow();
  preventDroppedFilesFromReplacingUi(mainWindow);
  loadUi(mainWindow);
});