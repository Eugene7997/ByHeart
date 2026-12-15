// Every IPC channel is named after the window method it serves. Shared by the main process and the preload
import type { HiddenModeApi } from "./hiddenModeApi.js";
import type { ScriptApi } from "./scriptApi.js";
import type { WhisperApi } from "./whisperApi.js";

export type IpcChannel =
  | `hiddenMode.${keyof HiddenModeApi}`
  | `scripts.${keyof ScriptApi}`
  | `whisper.${keyof WhisperApi}`;
