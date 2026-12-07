// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { ScriptApi } from "../shared/scriptApi";
import type { WhisperApi } from "../shared/whisperApi";

const scripts: ScriptApi = {
  open: () => ipcRenderer.invoke("script:open"),
  ingestDroppedFile: (file) =>
    ipcRenderer.invoke("script:ingest-path", webUtils.getPathForFile(file)),
  acceptedFileTypes: () => ipcRenderer.invoke("script:accepted-file-types"),
};

const whisper: WhisperApi = {
  transcribe: (wav, prompt) =>
    ipcRenderer.invoke("whisper:transcribe", wav, prompt),
};

contextBridge.exposeInMainWorld("scripts", scripts);
contextBridge.exposeInMainWorld("whisper", whisper);
