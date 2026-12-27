import type { ModelName } from "../../shared/speechApi.js";
import type { SpeechRecognizer } from "./speechRecognizer.js";

// Load only when you use to avoid missing / broken libraries thats never used
const lazilyImportedRecognizers = {
  whisper: async () =>
    (await import("./whisper/whisperRecognizer.js")).createWhisperRecognizer(),
  sherpa: async () =>
    (await import("./sherpa/sherpaRecognizer.js")).createSherpaRecognizer(),
} satisfies Record<ModelName, () => Promise<SpeechRecognizer>>;

function isModelName(name: unknown): name is ModelName {
  return (
    typeof name === "string" && Object.hasOwn(lazilyImportedRecognizers, name)
  );
}

function knownNameOrThrow(name: unknown): ModelName {
  if (isModelName(name)) {
    return name;
  }
  const knownNames = Object.keys(lazilyImportedRecognizers).join(", ");
  throw new Error(`Unknown model "${name}". Use one of: ${knownNames}.`);
}

let selectedModel: ModelName = "whisper";
let recognizer: SpeechRecognizer | undefined;
let latestRecognizerLoad: Promise<SpeechRecognizer> | undefined;
let unloadRequest = new AbortController();

async function recognizerWithModelLoaded(
  unloadRequested: AbortSignal,
): Promise<SpeechRecognizer> {
  const created = await lazilyImportedRecognizers[selectedModel]();
  unloadRequested.throwIfAborted();
  recognizer = created;
  await created.loadModel();
  unloadRequested.throwIfAborted();
  return created;
}

export function loadSelectedRecognizer(): Promise<SpeechRecognizer> {
  if (latestRecognizerLoad) {
    return latestRecognizerLoad;
  }

  const currentLoad = recognizerWithModelLoaded(unloadRequest.signal).catch(
    (error) => {
      const noNewerLoad = latestRecognizerLoad === currentLoad;
      if (noNewerLoad) {
        latestRecognizerLoad = undefined;
      }
      throw error;
    },
  );
  latestRecognizerLoad = currentLoad;
  return currentLoad;
}

export function unloadSelectedRecognizer(): void {
  unloadRequest.abort(new Error("The model was unloaded while loading."));
  unloadRequest = new AbortController();
  recognizer?.unloadModel();
  recognizer = undefined;
  latestRecognizerLoad = undefined;
}

export function selectModel(name: unknown): void {
  const newModel = knownNameOrThrow(name);
  if (newModel === selectedModel) {
    return;
  }
  unloadSelectedRecognizer();
  selectedModel = newModel;
}
