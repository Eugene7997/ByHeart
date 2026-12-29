// Tests the built installer and zip on a clean Windows PC, which is a VM inside a Docker container.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vmFilesDir = path.join(root, "dist", "installer-test");
const sharedDir = path.join(vmFilesDir, "shared");
const firstBootDir = path.join(vmFilesDir, "first-boot");
const resultsDir = path.join(sharedDir, "results");

const VM_IMAGE = "dockurr/windows:6.06";
const VM_NAME = "byheart-installer-test";
const VM_SCREEN_URL = "http://localhost:8006";

function runDocker(args, { showOutput = false } = {}) {
  const { status, stdout, stderr, error } = spawnSync("docker", args, {
    encoding: "utf8",
    stdio: showOutput ? "inherit" : "pipe",
  });
  if (error) throw new Error(`Could not run Docker: ${error.message}`);
  if (status !== 0)
    throw new Error(`docker ${args[0]} failed.\n${stderr ?? ""}`);
  return stdout?.trim();
}

function requireDockerWithKvm() {
  runDocker(["version"]);
  runDocker(["pull", VM_IMAGE], { showOutput: true });
  try {
    runDocker([
      "run",
      "--rm",
      "--device=/dev/kvm",
      "--entrypoint=true",
      VM_IMAGE,
    ]);
  } catch (e) {
    throw new Error(
      `Docker can't use KVM, which the Windows VM needs. Use the WSL 2 backend and turn on virtualization in the BIOS.\n${e.message}`,
    );
  }
}

function findBuild() {
  const { version } = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const build = {
    installer: path.join(root, "dist", `ByHeart Setup ${version}.exe`),
    zip: path.join(root, "dist", `ByHeart-${version}-win.zip`),
  };
  for (const file of Object.values(build)) {
    if (!existsSync(file))
      throw new Error(`${file} not found. Run "npm run dist:win" first.`);
  }
  return build;
}

function fillSharedFolder({ installer, zip }) {
  rmSync(sharedDir, { recursive: true, force: true });
  mkdirSync(resultsDir, { recursive: true });

  const testsDir = path.join(root, "tests", "installer");
  const evalCaseDir = path.join(root, "evals", "cases", "skips-two-phrases");
  const filesByNameInVm = {
    "setup.exe": installer,
    "app.zip": zip,
    "node.exe": process.execPath,
    "voice.wav": path.join(evalCaseDir, "windows-voice-zira.wav"),
    "readScriptAloud.mjs": path.join(testsDir, "readScriptAloud.mjs"),
    "testZipAndInstaller.ps1": path.join(testsDir, "testZipAndInstaller.ps1"),
  };
  for (const [name, source] of Object.entries(filesByNameInVm))
    copyFileSync(source, path.join(sharedDir, name));

  const evalScript = readFileSync(path.join(evalCaseDir, "script.txt"), "utf8");
  const scriptWithoutSkipMarks = evalScript.replace(/[[\]]/g, "");
  writeFileSync(path.join(sharedDir, "script.txt"), scriptWithoutSkipMarks);
}

const SHARE_IN_VM = "\\\\host.lan\\Data";

function writeBatchFile(file, lines) {
  writeFileSync(file, ["@echo off", ...lines].join("\r\n") + "\r\n");
}

function writeTestCommand() {
  // Windows may run this twice at the first login. mkdir fails the second time.
  // The folder is on the VM's disk, because mkdir on the share always reports an error.
  const claimedByFirstRun = `%TEMP%\\byheart-test-${Date.now()}`;
  writeBatchFile(path.join(sharedDir, "runTest.cmd"), [
    `mkdir ${claimedByFirstRun} 2>nul || exit /b`,
    `powershell -NoProfile -ExecutionPolicy Bypass -File ${SHARE_IN_VM}\\testZipAndInstaller.ps1 > ${SHARE_IN_VM}\\results\\output.log 2>&1`,
    `>${SHARE_IN_VM}\\results\\exit-code.txt echo %errorlevel%`,
  ]);
}

