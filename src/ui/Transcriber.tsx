import { useRef, useState } from "react";
import { toWhisperWav } from "./whisperWav";

type Status = "idle" | "recording" | "transcribing";

function Transcriber() {
  const [status, setStatus] = useState<Status>("idle");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);

  async function start() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setStatus("transcribing");
        try {
          const wav = await toWhisperWav(
            new Blob(chunks, { type: recorder.mimeType }),
          );
          setText(await window.whisper.transcribe(wav));
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        } finally {
          setStatus("idle");
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setStatus("recording");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function stop() {
    recorderRef.current?.stop();
    recorderRef.current = null;
  }

  return (
    <section>
      <button
        onClick={status === "recording" ? stop : start}
        disabled={status === "transcribing"}
      >
        {status === "recording"
          ? "Stop"
          : status === "transcribing"
            ? "Transcribing..."
            : "Record"}
      </button>
      {text && <p>{text}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export default Transcriber;
