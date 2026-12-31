---
status: accepted
date: 2026-12-27
decision-makers: Eugene
commits: f883195 (ships the DLLs), c4dbb9b (checks them before a build)
confidence: high (whisper runs on a clean Windows PC without the runtime installed)
---

# Ship the Visual C++ runtime DLLs next to whisper-server

## Context and Problem Statement

We download `whisper-server.exe` ready-made from whisper.cpp. It and its DLLs need four Visual C++ runtime files: `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` and `vcomp140.dll` (OpenMP, used for multithreading). A clean Windows PC may not have them, and then whisper, the default model, can't start. Developer PCs usually have them, so the problem is easy to miss. Sherpa does not need these files.

## Decision Drivers

- Whisper works on a clean PC, with no extra step for the reader
- No administrator rights, for both the installer and the zip
- The zip has no install step
- Little to maintain

## Considered Options

- **Ship the DLLs next to `whisper-server.exe`.** Chosen.
- **Run `vc_redist.x64.exe` in the installer.** Microsoft's preferred way. But it installs into `System32`, so it needs administrator rights, and it can't help the zip.
- **Ask readers to install the runtime.** No work for us, but whisper fails until they do, and readers may not understand the error and steps to resolve it.
- **Build `whisper-server` with the runtime linked in.** No loose DLLs and no version matching. But we would maintain a Windows build of whisper.cpp, including its OpenMP and per-CPU DLLs. Microsoft also advises against it, because it makes updates more expensive.

## Decision Outcome

We copy the four DLLs into `whisper/bin`, because it needs no administrator rights, works with the zip, and does not make us build whisper.cpp. Microsoft calls this local (app-local) deployment. Windows finds them there before the system copies.

- [setup-whisper.mjs](../../scripts/setup-whisper.mjs) copies them from the newest `VC\Redist\MSVC` folder in the installed Visual Studio versions. It ignores preview versions, and replaces older copies each time it runs.
- [check-windows-bundle.mjs](../../scripts/check-windows-bundle.mjs) stops `dist:win` when one is missing. It only warns when one is older than the toolset that built `whisper-server.exe`.
- [visualCppRuntimeDlls.mjs](../../scripts/visualCppRuntimeDlls.mjs) holds the list, because both scripts use it.

Microsoft supports this but does not recommend it, because the app's developer becomes responsible for updates. We accept that cost.

### Consequences

Good:

- Whisper does not depend on what is installed on the reader's PC.
- The same files work for the installer and the zip.

Bad:

- Windows Update does not patch our copies. A runtime security fix reaches readers only when we ship a new version.
- Building the Windows app needs Visual Studio with the C++ build tools.

### Confirmation

- On 2026-12-30, whisper loaded and followed a recorded voice on a clean Windows 11 VM, from both the installer and the zip. The test first checked that Windows did not have the runtime.
- On 2026-12-27, `whisper-server.exe` loaded our copies on the development PC, not the system ones. whisper.cpp `b5907` was built with toolset 14.52, and we ship runtime 14.52.37029.
- **Not tested on GitHub Actions.** The `windows-latest` image lists runtime 14.52, but we have not checked its `Redist` folder.

## Pros and Cons of the Options

| Option | No administrator rights | Works with the zip | Who updates the runtime |
|---|---|---|---|
| **Ship the DLLs** | Yes | Yes | Us |
| Run `vc_redist.x64.exe` in the installer | No | No | Windows Update |
| Ask readers to install the runtime | No | Yes | Windows Update |
| Build `whisper-server` with the runtime linked in | Yes | Yes | Us, by rebuilding whisper.cpp |

## Revisit When

- whisper.cpp ships a Windows build that does not need the runtime.
- We build `whisper-server` for Windows ourselves for another reason.
- We drop the zip and accept an installer that needs administrator rights.

## More Information

- Related: [ADR 6](0006-use-nsis-for-windows-installer.md) (NSIS installer and zip)

**For each release:**

1. Update Visual Studio. GitHub Actions uses the one on its Windows image, so this step does not apply there.
2. Run `npm run setup:whisper`. It copies the newest DLLs.
3. Run `npm run dist:win`, and look for a runtime version warning at the start.

**When `WHISPER_BUILD` changes:**

- Look for the runtime version warning from `dist:win`. Microsoft only supports a runtime that is the same version as the toolset, or newer. A small gap often works (14.51 ran whisper built with 14.52 in our test), so this is a warning and not an error.
- Check that whisper.cpp still needs the same four DLLs.

**License:** ship only release files from `VC\Redist`. Never ship files from `debug_nonredist`, or from a preview version of Visual Studio.

**Sources**, 2026-12-27:

- [Choosing a deployment method](https://learn.microsoft.com/en-us/cpp/windows/choosing-a-deployment-method)
- [Determining which DLLs to redistribute](https://learn.microsoft.com/en-us/cpp/windows/determining-which-dlls-to-redistribute)
- [Latest supported redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist)
- [Files you may redistribute, Visual Studio 2026](https://learn.microsoft.com/en-us/visualstudio/releases/2026/redistribution)
- [GitHub Actions Windows image](https://github.com/actions/runner-images/blob/main/images/windows/Windows2025-VS2026-Readme.md)
