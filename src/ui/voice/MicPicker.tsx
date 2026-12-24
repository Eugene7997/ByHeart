import { useState } from "react";
import {
  removeChosenMicId,
  readChosenMicId,
  saveChosenMicId,
} from "./chosenMicStorage";
import type { DetectedMics } from "./detectMic";

const SYSTEM_DEFAULT = "";

function MicPicker({
  mics,
  defaultMicName,
  disabled,
}: DetectedMics & { disabled: boolean }) {
  const [chosenMicId, setChosenMicId] = useState(readChosenMicId);
  const isChosenMicPluggedIn = mics.some((mic) => mic.id === chosenMicId);

  function chooseMic(micId: string) {
    if (micId === SYSTEM_DEFAULT) {
      removeChosenMicId();
      setChosenMicId(null);
    } else {
      saveChosenMicId(micId);
      setChosenMicId(micId);
    }
  }

  return (
    <select
      aria-label="Microphone"
      disabled={disabled}
      value={chosenMicId && isChosenMicPluggedIn ? chosenMicId : SYSTEM_DEFAULT}
      onChange={(e) => chooseMic(e.target.value)}
    >
      <option value={SYSTEM_DEFAULT}>Default mic: {defaultMicName}</option>
      {mics.map((mic) => (
        <option key={mic.id} value={mic.id}>
          {mic.name}
        </option>
      ))}
    </select>
  );
}

export default MicPicker;
