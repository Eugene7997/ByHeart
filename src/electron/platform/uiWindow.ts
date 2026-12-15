import { app, type BrowserWindow } from "electron";
import path from "path";
import type { UiView, UiViewArgument } from "../../shared/uiView.js";

export const DEV_SERVER_URL = "http://localhost:5173";

export const PACKAGED_UI_ENTRY = "dist-react/index.html";

export function isDev(): boolean {
  return process.env.NODE_ENV === "development";
}

export function preloadFor(view: UiView) {
  const viewArgument: UiViewArgument = `--ui-view=${view}`;
  return {
    preload: path.join(import.meta.dirname, "..", "preload.cjs"),
    additionalArguments: [viewArgument],
  };
}

export function loadUi(window: BrowserWindow) {
  if (isDev()) {
    window.loadURL(DEV_SERVER_URL);
  } else {
    window.loadFile(path.join(app.getAppPath(), PACKAGED_UI_ENTRY));
  }
}

export function preventDroppedFilesFromReplacingUi(window: BrowserWindow) {
  window.webContents.on("will-navigate", (event) => event.preventDefault());
}
