// Must be CommonJS 
import { contextBridge, ipcRenderer } from "electron";
import type { WhisperApi } from "../shared/whisperApi";

const whisper: WhisperApi = {
  transcribe: (wav) => ipcRenderer.invoke("whisper:transcribe", wav),
};

contextBridge.exposeInMainWorld("whisper", whisper);
