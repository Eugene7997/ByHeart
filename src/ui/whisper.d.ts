import type { WhisperApi } from "../shared/whisperApi";

declare global {
  interface Window {
    whisper: WhisperApi;
  }
}
