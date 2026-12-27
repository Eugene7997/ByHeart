// Must be CommonJS
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { HiddenModeApi } from "../shared/hiddenModeApi";
import type { IpcChannel } from "../shared/ipcChannel";
import type { ScriptApi } from "../shared/scriptApi";
import type { SpeechApi } from "../shared/speechApi";
import type { UiView, UiViewArgument } from "../shared/uiView";

function invoke(channel: IpcChannel, ...args: unknown[]) {
  return ipcRenderer.invoke(channel, ...args);
}

const scripts: ScriptApi = {
  open: () => invoke("scripts.open"),
  ingestDroppedFile: (file) =>
    invoke("scripts.ingestDroppedFile", webUtils.getPathForFile(file)),
  acceptedFileTypes: () => invoke("scripts.acceptedFileTypes"),
};

function subscribe<T>(channel: IpcChannel, listener: (value: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, value: T) =>
    listener(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
}

const speech: SpeechApi = {
  loadModel: (name) => invoke("speech.loadModel", name),
  openSession: () => invoke("speech.openSession"),
  acceptAudio: (samples) => void invoke("speech.acceptAudio", samples),
  acceptHint: (wordsAlreadyRead) =>
    void invoke("speech.acceptHint", wordsAlreadyRead),
  closeSession: () => invoke("speech.closeSession"),
  onRecentWords: (listener) => subscribe("speech.onRecentWords", listener),
  onError: (listener) => subscribe("speech.onError", listener),
};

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
  setOverlayToBeClickThrough: (clickThrough) =>
    void invoke("hiddenMode.setOverlayToBeClickThrough", clickThrough),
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
contextBridge.exposeInMainWorld("speech", speech);
contextBridge.exposeInMainWorld("hiddenMode", hiddenMode);
