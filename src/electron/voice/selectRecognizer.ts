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
let recognizerOnceLoaded: Promise<SpeechRecognizer> | undefined;

async function recognizerWithModelLoaded(): Promise<SpeechRecognizer> {
  recognizer ??= await createSelectedRecognizer();
  await recognizer.loadModel();
  return recognizer;
}

function forgetFailedLoadAndRethrow(error: unknown): never {
  recognizerOnceLoaded = undefined;
  throw error;
}

export function loadSelectedRecognizer(): Promise<SpeechRecognizer> {
  recognizerOnceLoaded ??= recognizerWithModelLoaded().catch(
    forgetFailedLoadAndRethrow,
  );
  return recognizerOnceLoaded;
}

export function unloadSelectedRecognizer(): void {
  recognizer?.unloadModel();
  recognizerOnceLoaded = undefined;
}
