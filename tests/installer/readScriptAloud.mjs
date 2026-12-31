// Runs in the VM: node readScriptAloud.mjs <ByHeart.exe> <label> <screenshots folder>
import { execFileSync, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [exe, label, screenshotsDir] = process.argv.slice(2);
const testDir = import.meta.dirname;
const DEBUGGING_PORT = 9333;
const RECORDING_MS = 18_000;

let failures = 0;
function check(name, passed, detail = "") {
  if (!passed) failures++;
  console.log(`${passed ? "PASS" : "FAIL"} ${name} ${detail}`.trimEnd());
}

function runPowerShell(command) {
  return execFileSync("powershell", ["-NoProfile", "-Command", command], {
    encoding: "utf8",
  }).trim();
}

async function waitUntil(getValue, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await getValue();
    if (value) return value;
    await sleep(250);
  }
  return null;
}

async function listWindows() {
  try {
    const res = await fetch(`http://127.0.0.1:${DEBUGGING_PORT}/json`);
    return (await res.json()).filter((target) => target.type === "page");
  } catch {
    return [];
  }
}

async function connectDebugger(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let lastId = 0;
  const pendingReplies = new Map();
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data);
    pendingReplies.get(reply.id)?.(reply);
    pendingReplies.delete(reply.id);
  };

  async function send(method, params = {}) {
    const id = ++lastId;
    const reply = await new Promise((resolve) => {
      pendingReplies.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    if (reply.error) throw new Error(`${method}: ${reply.error.message}`);
    return reply.result;
  }

  async function evaluate(expression) {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description);
    return result.value;
  }

  async function saveScreenshot(name) {
    const { data } = await send("Page.captureScreenshot");
    writeFileSync(
      path.join(screenshotsDir, `${label}-${name}.png`),
      Buffer.from(data, "base64"),
    );
  }

  return { send, evaluate, saveScreenshot };
}

