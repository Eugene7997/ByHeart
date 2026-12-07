// window.whisper, shared by the preload and the UI
export interface WhisperApi {
  /**
   * @param prompt Text whisper should expect, such as the script around the
   * reader's position. It biases recognition toward those words.
   */
  transcribe(wav: ArrayBuffer, prompt?: string): Promise<string>;
}
