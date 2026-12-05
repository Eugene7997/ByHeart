import type { ScriptApi } from "../shared/scriptApi";

declare global {
  interface Window {
    scripts: ScriptApi;
  }
}