function launchByHeart() {
  const voice = path.join(testDir, "voice.wav");
  return spawn(
    exe,
    [
      `--remote-debugging-port=${DEBUGGING_PORT}`,
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${voice}%noloop`,
    ],
    { stdio: "ignore" },
  );
}

function clickButton(page, text) {
  return page.evaluate(`(() => {
    const button = [...document.querySelectorAll("button")]
      .find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}));
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
}

async function dropScript(page) {
  await waitUntil(
    () => page.evaluate(`document.body?.innerText.includes(".txt")`),
    10_000,
  );
  for (const type of ["dragEnter", "dragOver", "drop"]) {
    await page.send("Input.dispatchDragEvent", {
      type,
      x: 300,
      y: 250,
      data: {
        items: [],
        files: [path.join(testDir, "script.txt")],
        dragOperationsMask: 1,
      },
    });
    await sleep(300);
  }
  return waitUntil(
    () => page.evaluate(`!!document.querySelector(".script")`),
    10_000,
  );
}

async function chooseModel(page, model) {
  const picker = `document.querySelector('select[aria-label="Speech model"]')`;
  await waitUntil(() => page.evaluate(`!!${picker}`), 10_000);
  await page.evaluate(`(() => {
    const picker = ${picker};
    if (picker.value === "${model}") return;
    picker.value = "${model}";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await sleep(300);
  await waitUntil(() => page.evaluate(`!${picker}.disabled`), 60_000);
  return page.evaluate(
    `!${picker}.disabled && ${picker}.value === "${model}" && !document.querySelector(".model-picker .error")`,
  );
}

async function checkVoiceTracking(page, model) {
  await clickButton(page, "Reset");
  await sleep(300);
  await clickButton(page, "Start reading");
  await waitUntil(
    () => page.evaluate(`document.querySelector(".heard").innerText !== ""`),
    20_000,
  );
  await sleep(RECORDING_MS);

  const progress = await page.evaluate(`({
    read: document.querySelectorAll(".word.done").length,
    skipped: document.querySelectorAll(".word.skipped").length,
    total: document.querySelectorAll(".word").length,
    error: document.querySelector(".status.error")?.innerText,
  })`);
  const lowestShareRead = 0.6; // Whisper's results vary between runs.
  check(
    `${model} follows the voice`,
    !progress.error && progress.read >= progress.total * lowestShareRead,
    JSON.stringify(progress),
  );
  await page.saveScreenshot(model);
  await clickButton(page, "Stop");
  await sleep(1000);
}

function pressCtrlAlt(virtualKey) {
  runPowerShell(`
    Add-Type -Name Keyboard -Namespace Win -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);'
    $ctrl, $alt, $none, $keyUp = 0x11, 0x12, [UIntPtr]::Zero, 2
    $ctrl, $alt, ${virtualKey} | % { [Win.Keyboard]::keybd_event($_, 0, 0, $none) }
    Start-Sleep -Milliseconds 80
    ${virtualKey}, $alt, $ctrl | % { [Win.Keyboard]::keybd_event($_, 0, $keyUp, $none) }`);
}

async function checkHiddenMode(page, mainWindow) {
  await clickButton(page, "Reset");
  await sleep(300);
  await clickButton(page, "Hidden mode");
  const overlay = await waitUntil(
    async () => (await listWindows()).find((w) => w.id !== mainWindow.id),
    10_000,
  );
  check("hidden mode opens the overlay", overlay);
  if (!overlay) return;

  await sleep(RECORDING_MS);
  await (await connectDebugger(overlay)).saveScreenshot("overlay");

  const getNextWord = () =>
    page.evaluate(`document.querySelector("progress").value`);
  const [up, down, h] = [0x26, 0x28, 0x48];

  const atEnd = await getNextWord();
  pressCtrlAlt(up);
  await sleep(700);
  const afterUp = await getNextWord();
  check("Ctrl+Alt+Up moves back", afterUp < atEnd, `${atEnd} to ${afterUp}`);

  pressCtrlAlt(down);
  await sleep(700);
  const afterDown = await getNextWord();
  check(
    "Ctrl+Alt+Down moves forward",
    afterDown > afterUp,
    `${afterUp} to ${afterDown}`,
  );

  pressCtrlAlt(h);
  const isOverlayClosed = await waitUntil(
    async () => !(await listWindows()).some((w) => w.id === overlay.id),
    5000,
  );
  check("Ctrl+Alt+H leaves hidden mode", isOverlayClosed);
}

async function checkQuit(byHeart) {
  runPowerShell(
    "(Get-Process ByHeart | ? MainWindowHandle -ne 0).CloseMainWindow()",
  );
  const quit = await waitUntil(() => byHeart.exitCode !== null, 10_000);
  check("quits when the main window closes", quit);
  await sleep(1500);
  const processesLeft = runPowerShell(
    "@(Get-Process ByHeart, whisper-server -ErrorAction SilentlyContinue).Count",
  );
  check("leaves no process running", processesLeft === "0");
}

async function testByHeart(byHeart) {
  const mainWindow = await waitUntil(
    async () => (await listWindows())[0],
    60_000,
  );
  check("main window opens", mainWindow);
  if (!mainWindow) return;

  const page = await connectDebugger(mainWindow);
  check("script loads when dropped", await dropScript(page));
  for (const model of ["whisper", "sherpa"]) {
    const loaded = await chooseModel(page, model);
    check(`${model} loads`, loaded);
    if (loaded) await checkVoiceTracking(page, model);
  }
  await checkHiddenMode(page, mainWindow);
  await checkQuit(byHeart);
}

const byHeart = launchByHeart();
try {
  await testByHeart(byHeart);
} catch (e) {
  check("test ran to the end", false, e.message);
} finally {
  if (byHeart.exitCode === null)
    spawn("taskkill", ["/F", "/T", "/PID", String(byHeart.pid)]);
}
await sleep(500);
process.exit(failures > 0 ? 1 : 0);
