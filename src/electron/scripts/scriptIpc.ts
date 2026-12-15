import { BrowserWindow, dialog, type IpcMainInvokeEvent } from "electron";
import type { IngestResult } from "../../shared/scriptApi.js";
import {
  acceptedFileTypes,
  dialogFilters,
  ingestFile,
} from "./ingestion/index.js";
import { handleFromOurOwnUiOnly } from "../platform/ipcSecurity.js";

const NOT_A_FILE: IngestResult = {
  status: "error",
  code: "READ_FAILED",
  message: "That item could not be opened as a file.",
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

async function promptUserForScriptFilePath(
  event: IpcMainInvokeEvent,
): Promise<string | undefined> {
  const parentWindow = BrowserWindow.fromWebContents(event.sender);
  const options: Electron.OpenDialogOptions = {
    title: "Open script",
    properties: ["openFile"],
    filters: dialogFilters(),
  };
  const { canceled, filePaths } = parentWindow
    ? await dialog.showOpenDialog(parentWindow, options)
    : await dialog.showOpenDialog(options);
  return canceled ? undefined : filePaths[0];
}

export function registerScriptIpc(): void {
  handleFromOurOwnUiOnly(
    "scripts.acceptedFileTypes", 
    () => acceptedFileTypes(),
  );

  handleFromOurOwnUiOnly(
    "scripts.open",
    async (event): Promise<IngestResult> => {
      const pickedPath = await promptUserForScriptFilePath(event);
      return pickedPath ? ingestFile(pickedPath) : { status: "canceled" };
    },
  );

  handleFromOurOwnUiOnly(
    "scripts.ingestDroppedFile",
    async (_event, droppedPath): Promise<IngestResult> => {
      if (!isNonEmptyString(droppedPath)) {
        return NOT_A_FILE;
      }
      return ingestFile(droppedPath);
    },
  );
}
