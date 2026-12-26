import { AudioLines } from "lucide-react";
import { useEffect, useState } from "react";
import type { ModelName } from "../../shared/speechApi";
import { readChosenModel, saveChosenModel } from "./chosenModelStorage";
import "./ModelPicker.css";

type ModelLoadStatus = "loading" | "loaded" | "failed";

const MODEL_LABELS: Record<ModelName, string> = {
  whisper: "Whisper",
  sherpa: "Sherpa",
};

const MODEL_NAMES = Object.keys(MODEL_LABELS) as ModelName[];

function getChosenModelOrDefault(): ModelName {
  const defaultModel: ModelName = "whisper";
  const chosenModel = readChosenModel();
  return MODEL_NAMES.find((name) => name === chosenModel) ?? defaultModel;
}

function ModelPicker({ micInUse }: { micInUse: boolean }) {
  const [model, setModel] = useState(getChosenModelOrDefault);
  const [loadStatus, setLoadStatus] = useState<ModelLoadStatus>("loading");

  // useEffect is used instead of a change handler, because
  // the saved model must also load at startup, when nobody
  // has picked anything.
  useEffect(() => {
    let anotherModelChosen = false;

    async function loadModel() {
      try {
        await window.speech.loadModel(model);
        if (!anotherModelChosen) setLoadStatus("loaded");
      } catch (e) {
        if (anotherModelChosen) return;
        console.error(e);
        setLoadStatus("failed");
      }
    }

    void loadModel(); // void: not awaited on purpose
    return () => {
      anotherModelChosen = true;
    };
  }, [model]);

  function chooseModel(name: ModelName) {
    saveChosenModel(name);
    setLoadStatus("loading");
    // Changing the model reruns the effect above, which loads it.
    setModel(name);
  }

  return (
    <div className="model-picker">
      {loadStatus === "loading" && <span role="status">Loading…</span>}
      {loadStatus === "failed" && (
        <span className="error" role="alert">
          Could not load {MODEL_LABELS[model]}.
        </span>
      )}
      <AudioLines size={16} aria-hidden="true" />
      <select
        aria-label="Speech model"
        disabled={micInUse || loadStatus === "loading"}
        value={model}
        onChange={(e) => chooseModel(e.target.value as ModelName)}
      >
        {MODEL_NAMES.map((name) => (
          <option key={name} value={name}>
            {MODEL_LABELS[name]}
          </option>
        ))}
      </select>
    </div>
  );
}

export default ModelPicker;
