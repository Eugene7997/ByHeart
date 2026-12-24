export type DetectedMics = {
  defaultMicName: string;
  mics: { id: string; name: string }[];
};

const isMic = (device: MediaDeviceInfo) => device.kind === "audioinput";

/**
 * Chromium lists the system default as an extra "default" entry, labelled
 * "Default - <real label>". The prefix is translated, so match on the ending.
 */
function findSystemDefaultMic(
  mics: MediaDeviceInfo[],
): MediaDeviceInfo | undefined {
  const defaultEntry = mics.find((mic) => mic.deviceId === "default");

  if (!defaultEntry) {
    return mics[0];
  }

  const realMic = mics.find(
    (mic) =>
      mic !== defaultEntry &&
      mic.label !== "" &&
      defaultEntry.label.endsWith(mic.label),
  );
  return realMic ?? defaultEntry;
}

function removeUsbId(label: string): string {
  return label.replace(/ \([\da-f]{4}:[\da-f]{4}\)$/i, "");
}

function readMicName(mic: MediaDeviceInfo): string {
  return removeUsbId(mic.label) || "Unnamed microphone";
}

export async function detectMics(): Promise<DetectedMics | null> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter(isMic);
  const defaultMic = findSystemDefaultMic(mics);
  if (!defaultMic) {
    return null;
  }
  // Chromium lists the default and communications mics a second time under
  // these ids. Leave them out, or the picker shows the same mic more than once.
  const chromiumAliasIds = ["default", "communications"];
  return {
    defaultMicName: readMicName(defaultMic),
    mics: mics
      .filter((mic) => !chromiumAliasIds.includes(mic.deviceId))
      .map((mic) => ({ id: mic.deviceId, name: readMicName(mic) })),
  };
}
