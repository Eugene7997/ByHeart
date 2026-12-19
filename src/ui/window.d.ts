import type { HiddenModeApi } from "../shared/hiddenModeApi";
import type { ScriptApi } from "../shared/scriptApi";
import type { SpeechApi } from "../shared/speechApi";
import type { UiView } from "../shared/uiView";

declare global {
  interface Window {
    hiddenMode: HiddenModeApi;
    scripts: ScriptApi;
    speech: SpeechApi;
    uiView: UiView;
  }
}
