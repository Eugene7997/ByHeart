// window.whisper, shared by the preload and the UI
export interface WhisperApi {
  transcribe(wav: ArrayBuffer): Promise<string>;
}
