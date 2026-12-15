// Which UI a window shows, passed to the preload as a command line argument. Shared by the main process, the preload and the UI
export type UiView = "main" | "overlay";

export type UiViewArgument = `--ui-view=${UiView}`;
