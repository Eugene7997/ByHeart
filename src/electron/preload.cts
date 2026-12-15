// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { HiddenModeApi } from "../shared/hiddenModeApi";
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

function subscribe<T>(channel: string, listener: (value: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, value: T) =>
    listener(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
}

const hiddenMode: HiddenModeApi = {
  enter: (paragraphs, progress) =>
    ipcRenderer.invoke("hidden-mode:enter", paragraphs, progress),
  exit: () => ipcRenderer.invoke("hidden-mode:exit"),
  reportProgressToOverlay: (progress) =>
    void ipcRenderer.invoke("hidden-mode:report-progress", progress),
  onJumpFromOverlay: (listener) =>
    subscribe("hidden-mode:jump-from-overlay", listener),
  currentSession: () => ipcRenderer.invoke("hidden-mode:session"),
  shortcuts: () => ipcRenderer.invoke("hidden-mode:shortcuts"),
  jumpVoiceTrackingTo: (wordIndex) =>
    void ipcRenderer.invoke("hidden-mode:jump-voice-tracking", wordIndex),
  onLineDirectionShortcut: (listener) =>
    subscribe("hidden-mode:line-direction", listener),
  onProgressFromMainWindow: (listener) =>
    subscribe("hidden-mode:progress-from-main-window", listener),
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
contextBridge.exposeInMainWorld("hiddenMode", hiddenMode);
