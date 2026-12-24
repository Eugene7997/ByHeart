import { Mic, MicOff, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { detectMics, type DetectedMics } from "./detectMic";
import MicPicker from "./MicPicker";
import "./MicStatus.css";

type MicDetection =
  | { status: "detecting" }
  | { status: "found"; detectedMics: DetectedMics }
  | { status: "notFound" }
  | { status: "failed" };

async function detectMic(): Promise<MicDetection> {
  try {
    const detectedMics = await detectMics();
    return detectedMics === null
      ? { status: "notFound" }
      : { status: "found", detectedMics };
  } catch (e) {
    console.error(e);
    return { status: "failed" };
  }
}

function MicMessage({
  icon: Icon,
  text,
  isError = false,
}: {
  icon: LucideIcon;
  text: string;
  isError?: boolean;
}) {
  return (
    <p className={`mic-status${isError ? " error" : ""}`} role="status">
      <Icon size={16} aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}

function MicStatus({ micInUse }: { micInUse: boolean }) {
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

  switch (detection.status) {
    case "detecting":
      return <MicMessage icon={Mic} text="Looking for a microphone…" />;
    case "found":
      return (
        <div className="mic-status">
          <Mic size={16} aria-hidden="true" />
          <MicPicker {...detection.detectedMics} disabled={micInUse} />
        </div>
      );
    case "notFound":
      return (
        <MicMessage
          icon={MicOff}
          text="No microphone found. Plug one in to start reading."
          isError
        />
      );
    case "failed":
      return (
        <MicMessage icon={Mic} text="Could not check for microphones." isError />
      );
  }
}

export default MicStatus;
