import { describe, expect, it } from "vitest";
import { createVoiceTracking } from "./helpers/createVoiceTracking";

describe("Voice tracking", () => {
  it("moves forward when the reader follows the script", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");

    voiceTracking.matchRecentWords("the quick brown");

    expect(voiceTracking.getNextWord()).toBe("fox");
    expect(voiceTracking.getSkippedWords()).toEqual([]);
  });

  it("marks unheard words as skipped when the reader passes over it", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");

    voiceTracking.matchRecentWords("the brown fox");

    expect(voiceTracking.getNextWord()).toBe("jumps.");
    expect(voiceTracking.getSkippedWords()).toEqual(["quick"]);
  });

  it("stays in place when the reader goes off script", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");
    voiceTracking.matchRecentWords("the quick");

    voiceTracking.matchRecentWords("sorry let me get some water");

    expect(voiceTracking.getNextWord()).toBe("brown");
    expect(voiceTracking.getSkippedWords()).toEqual([]);
  });

  it.todo("match numbers spoken as words e.g. 100 -> one hundred");
});
