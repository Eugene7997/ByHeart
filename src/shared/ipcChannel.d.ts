// Every IPC channel is named after the window method it serves. Shared by the main process and the preload
import type { HiddenModeApi } from "./hiddenModeApi.js";
import type { ScriptApi } from "./scriptApi.js";
import type { SpeechApi } from "./speechApi.js";

export type IpcChannel =
  | `hiddenMode.${keyof HiddenModeApi}`
  | `scripts.${keyof ScriptApi}`
  | `speech.${keyof SpeechApi}`;
