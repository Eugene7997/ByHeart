import { beforeEach, describe, expect, it, vi } from "vitest";
import { SPEECH_SAMPLE_RATE } from "../src/electron/voice/speechRecognizer";
import { createWhisperRecognizer } from "../src/electron/voice/whisper/whisperRecognizer";

type PendingTranscription = {
  resolve: (text: string) => void;
  reject: (error: unknown) => void;
};

const whisperServer = vi.hoisted(() => ({
  transcribe: vi.fn(),
  pending: [] as PendingTranscription[],
}));

vi.mock("../src/electron/voice/whisper/whisperServer", () => ({
  MAX_SECONDS_WHISPER_HEARS: 5,
  loadWhisperModel: vi.fn(),
  stopWhisperServer: vi.fn(),
  transcribe: whisperServer.transcribe,
}));

beforeEach(() => {
  whisperServer.pending = [];
  whisperServer.transcribe.mockReset();
  whisperServer.transcribe.mockImplementation(
    () =>
      new Promise<string>((resolve, reject) =>
        whisperServer.pending.push({ resolve, reject }),
      ),
  );
});

function createSpeech(seconds: number, volume = 0.5): Float32Array {
  return new Float32Array(seconds * SPEECH_SAMPLE_RATE).fill(volume);
}

function createSilence(seconds: number): Float32Array {
  return new Float32Array(seconds * SPEECH_SAMPLE_RATE);
}

function waitForPendingPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function openWhisperSession() {
  const recentWords: string[] = [];
  const errors: unknown[] = [];
  const session = createWhisperRecognizer().openSession({
    onRecentWords: (words) => recentWords.push(words),
    onError: (error) => errors.push(error),
  });

  return {
    session,
    recentWords,
    errors,
    countTranscriptions: () => whisperServer.transcribe.mock.calls.length,
    async finishTranscription(text: string) {
      whisperServer.pending.shift()!.resolve(text);
      await waitForPendingPromises();
    },
    async failTranscription(error: unknown) {
      whisperServer.pending.shift()!.reject(error);
      await waitForPendingPromises();
    },
  };
}

describe("Whisper speech session", () => {
  it("sends the words whisper hears, without non-speech tags", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    await whisper.finishTranscription("[BLANK_AUDIO] good morning (beep)");

    expect(whisper.recentWords).toEqual(["good morning"]);
  });

  it("sends nothing when whisper hears only non-speech tags", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    await whisper.finishTranscription("[BLANK_AUDIO] *music*");

    expect(whisper.recentWords).toEqual([]);
  });

  it("does not transcribe while the reader is silent", () => {
    const whisper = openWhisperSession();

    whisper.session.acceptAudio(createSilence(1));

    expect(whisper.countTranscriptions()).toBe(0);
  });

  it("keeps transcribing while the reader speaks, then pauses on silence", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    whisper.session.acceptAudio(createSpeech(0.1));
    await whisper.finishTranscription("good");
    const transcriptionsWhileSpeaking = whisper.countTranscriptions();
    whisper.session.acceptAudio(createSilence(0.5));
    await whisper.finishTranscription("good morning");

    expect(transcriptionsWhileSpeaking).toBe(2);
    expect(whisper.countTranscriptions()).toBe(2);
  });

  it("transcribes again when the reader speaks after a pause", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));
    whisper.session.acceptAudio(createSilence(0.5));
    await whisper.finishTranscription("good");
    const transcriptionsBeforeSpeaking = whisper.countTranscriptions();

    whisper.session.acceptAudio(createSpeech(1));

    expect(transcriptionsBeforeSpeaking).toBe(1);
    expect(whisper.countTranscriptions()).toBe(2);
  });

  it("runs one transcription at a time", () => {
    const whisper = openWhisperSession();

    whisper.session.acceptAudio(createSpeech(0.1));
    whisper.session.acceptAudio(createSpeech(0.1));
    whisper.session.acceptAudio(createSpeech(0.1));

    expect(whisper.countTranscriptions()).toBe(1);
  });

  it("sends only the newest 3 seconds of audio", async () => {
    const whisper = openWhisperSession();
    const wavHeaderBytes = 44;
    const quiet = 0.25;
    const loud = 0.5;
    whisper.session.acceptAudio(createSpeech(2, quiet));

    whisper.session.acceptAudio(createSpeech(3, loud));
    await whisper.finishTranscription("good");

    const [wav] = whisperServer.transcribe.mock.calls[1];
    const samples = new Int16Array(wav, wavHeaderBytes);
    const loudSample = Math.trunc(loud * 0x7fff);
    expect(samples.length).toBe(3 * SPEECH_SAMPLE_RATE);
    expect(samples.every((sample) => sample === loudSample)).toBe(true);
  });

  it("sends the words already read as the prompt", () => {
    const whisper = openWhisperSession();
    whisper.session.acceptHint("Good morning everyone");

    whisper.session.acceptAudio(createSpeech(1));

    expect(whisperServer.transcribe).toHaveBeenCalledWith(
      expect.any(ArrayBuffer),
      "Good morning everyone",
    );
  });

  it("sends no words and transcribes no more after the session closes", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    whisper.session.closeAndSendNoMoreWords();
    await whisper.finishTranscription("good morning");

    expect(whisper.recentWords).toEqual([]);
    expect(whisper.countTranscriptions()).toBe(1);
  });

  it("reports a failed transcription", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    await whisper.failTranscription(new Error("whisper-server failed"));

    expect(whisper.errors).toEqual([new Error("whisper-server failed")]);
  });

  it("transcribes again after a failed transcription", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));
    await whisper.failTranscription(new Error("whisper-server failed"));

    whisper.session.acceptAudio(createSpeech(0.1));

    expect(whisper.countTranscriptions()).toBe(2);
  });

  it("does not report a failure after the session closes", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    whisper.session.closeAndSendNoMoreWords();
    await whisper.failTranscription(new Error("whisper-server failed"));

    expect(whisper.errors).toEqual([]);
  });
});

describe("Whisper speech session, known limitations", () => {
  it.fails("transcribes the last words before a pause", async () => {
    const whisper = openWhisperSession();
    whisper.session.acceptAudio(createSpeech(1));

    whisper.session.acceptAudio(createSpeech(0.3));
    whisper.session.acceptAudio(createSilence(0.5));
    await whisper.finishTranscription("good");

    expect(whisper.countTranscriptions()).toBe(2);
  });
});
