import type { SpeechRecognizer } from "./speechRecognizer.js";

// Load only when you use to avoid missing / broken libraries thats never used
const lazilyImportedRecognizers = {
  whisper: async () =>
    (await import("./whisper/whisperRecognizer.js")).createWhisperRecognizer(),
  sherpa: async () =>
    (await import("./sherpa/sherpaRecognizer.js")).createSherpaRecognizer(),
} satisfies Record<string, () => Promise<SpeechRecognizer>>;

type RecognizerName = keyof typeof lazilyImportedRecognizers;

function isRecognizerName(name: string): name is RecognizerName {
  return Object.hasOwn(lazilyImportedRecognizers, name);
}

function nameFromEnvOrDefault(): string {
  const defaultName: RecognizerName = "whisper";
  return process.env.BYHEART_RECOGNIZER || defaultName;
}

function knownNameOrThrow(name: string): RecognizerName {
  if (isRecognizerName(name)) {
    return name;
  }
  const knownNames = Object.keys(lazilyImportedRecognizers).join(", ");
  throw new Error(`Unknown recognizer "${name}". Use one of: ${knownNames}.`);
}

async function createSelectedRecognizer(): Promise<SpeechRecognizer> {
  const name = knownNameOrThrow(nameFromEnvOrDefault());
  return lazilyImportedRecognizers[name]();
}

let recognizer: SpeechRecognizer | undefined;
let latestRecognizerLoad: Promise<SpeechRecognizer> | undefined;
let unloadRequest = new AbortController();

async function recognizerWithModelLoaded(
  unloadRequested: AbortSignal,
): Promise<SpeechRecognizer> {
  if (!recognizer) {
    const created = await createSelectedRecognizer();
    unloadRequested.throwIfAborted();
    recognizer = created;
  }
  await recognizer.loadModel();
  return recognizer;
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
  latestRecognizerLoad = undefined;
}
