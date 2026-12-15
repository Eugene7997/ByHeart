import type { HiddenModeApi } from "../shared/hiddenModeApi";
import type { ScriptApi } from "../shared/scriptApi";
import type { UiView } from "../shared/uiView";
import type { WhisperApi } from "../shared/whisperApi";

declare global {
  interface Window {
    hiddenMode: HiddenModeApi;
    scripts: ScriptApi;
    uiView: UiView;
    whisper: WhisperApi;
  }
}
