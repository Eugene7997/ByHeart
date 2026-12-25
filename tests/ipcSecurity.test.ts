import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleFromOurOwnUiOnly,
  isOurOwnUiUrl,
} from "../src/electron/platform/ipcSecurity";

const electron = vi.hoisted(() => ({
  appPath: "",
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
}));

vi.mock("electron", () => ({
  app: { getAppPath: () => electron.appPath },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      electron.handlers.set(channel, handler),
  },
}));

electron.appPath = path.resolve("installed-byheart");
const packagedUiUrl = pathToFileURL(
  path.join(electron.appPath, "dist-react", "index.html"),
).href;

afterEach(() => vi.unstubAllEnvs());

describe("IPC security in development", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "development"));

  it.each(["http://localhost:5173/", "http://localhost:5173/index.html"])(
    "trusts a page from our dev server: %s",
    (url) => {
      expect(isOurOwnUiUrl(url)).toBe(true);
    },
  );

  it.each([
    { reason: "another port", url: "http://localhost:5174/" },
    { reason: "https instead of http", url: "https://localhost:5173/" },
    {
      reason: "an IP address instead of localhost",
      url: "http://127.0.0.1:5173/",
    },
    { reason: "another website", url: "https://example.com/" },
    {
      reason: "a website whose address starts like ours",
      url: "http://localhost:5173@evil.example/",
    },
    { reason: "the packaged UI file", url: packagedUiUrl },
    { reason: "no address", url: "" },
    { reason: "an address that is not a URL", url: "localhost:5173" },
  ])("rejects $reason", ({ url }) => {
    expect(isOurOwnUiUrl(url)).toBe(false);
  });
});

describe("IPC security in the packaged app", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "production"));

  it("trusts our UI file", () => {
    expect(isOurOwnUiUrl(packagedUiUrl)).toBe(true);
  });

  it.each([
    {
      reason: "another file next to our UI",
      url: pathToFileURL(
        path.join(electron.appPath, "dist-react", "other.html"),
      ).href,
    },
    {
      reason: "our UI file with a query added",
      url: `${packagedUiUrl}?view=overlay`,
    },
    { reason: "our dev server", url: "http://localhost:5173/" },
  ])("rejects $reason", ({ url }) => {
    expect(isOurOwnUiUrl(url)).toBe(false);
  });
});

describe("IPC handlers", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "development"));

  function registerHandlerAndCallFrom(senderUrl: string | undefined) {
    const handler = vi.fn(() => "handled");
    handleFromOurOwnUiOnly("scripts.open", handler);
    const registered = electron.handlers.get("scripts.open")!;
    const event = {
      senderFrame: senderUrl === undefined ? null : { url: senderUrl },
    };
    const call = () => registered(event, "first argument");
    return { handler, call };
  }

  it("runs the handler with its arguments when our UI calls it", () => {
    const { handler, call } = registerHandlerAndCallFrom(
      "http://localhost:5173/",
    );

    expect(call()).toBe("handled");
    expect(handler).toHaveBeenCalledWith(expect.anything(), "first argument");
  });

  it("refuses a call from another page and never runs the handler", () => {
    const { handler, call } = registerHandlerAndCallFrom(
      "https://example.com/",
    );

    expect(call).toThrow("Rejected IPC from untrusted frame");
    expect(handler).not.toHaveBeenCalled();
  });

  it("refuses a call whose sender frame is gone", () => {
    const { handler, call } = registerHandlerAndCallFrom(undefined);

    expect(call).toThrow("Rejected IPC from untrusted frame");
    expect(handler).not.toHaveBeenCalled();
  });
});
