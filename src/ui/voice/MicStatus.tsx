import { Mic, MicOff } from "lucide-react";
import { useEffect, useState } from "react";
import { detectDefaultMicName } from "./detectMic";
import "./MicStatus.css";

type MicDetection =
  | { status: "detecting" }
  | { status: "found"; micName: string }
  | { status: "notFound" }
  | { status: "failed" };

async function detectMic(): Promise<MicDetection> {
  try {
    const micName = await detectDefaultMicName();
    return micName === null
      ? { status: "notFound" }
      : { status: "found", micName };
  } catch (e) {
    console.error(e);
    return { status: "failed" };
  }
}

function describeDetection(detection: MicDetection): string {
  switch (detection.status) {
    case "detecting":
      return "Looking for a microphone…";
    case "found":
      return `Default mic: ${detection.micName}`;
    case "notFound":
      return "No microphone found. Plug one in to start reading.";
    case "failed":
      return "Could not check for microphones.";
  }
}

function MicStatus() {
  const [detection, setDetection] = useState<MicDetection>({
    status: "detecting",
  });

  useEffect(() => {
    // One plug / unplug can fire several devicechange events,
    // so checks can overlap. We need make sure to use only
    // the latest.
    let newestCheckId = 0;

    async function refreshDetection() {
      newestCheckId++;
      const checkId = newestCheckId;
      const detection = await detectMic();
      const newerCheckStarted = checkId !== newestCheckId;
      if (newerCheckStarted) {
        return;
      }
      setDetection(detection);
    }

    void refreshDetection(); // void: not awaited on purpose

    function invalidateRunningChecks() {
      newestCheckId++;
    }

    navigator.mediaDevices.addEventListener("devicechange", refreshDetection);
    return () => {
      invalidateRunningChecks();
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        refreshDetection,
      );
    };
  }, []);

  const Icon = detection.status === "notFound" ? MicOff : Mic;

  return (
    <p className={`mic-status ${detection.status}`} role="status">
      <Icon size={16} aria-hidden="true" />
      <span>{describeDetection(detection)}</span>
    </p>
  );
}

export default MicStatus;
