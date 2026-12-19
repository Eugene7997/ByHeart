import {
  SPEECH_SAMPLE_RATE,
  type RecentWordsReceiver,
  type SpeechSession,
  type SpeechRecognizer,
} from "../speechRecognizer.js";
import { RollingSampleBuffer } from "./rollingSampleBuffer.js";
import { encodeWav } from "./wav.js";
import {
  loadWhisperModel,
  MAX_SECONDS_WHISPER_HEARS,
  stopWhisperServer,
  transcribe,
} from "./whisperServer.js";

function rootMeanSquare(samples: Float32Array): number {
  if (samples.length === 0) {
    return 0;
  }
  let sumOfSquares = 0;
  for (const s of samples) {
    sumOfSquares += s * s;
  }
  return Math.sqrt(sumOfSquares / samples.length);
}

function isLastHalfSecondSilent(audio: RollingSampleBuffer): boolean {
  const silenceRms = 0.01;
  const halfASecond = SPEECH_SAMPLE_RATE / 2;
  return rootMeanSquare(audio.mostRecentChrono(halfASecond)) < silenceRms;
}

function removeWhisperNonSpeechTags(text: string): string {
  // Such as [BLANK_AUDIO], (beep) or *music*.
  const whisperNonSpeechTags = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g;
  return text.replace(whisperNonSpeechTags, " ").trim();
}

// Whisper cannot stream, so we keep the newest few seconds
// of audio and send it for transcription on a loop.
// If its silent, then the loop pauses.
function openWhisperSession({
  onRecentWords,
  onError,
}: RecentWordsReceiver): SpeechSession {
  const preferredSecondsPerPass = 3;
  const samplesPerPass =
    Math.min(preferredSecondsPerPass, MAX_SECONDS_WHISPER_HEARS) *
    SPEECH_SAMPLE_RATE;
  const audio = new RollingSampleBuffer(samplesPerPass);
  let wordsAlreadyRead = "";
  let transcribing = false;
  let closed = false;

  async function transcribeUntilSilent() {
    if (transcribing) return;
    transcribing = true;
    try {
      while (!closed && !isLastHalfSecondSilent(audio)) {
        const wav = encodeWav(
          audio.mostRecentChrono(samplesPerPass),
          SPEECH_SAMPLE_RATE,
        );
        // Only words already read go in the prompt. Given upcoming words,
        // whisper echoes them back on noise or unclear audio, marking unspoken
        // words as read.
        const text = removeWhisperNonSpeechTags(
          await transcribe(wav, wordsAlreadyRead),
        );
        if (!closed && text !== "") onRecentWords(text);
      }
    } catch (error) {
      if (!closed) onError(error);
    } finally {
      transcribing = false;
    }
  }

  return {
    acceptAudio(samples) {
      audio.append(samples);
      void transcribeUntilSilent();
    },
    acceptHint(hint) {
      wordsAlreadyRead = hint;
    },
    closeAndSendNoMoreWords() {
      closed = true;
    },
  };
}

export function createWhisperRecognizer(): SpeechRecognizer {
  return {
    loadModel: loadWhisperModel,
    openSession: openWhisperSession,
    unloadModel: stopWhisperServer,
  };
}