function writeFirstBootFiles() {
  mkdirSync(firstBootDir, { recursive: true });
  writeBatchFile(path.join(firstBootDir, "testAtLogin.cmd"), [
    ":wait",
    `if not exist ${SHARE_IN_VM}\\runTest.cmd (timeout /t 2 /nobreak >nul & goto wait)`,
    `call ${SHARE_IN_VM}\\runTest.cmd`,
  ]);
  writeBatchFile(path.join(firstBootDir, "install.bat"), [
    `copy /y C:\\OEM\\testAtLogin.cmd "%ProgramData%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\"`,
    `start "" cmd /c C:\\OEM\\testAtLogin.cmd`,
  ]);
}

function vmExists() {
  const names = runDocker(["ps", "--all", "--format={{.Names}}"]).split(/\r?\n/);
  return names.includes(VM_NAME);
}

function isVmRunning() {
  return (
    runDocker(["inspect", "--format={{.State.Running}}", VM_NAME]) === "true"
  );
}

function shutDownVm() {
  runDocker(["stop", "--time=120", VM_NAME]);
}

function createVm() {
  writeFirstBootFiles();
  runDocker([
    "run",
    "--detach",
    `--name=${VM_NAME}`,
    "--device=/dev/kvm",
    "--device=/dev/net/tun",
    "--cap-add=NET_ADMIN",
    "--publish=127.0.0.1:8006:8006",
    "--env=VERSION=11l",
    "--env=RAM_SIZE=6G",
    "--env=CPU_CORES=6",
    `--volume=${VM_NAME}:/storage`,
    `--volume=${firstBootDir}:/oem`,
    `--volume=${sharedDir}:/shared`,
    VM_IMAGE,
  ]);
}

async function printOutputUntilTestEnds(timeoutMinutes) {
  const outputFile = path.join(resultsDir, "output.log");
  const exitCodeFile = path.join(resultsDir, "exit-code.txt");
  const readIfExists = (file) =>
    existsSync(file) ? readFileSync(file, "utf8") : "";

  let printedLength = 0;
  const printNewOutput = () => {
    const output = readIfExists(outputFile);
    process.stdout.write(output.slice(printedLength));
    printedLength = output.length;
  };

  const deadline = Date.now() + timeoutMinutes * 60_000;
  while (Date.now() < deadline) {
    const exitCode = readIfExists(exitCodeFile).trim();
    printNewOutput();
    if (exitCode !== "") return Number(exitCode);
    if (!isVmRunning())
      throw new Error(
        `The VM shut down before the test ended. See "docker logs ${VM_NAME}".`,
      );
    await sleep(2000);
  }
  throw new Error(`The test did not end within ${timeoutMinutes} minutes.`);
}

function deleteVm() {
  if (vmExists()) runDocker(["rm", "--force", VM_NAME]);
  runDocker(["volume", "rm", "--force", VM_NAME]);
  rmSync(vmFilesDir, { recursive: true, force: true });
  console.log("Deleted the VM and its disk.");
}

async function testInstaller() {
  const build = findBuild();
  requireDockerWithKvm();

  const reuseVm = vmExists();
  if (reuseVm && isVmRunning()) shutDownVm();
  fillSharedFolder(build);
  writeTestCommand();

  if (reuseVm) runDocker(["start", VM_NAME]);
  else createVm();
  console.log(
    reuseVm
      ? "Windows is starting."
      : "Windows is downloading and installing. This takes about 20 minutes, only the first time.",
  );
  console.log(`Watch it at ${VM_SCREEN_URL}, but don't click inside.`);

  try {
    return await printOutputUntilTestEnds(reuseVm ? 20 : 90);
  } finally {
    shutDownVm();
    console.log(`Screenshots are in ${resultsDir}`);
  }
}

try {
  if (process.argv.includes("--delete-vm")) deleteVm();
  else process.exitCode = await testInstaller();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
