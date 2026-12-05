export const DEV_SERVER_URL = "http://localhost:5173";

export const PACKAGED_UI_ENTRY = "dist-react/index.html";

export function isDev(): boolean {
  return process.env.NODE_ENV === "development";
}
