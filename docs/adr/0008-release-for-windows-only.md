---
status: accepted
date: 2026-12-29
decision-makers: Eugene
commits: 93a60e5
confidence: medium (Windows tested by hand in two apps, macOS and Linux based on Electron's docs)
---

# Release for Windows only for now

## Context and Problem Statement

Hidden mode promises that screen share can't see the overlay. ByHeart does this with Electron's `setContentProtection`, in [hiddenMode.ts](../../src/electron/hiddenMode/hiddenMode.ts). How well it works depends on the system:

| System | Is the overlay hidden from screen share? |
|---|---|
| Windows | Yes |
| macOS | Not always. Newer apps that capture with ScreenCaptureKit can still see it |
| Linux | No. The call is only supported on Windows and macOS |

If hiding fails, the people on the call see the reader's script, and the reader may not notice. Which systems should the first release support?

## Decision Drivers

- The screen share promise must hold for every reader
- One product to explain
- Little to build, test and support for a first release

## Considered Options

- **Windows only.** Chosen.
- **Also Linux, with a warning in the app.** Voice tracking and the overlay could still be useful. But readers would have to share a single window instead of the whole screen, and one mistake shows the script.
- **Also macOS, with a warning.** Hiding works with some capture apps. But readers can't easily tell which ones, so they can't rely on it.
- **Also Linux and macOS, without hidden mode.** Nothing to leak, but it removes a main reason to use ByHeart, and we would have two versions of the app to explain.

## Decision Outcome

We release for Windows only, because it is the only system where we can keep the screen share promise. Linux and macOS are on hold.

The macOS and Linux code, build settings and workflows are removed from the repo. Half-finished support costs upkeep and suggests we are working on it. If we resume, git history has them (last present in commit `73cc783`).

### Consequences

Good:

- The screen share promise is the same for every reader.
- There is only one system to build, test and support.

Bad:

- Linux and macOS readers have no download.
- The finished macOS build work is removed. Resuming means restoring it from git history.

### Confirmation

On Windows, Eugene shared the screen with a second person in Microsoft Teams, Discord and Telegram call where the overlay did not show. This was a manual test. Other meeting apps are not tested. We did not test the app for failure with macOS and Linux, but relied on Electron's API docs instead.

## Revisit When

- Electron or the operating system offers a reliable way to hide a window from capture on macOS or Linux.
- Readers ask for ByHeart on macOS or Linux and accept that the overlay can be seen.

## More Information

- Related: [ADR 6](0006-use-nsis-for-windows-installer.md) (NSIS installer and zip)

**If we resume Linux**, hiding the overlay is not the only problem. Found on 2026-12-29. We did not build or run the AppImage.

- **Whisper may not start.** The whisper.cpp `b5907` Linux build needs `libgomp.so.1`. It was missing on one of two Ubuntu 22.04 WSL installs, and `whisper-server` failed there. We would ship the file next to `whisper-server`.
- **The overlay may not stay on top.** Electron does not support always-on-top on Wayland. Running through X11 (XWayland) may fix it. Not tested.
- **The AppImage may not open.** electron-builder's default AppImage runtime needs FUSE 2, which some systems don't have. Its newer runtime (`toolsets.appimage`) avoids this, but is marked beta.
- **Older systems won't work.** The whisper.cpp build needs glibc 2.34 or newer.

**Sources**, read on 2026-12-29:

- Electron 45.6.0 API docs, in `node_modules/electron/electron.d.ts`: `setContentProtection` and `setAlwaysOnTop`
- electron-builder 26.18.1 options, in `node_modules/app-builder-lib/out/configuration.d.ts`: `toolsets.appimage`
- [whisper.cpp release b5907](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907): `whisper-bin-ubuntu-x64.tar.gz`, tested in WSL
