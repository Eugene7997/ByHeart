import { handleFromOurOwnUiOnly } from "../platform/ipcSecurity.js";
import { transcribe } from "./whisper.js";

export function registerWhisperIpc(): void {
  handleFromOurOwnUiOnly("whisper.transcribe", (_event, wav, prompt) => {
    if (!(wav instanceof ArrayBuffer)) {
      throw new Error("That audio could not be transcribed.");
    }
    return transcribe(wav, typeof prompt === "string" ? prompt : undefined);
  });
}
