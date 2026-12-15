// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { ScriptApi } from "../shared/scriptApi";
import type { UiView, UiViewArgument } from "../shared/uiView";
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

const UI_VIEW_ARGUMENT_PREFIX = "--ui-view=";

function uiViewFromArguments(): UiView {
  const viewArgument = process.argv.find(
    (argument): argument is UiViewArgument =>
      argument.startsWith(UI_VIEW_ARGUMENT_PREFIX),
  );
  const defaultView: UiView = "main";
  return (
    (viewArgument?.slice(UI_VIEW_ARGUMENT_PREFIX.length) as UiView) ??
    defaultView
  );
}

contextBridge.exposeInMainWorld("uiView", uiViewFromArguments());
contextBridge.exposeInMainWorld("scripts", scripts);
contextBridge.exposeInMainWorld("whisper", whisper);
