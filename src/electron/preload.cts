// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { ScriptApi } from "../shared/scriptApi";

const scripts: ScriptApi = {
  open: () => ipcRenderer.invoke("script:open"),
  ingestDroppedFile: (file) =>
    ipcRenderer.invoke("script:ingest-path", webUtils.getPathForFile(file)),
  acceptedFileTypes: () => ipcRenderer.invoke("script:accepted-file-types"),
};

contextBridge.exposeInMainWorld("scripts", scripts);
