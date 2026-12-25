import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeechRecognizer } from "../src/electron/voice/speechRecognizer";
import { createSherpaRecognizer } from "../src/electron/voice/sherpa/sherpaRecognizer";

type FakeStream = {
  undecodedWords: string[];
  utterance: string;
};

const fakeSherpa = vi.hoisted(() => ({
  acceptedAudio: [] as unknown[],
  wordsInNextAudio: [] as string[],
  endpointAfterNextAudio: false,
  modelFolderExists: true,
}));

vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => "fake-app" },
}));

vi.mock("fs", () => ({ existsSync: () => fakeSherpa.modelFolderExists }));

// TODO: Consider removing this tests if it means 
// false assurances since we are mocking the entire 
// sherpa-onnx-node.

// Be aware if sherpa-onnx-node changes, this may drift.
// We are only testing our own wiring to sherpa-onnx-node
// As of 25/12/2026, "sherpa-onnx-node": "^2.0.4"
vi.mock("sherpa-onnx-node", () => {
  // Like sherpa, decodes in steps and repeats the whole utterance until reset.
  class OnlineRecognizer {
    createStream() {
      return {
        undecodedWords: [] as string[],
        utterance: "",
        acceptWaveform(audio: unknown) {
          fakeSherpa.acceptedAudio.push(audio);
          this.undecodedWords.push(...fakeSherpa.wordsInNextAudio);
        },
      };
    }
    isReady(stream: FakeStream) {
      return stream.undecodedWords.length > 0;
    }
    decode(stream: FakeStream) {
      const word = stream.undecodedWords.shift();
      stream.utterance = `${stream.utterance} ${word}`.trim();
    }
    getResult(stream: FakeStream) {
      return { text: stream.utterance };
    }
    isEndpoint() {
      return fakeSherpa.endpointAfterNextAudio;
    }
    reset(stream: FakeStream) {
      stream.utterance = "";
    }
  }

  return { default: { OnlineRecognizer } };
});

let recognizer: SpeechRecognizer;

beforeEach(async () => {
  fakeSherpa.acceptedAudio = [];
  fakeSherpa.wordsInNextAudio = [];
  fakeSherpa.endpointAfterNextAudio = false;
  fakeSherpa.modelFolderExists = true;

  recognizer = createSherpaRecognizer();
  await recognizer.loadModel();
});

function openSherpaSession() {
  const recentWords: string[] = [];
  const session = recognizer.openSession({
    onRecentWords: (words) => recentWords.push(words),
    onError: vi.fn(),
  });

  function acceptAudio(words: string[], endpoint: boolean) {
    fakeSherpa.wordsInNextAudio = words;
    fakeSherpa.endpointAfterNextAudio = endpoint;
    session.acceptAudio(new Float32Array(1600));
  }

  return {
    session,
    recentWords,
    acceptAudioWithWords: (words: string) =>
      acceptAudio(words.split(" "), false),
    acceptAudioWithWordsThenEndpoint: (words: string) =>
      acceptAudio(words.split(" "), true),
    acceptAudioWithoutWords: () => acceptAudio([], false),
  };
}

describe("Sherpa model loading", () => {
  it("fails to load when the model folder is missing", async () => {
    fakeSherpa.modelFolderExists = false;

    await expect(createSherpaRecognizer().loadModel()).rejects.toThrow(
      "No sherpa model found",
    );
  });

  it("does not open a session before the model loads", () => {
    recognizer = createSherpaRecognizer();

    expect(openSherpaSession).toThrow("The sherpa model is not loaded yet.");
  });

  it("does not open a session after the model unloads", () => {
    recognizer.unloadModel();

    expect(openSherpaSession).toThrow("The sherpa model is not loaded yet.");
  });
});

describe("Sherpa speech session", () => {
  it("gives sherpa the reader's audio as 16 kHz", () => {
    const sherpa = openSherpaSession();
    const samples = new Float32Array([0.1, -0.2, 0.3]);

    sherpa.session.acceptAudio(samples);

    expect(fakeSherpa.acceptedAudio).toEqual([{ samples, sampleRate: 16000 }]);
  });

  it("sends recent words only when the result changes", () => {
    const sherpa = openSherpaSession();

    sherpa.acceptAudioWithoutWords();
    sherpa.acceptAudioWithWords("good");
    sherpa.acceptAudioWithoutWords();
    sherpa.acceptAudioWithWords("morning");

    expect(sherpa.recentWords).toEqual(["good", "good morning"]);
  });

  it("keeps only the last 10 words of a long utterance", () => {
    const sherpa = openSherpaSession();

    sherpa.acceptAudioWithWords(
      "one two three four five six seven eight nine ten eleven twelve",
    );

    expect(sherpa.recentWords).toEqual([
      "three four five six seven eight nine ten eleven twelve",
    ]);
  });

  it("keeps only the last 10 words as a long utterance grows", () => {
    const sherpa = openSherpaSession();

    sherpa.acceptAudioWithWords("one two three four five six seven eight nine");
    sherpa.acceptAudioWithWords("ten");
    sherpa.acceptAudioWithWords("eleven");
    sherpa.acceptAudioWithWords("twelve");

    expect(sherpa.recentWords).toEqual([
      "one two three four five six seven eight nine",
      "one two three four five six seven eight nine ten",
      "two three four five six seven eight nine ten eleven",
      "three four five six seven eight nine ten eleven twelve",
    ]);
  });

  it("starts a new utterance when sherpa finds an endpoint", () => {
    const sherpa = openSherpaSession();
    sherpa.acceptAudioWithWordsThenEndpoint("good morning");

    sherpa.acceptAudioWithoutWords();
    sherpa.acceptAudioWithWords("good morning");

    expect(sherpa.recentWords).toEqual(["good morning", "good morning"]);
  });

  it("opens a new session without words from the last one", () => {
    const lastSession = openSherpaSession();
    lastSession.acceptAudioWithWords("good morning");
    lastSession.session.closeAndSendNoMoreWords();

    const newSession = openSherpaSession();
    newSession.acceptAudioWithWords("everyone");

    expect(newSession.recentWords).toEqual(["everyone"]);
  });

  it("ignores audio after the session closes", () => {
    const sherpa = openSherpaSession();
    sherpa.acceptAudioWithWords("good");

    sherpa.session.closeAndSendNoMoreWords();
    sherpa.acceptAudioWithWords("morning");

    expect(sherpa.recentWords).toEqual(["good"]);
  });

  it("ignores hints", () => {
    const sherpa = openSherpaSession();

    sherpa.session.acceptHint("Welcome to the show");
    sherpa.acceptAudioWithWords("good");

    expect(sherpa.recentWords).toEqual(["good"]);
  });
});
