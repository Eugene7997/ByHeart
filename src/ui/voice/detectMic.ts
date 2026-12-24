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

export async function detectDefaultMicName(): Promise<string | null> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mic = findSystemDefaultMic(devices.filter(isMic));
  if (!mic) {
    return null;
  }
  return removeUsbId(mic.label) || "Unnamed microphone";
}
