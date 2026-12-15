const isMac = navigator.userAgent.includes("Mac");

export function formatAcceleratorForDisplay(accelerator: string): string {
  return accelerator
    .replace("CommandOrControl", isMac ? "Cmd" : "Ctrl")
    .replace("Alt", isMac ? "Option" : "Alt");
}
