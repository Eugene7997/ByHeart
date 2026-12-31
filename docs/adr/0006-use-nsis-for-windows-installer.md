---
status: accepted
date: 2026-12-27
decision-makers: Eugene
commits: 805fccc
confidence: medium (both downloads work on a clean PC, but we don't know how many readers SmartScreen will stop)
---

# Use NSIS for the Windows installer, and a zip for no install

## Context and Problem Statement

ByHeart needs a Windows download that a reader can install without help. Some readers can't or don't want to install apps, for example on a locked-down work laptop. The app is large, because it bundles both speech models: the installer is about 282 MB, and the installed app about 580 MB. Before this, [electron-builder.json](../../electron-builder.json) built an MSI and a portable app, and nobody had compared the options.

## Decision Drivers

- Individual readers can install it without help. We do not expect IT departments to do it for them
- Works without a paid code signing certificate
- Auto-update can be added later

## Considered Options

- **NSIS installer and a zip.** Chosen.
- **MSI.** The best choice for Group Policy or Intune, but ByHeart does not need that today. If we ship MSI first and add auto-update later, readers must switch installers by hand.
- **Portable app.** No install step, but it is one file that unpacks itself on launch. We expect that to be slow at this size (not measured). The zip unpacks only once.
- **MSIX, direct download.** Windows only installs it if it is signed with a certificate the PC trusts.
- **MSIX, Microsoft Store.** The strongest alternative. The Store signs the app for free, which avoids the unsigned download problem. But it needs a Store account, a review for each release, and testing that the overlay, global shortcuts and `whisper-server.exe` work inside the package. Too much for a first release.
- **Squirrel.Windows.** `electron-updater` does not support it, and its docs point to migrating to NSIS.
- **NSIS and MSI together.** Covers individual readers and company IT, but readers have to choose, and we have two installers to test.

## Decision Outcome

We build an NSIS installer and a zip (`"target": ["nsis", "zip"]`), because NSIS is the only option that needs no certificate, suits individual readers, and works with `electron-updater`. The zip covers readers who don't want to install.

- **NSIS installer.** The main download, and electron-builder's default for Windows. One click, installed for the current Windows user only.
- **Zip.** Readers extract it once and run `ByHeart.exe`.

### Consequences

Good:

- The installer needs no administrator rights, and the zip needs no install.
- Auto-update can be added to the installer later without changing its type.

Bad:

- There are two downloads to test and explain. We should recommend the installer.
- The zip can't auto-update, and has no shortcuts or uninstaller. Readers replace the folder by hand.
- SmartScreen can warn readers, since the builds are not signed. The README explains how to continue.
- Company IT rollout is less convenient than with MSI. Silent install still works with `/S`.
- One click means the reader can't pick the install folder. Setting `oneClick` to `false` would allow it.

### Confirmation

On 2026-12-30, both downloads passed our test on a clean Windows 11 VM. The app installed, opened, followed a recorded voice, and uninstalled. The test does not cover the SmartScreen warning.

## Pros and Cons of the Options

| Option | Auto-update with `electron-updater` | Works without buying a certificate | Best for |
|---|---|---|---|
| **NSIS** | Yes | Yes, with a SmartScreen warning | Individual readers |
| **Zip** | No | Yes, with a SmartScreen warning | Running without installing |
| MSI | No | Yes, with a SmartScreen warning | Company IT rollout |
| Portable | No | Yes, with a SmartScreen warning | Running without installing |
| MSIX, direct download | No | No | Company IT rollout |
| MSIX, Microsoft Store | No, the Store updates it | Yes, the Store signs it | Readers who use the Store |
| Squirrel.Windows | No | Yes, with a SmartScreen warning | Apps that already use it |

## Revisit When

- An organization asks to deploy ByHeart. Add MSI next to NSIS.
- SmartScreen warnings stop readers from installing. Compare the Microsoft Store with buying a certificate.

## More Information

**Sources**, read on 2026-12-27:

- [electron-builder: auto-update targets](https://www.electron.build/docs/features/auto-update). These are the docs for the next version (v27). We use v26.
- [Microsoft: MSIX signing](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview)
