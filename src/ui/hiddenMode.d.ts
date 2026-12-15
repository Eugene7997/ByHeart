import type { HiddenModeApi } from "../shared/hiddenModeApi";

declare global {
  interface Window {
    hiddenMode: HiddenModeApi;
  }
}
