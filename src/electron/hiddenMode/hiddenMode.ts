import { BrowserWindow, globalShortcut, screen } from "electron";
import type {
  EnterHiddenModeResult,
  HiddenModeSession,
  HiddenModeShortcuts,
  LineDirection,
  ReadingProgress,
  VoiceTrackingStatus,
} from "../../shared/hiddenModeApi.js";
import type { IpcChannel } from "../../shared/ipcChannel.js";
import { handleFromOurOwnUiOnly } from "../platform/ipcSecurity.js";
import {
  loadUi,
  preventDroppedFilesFromReplacingUi,
  preloadFor,
} from "../platform/uiWindow.js";

let overlay: BrowserWindow | null = null;
let session: HiddenModeSession | null = null;

function isParagraphList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((p) => typeof p === "string");
}

function isWordIndex(value: unknown): value is number {
  return (
    typeof value === "number" && // needed for typescript
    Number.isInteger(value) &&
    value >= 0
  );
}

function isVoiceTrackingStatus(value: unknown): value is VoiceTrackingStatus {
  const statuses: unknown[] = [
    "idle",
    "openingMic",
    "listening",
    "failed",
  ] satisfies VoiceTrackingStatus[];
  return statuses.includes(value);
}

// TODO: Consider using Zod later on for type guarding
function isProgress(value: unknown): value is ReadingProgress {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<ReadingProgress>;
  return (
    isWordIndex(v.nextWordIndex) && isVoiceTrackingStatus(v.voiceTracking)
  );
}

const OVERLAY_WIDTH_SHARE_OF_SCREEN = 0.7;
const OVERLAY_MAX_WIDTH = 1250;
const OVERLAY_HEIGHT = 52;

function overlayAreaAtTopCenter(mainWindow: BrowserWindow): Electron.Rectangle {
  const { workArea } = screen.getDisplayMatching(mainWindow.getBounds());
  const width = Math.round(
    Math.min(OVERLAY_MAX_WIDTH, workArea.width * OVERLAY_WIDTH_SHARE_OF_SCREEN),
  );
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: workArea.y,
    width,
    height: OVERLAY_HEIGHT,
  };
}

// On macOS, apps capturing with ScreenCaptureKit may still see the window.
function hideFromScreenCapture(window: BrowserWindow) {
  window.setContentProtection(true);
}

