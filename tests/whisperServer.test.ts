import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeSystem = vi.hoisted(() => ({
  spawn: vi.fn(),
  runningServers: new Set<unknown>(),
}));

vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => "fake-app" },
}));

vi.mock("fs", () => ({ existsSync: () => true, readdirSync: () => [] }));

vi.mock("child_process", () => ({ spawn: fakeSystem.spawn }));

function spawnFakeServer() {
  const server = Object.assign(new EventEmitter(), {
    stderr: new EventEmitter(),
    kill() {
      fakeSystem.runningServers.delete(server);
      server.emit("exit", null, "SIGTERM");
    },
  });
  fakeSystem.runningServers.add(server);
  return server;
}

beforeEach(() => {
  fakeSystem.runningServers.clear();
  fakeSystem.spawn.mockReset();
  fakeSystem.spawn.mockImplementation(spawnFakeServer);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response()),
  );
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function keepNextServerFromResponding() {
  vi.mocked(fetch).mockImplementationOnce(() => new Promise(() => {}));
}

function importWhisperServer() {
  return import("../src/electron/voice/whisper/whisperServer");
}

describe("Whisper server", () => {
  it("leaves no server running when the app quits after the model has loaded", async () => {
    const { loadWhisperModel, stopWhisperServer } = await importWhisperServer();
    await loadWhisperModel();
    const runningBeforeQuit = fakeSystem.runningServers.size;

    stopWhisperServer();

    expect(runningBeforeQuit).toBe(1);
    expect(fakeSystem.runningServers.size).toBe(0);
  });

  it("leaves no server running when the app quits before the server has launched", async () => {
    const { loadWhisperModel, stopWhisperServer } = await importWhisperServer();
    const loading = loadWhisperModel();

    stopWhisperServer();
    await Promise.allSettled([loading]);

    expect(fakeSystem.runningServers.size).toBe(0);
  });

  it("launches one server when asked again after an early stop", async () => {
    const { loadWhisperModel, stopWhisperServer } = await importWhisperServer();
    const olderLoad = loadWhisperModel();
    stopWhisperServer();

    const newerLoad = loadWhisperModel();
    await Promise.allSettled([olderLoad, newerLoad]);

    await expect(newerLoad).resolves.toBeUndefined();
    expect(fakeSystem.spawn).toHaveBeenCalledTimes(1);
    expect(fakeSystem.runningServers.size).toBe(1);
  });

  it("keeps the newer server when an older launch fails late", async () => {
    const { loadWhisperModel, stopWhisperServer } = await importWhisperServer();
    keepNextServerFromResponding();
    const olderLoad = loadWhisperModel();
    await vi.waitFor(() => expect(fakeSystem.spawn).toHaveBeenCalledTimes(1));
    stopWhisperServer();

    const newerLoad = loadWhisperModel();
    await Promise.allSettled([olderLoad, newerLoad]);
    await loadWhisperModel();

    await expect(olderLoad).rejects.toThrow("whisper-server was killed");
    expect(fakeSystem.spawn).toHaveBeenCalledTimes(2);
    expect(fakeSystem.runningServers.size).toBe(1);
  });
});
