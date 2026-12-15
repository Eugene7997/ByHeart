import { app, ipcMain, type IpcMainInvokeEvent } from "electron";
import path from "path";
import { pathToFileURL } from "url";
import type { IpcChannel } from "../../shared/ipcChannel.js";
import { DEV_SERVER_URL, isDev, PACKAGED_UI_ENTRY } from "./uiWindow.js";

function originOf(url: string): string | undefined {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

export function isOurOwnUiUrl(url: string): boolean {
  if (isDev()) {
    const origin = originOf(url);
    return origin !== undefined && origin === originOf(DEV_SERVER_URL);
  }
  const packagedUiUrl = pathToFileURL(
    path.join(app.getAppPath(), PACKAGED_UI_ENTRY),
  ).href;
  return url === packagedUiUrl;
}

export function handleFromOurOwnUiOnly<T>(
  channel: IpcChannel,
  handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => T | Promise<T>,
): void {
  ipcMain.handle(channel, (event, ...args: unknown[]) => {
    const senderUrl = event.senderFrame?.url ?? "";
    if (!isOurOwnUiUrl(senderUrl)) {
      throw new Error(`Rejected IPC from untrusted frame: ${senderUrl}`);
    }
    return handler(event, ...args);
  });
}
