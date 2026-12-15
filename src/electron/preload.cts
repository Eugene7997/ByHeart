// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { HiddenModeApi } from "../shared/hiddenModeApi";
import type { IpcChannel } from "../shared/ipcChannel";
import type { ScriptApi } from "../shared/scriptApi";
import type { UiView, UiViewArgument } from "../shared/uiView";
import type { WhisperApi } from "../shared/whisperApi";

function invoke(channel: IpcChannel, ...args: unknown[]) {
  return ipcRenderer.invoke(channel, ...args);
}

const scripts: ScriptApi = {
  open: () => invoke("scripts.open"),
  ingestDroppedFile: (file) =>
    invoke("scripts.ingestDroppedFile", webUtils.getPathForFile(file)),
  acceptedFileTypes: () => invoke("scripts.acceptedFileTypes"),
};

const whisper: WhisperApi = {
  transcribe: (wav, prompt) =>
    invoke("whisper.transcribe", wav, prompt),
};

function subscribe<T>(channel: IpcChannel, listener: (value: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, value: T) =>
    listener(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
}

const hiddenMode: HiddenModeApi = {
  enter: (paragraphs, progress) =>
    invoke("hiddenMode.enter", paragraphs, progress),
  exit: () => invoke("hiddenMode.exit"),
  reportProgressToOverlay: (progress) =>
    void invoke("hiddenMode.reportProgressToOverlay", progress),
  onJumpFromOverlay: (listener) =>
    subscribe("hiddenMode.onJumpFromOverlay", listener),
  currentSession: () => invoke("hiddenMode.currentSession"),
  shortcuts: () => invoke("hiddenMode.shortcuts"),
  jumpVoiceTrackingTo: (wordIndex) =>
    void invoke("hiddenMode.jumpVoiceTrackingTo", wordIndex),
  onLineDirectionShortcut: (listener) =>
    subscribe("hiddenMode.onLineDirectionShortcut", listener),
  onProgressFromMainWindow: (listener) =>
    subscribe("hiddenMode.onProgressFromMainWindow", listener),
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