function keepAboveEverything(window: BrowserWindow) {
  window.setAlwaysOnTop(true, "screen-saver"); // Highest z-order level
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

const FLOATING_OVERLAY_APPEARANCE: Electron.BrowserWindowConstructorOptions = {
  frame: false,
  transparent: true,
  hasShadow: false,
  resizable: false,
  movable: false,
  maximizable: false,
  minimizable: false,
  fullscreenable: false,
};

const STAY_OUT_OF_THE_SHARED_APPS_WAY: Electron.BrowserWindowConstructorOptions =
  {
    focusable: false,
    skipTaskbar: true,
  };

function setOverlayToBeClickThrough(window: BrowserWindow, clickThrough: boolean) {
  const detectMouseMoves = { forward: true };
  window.setIgnoreMouseEvents(clickThrough, detectMouseMoves);
}

function createOverlay(mainWindow: BrowserWindow): BrowserWindow {
  const window = new BrowserWindow({
    ...overlayAreaAtTopCenter(mainWindow),
    ...FLOATING_OVERLAY_APPEARANCE,
    ...STAY_OUT_OF_THE_SHARED_APPS_WAY,
    webPreferences: preloadFor("overlay"),
  });
  hideFromScreenCapture(window);
  keepAboveEverything(window);
  setOverlayToBeClickThrough(window, true);
  preventDroppedFilesFromReplacingUi(window);
  loadUi(window);
  return window;
}

function sendToWindow(
  window: BrowserWindow | null,
  channel: IpcChannel,
  value: unknown,
) {
  window?.webContents.send(channel, value);
}

function sendLineDirectionToOverlay(direction: LineDirection) {
  sendToWindow(overlay, "hiddenMode.onLineDirectionShortcut", direction);
}

const SHORTCUTS: HiddenModeShortcuts = {
  next: "CommandOrControl+Alt+Down",
  previous: "CommandOrControl+Alt+Up",
  exit: "CommandOrControl+Alt+H",
};

function registerShortcutsOrReturnTakenOne(
  onExit: () => void,
): string | undefined {
  const bindings: [string, () => void][] = [
    [SHORTCUTS.next, () => sendLineDirectionToOverlay(1)],
    [SHORTCUTS.previous, () => sendLineDirectionToOverlay(-1)],
    [SHORTCUTS.exit, onExit],
  ];
  const registered: string[] = [];
  for (const [accelerator, action] of bindings) {
    if (!globalShortcut.register(accelerator, action)) {
      unregisterShortcuts(registered);
      return accelerator;
    }
    registered.push(accelerator);
  }
  return undefined;
}

// TODO: Revisit at a later time, registration and unregistration is diff mechanism
function unregisterShortcuts(accelerators: string[]) {
  for (const accelerator of accelerators) {
    globalShortcut.unregister(accelerator);
  }
}

export function registerHiddenModeIpc(
  // main window doesn't exist yet, need
  // callback function when it does.
  getMainWindow: () => BrowserWindow | null,
) {
  function exitHiddenMode() {
    unregisterShortcuts(Object.values(SHORTCUTS));
    const closing = overlay;
    overlay = null;
    session = null;
    if (closing && !closing.isDestroyed()) {
      closing.close();
    }
    const mainWindow = getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  }

  function enterHiddenMode(
    paragraphs: unknown,
    progress: unknown,
  ): EnterHiddenModeResult {
    const mainWindow = getMainWindow();
    if (!mainWindow) {
      return {
        status: "error",
        message: "No main window.",
      };
    }
    if (!isParagraphList(paragraphs) || !isProgress(progress)) {
      return {
        status: "error",
        message: "That script could not be shown.",
      };
    }
    if (overlay) {
      return { status: "ok" };
    }

    const shortcutTaken = registerShortcutsOrReturnTakenOne(exitHiddenMode);
    if (shortcutTaken) {
      return {
        status: "error",
        message: `The shortcut ${shortcutTaken} is already used by another app.`,
      };
    }
    session = { paragraphs, progress };
    overlay = createOverlay(mainWindow);
    overlay.on("closed", () => {
      if (overlay) exitHiddenMode();
    });
    mainWindow.hide(); // hide main window once overlay appears
    return { status: "ok" };
  }

  function forwardProgressToOverlay(progress: unknown) {
    if (!session || !isProgress(progress)) return;
    session.progress = progress;
    sendToWindow(overlay, "hiddenMode.onProgressFromMainWindow", progress);
  }

  function forwardJumpToMainWindow(wordIndex: unknown) {
    if (!session || !isWordIndex(wordIndex)) return;
    sendToWindow(getMainWindow(), "hiddenMode.onJumpFromOverlay", wordIndex);
  }

  handleFromOurOwnUiOnly("hiddenMode.enter", (_event, paragraphs, progress) =>
    enterHiddenMode(paragraphs, progress),
  );
  handleFromOurOwnUiOnly("hiddenMode.exit", () => exitHiddenMode());
  handleFromOurOwnUiOnly("hiddenMode.currentSession", () => session);
  handleFromOurOwnUiOnly(
    "hiddenMode.reportProgressToOverlay",
    (_event, progress) => forwardProgressToOverlay(progress),
  );
  handleFromOurOwnUiOnly(
    "hiddenMode.jumpVoiceTrackingTo",
    (_event, wordIndex) => forwardJumpToMainWindow(wordIndex),
  );
  handleFromOurOwnUiOnly(
    "hiddenMode.setOverlayToBeClickThrough",
    (_event, clickThrough) => {
      if (!overlay || typeof clickThrough !== "boolean") return;
      setOverlayToBeClickThrough(overlay, clickThrough);
    },
  );
  handleFromOurOwnUiOnly("hiddenMode.shortcuts", () => SHORTCUTS);
}
