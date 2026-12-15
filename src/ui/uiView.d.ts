import type { UiView } from "../shared/uiView";

declare global {
  interface Window {
    uiView: UiView;
  }
}
