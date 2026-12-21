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

  it("ignores capital letters, punctuation and paragraph breaks", () => {
    const voiceTracking = createVoiceTracking('"Hello," she said.\n\nThen left.');

    voiceTracking.matchRecentWords("hello she said then");

    expect(voiceTracking.getNextWord()).toBe("left.");
    expect(voiceTracking.getSkippedWords()).toEqual([]);
  });

  it("does not move back when recent words repeat old ones", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");
    voiceTracking.matchRecentWords("the quick brown");

    voiceTracking.matchRecentWords("the quick");

    expect(voiceTracking.getNextWord()).toBe("fox");
  });

  it("forgives one wrong letter in a long word", () => {
    const voiceTracking = createVoiceTracking("The garden opens today.");

    voiceTracking.matchRecentWords("the gardan");

    expect(voiceTracking.getNextWord()).toBe("opens");
  });

  it("does not forgive a wrong letter in a short word", () => {
    const voiceTracking = createVoiceTracking("The cat sleeps.");

    voiceTracking.matchRecentWords("the bat");

    expect(voiceTracking.getNextWord()).toBe("cat");
  });

  it("does not skip ahead when only one word matches", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");

    voiceTracking.matchRecentWords("the fox");

    expect(voiceTracking.getNextWord()).toBe("quick");
    expect(voiceTracking.getSkippedWords()).toEqual([]);
  });

  it("looks for skipped-to words only among the next eight", () => {
    const script = "one two three four five six seven eight nine ten eleven";
    const startsAtEighthWord = createVoiceTracking(script);
    const startsAtNinthWord = createVoiceTracking(script);

    startsAtEighthWord.matchRecentWords("eight nine");
    startsAtNinthWord.matchRecentWords("nine ten");

    expect(startsAtEighthWord.getNextWord()).toBe("ten");
    expect(startsAtNinthWord.getNextWord()).toBe("one");
  });
});

describe("Jump", () => {
  it("marks unread words as skipped when jumping forward", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox jumps.");
    voiceTracking.matchRecentWords("the");

    voiceTracking.jumpReaderTo(3);

    expect(voiceTracking.getNextWord()).toBe("fox");
    expect(voiceTracking.getSkippedWords()).toEqual(["quick", "brown"]);
  });

  it("makes words pending again when jumping back", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox.");
    voiceTracking.matchRecentWords("the brown fox");

    voiceTracking.jumpReaderTo(1);

    expect(voiceTracking.getWordsWithStatuses()).toEqual([
      { word: "The", status: "done" },
      { word: "quick", status: "pending" },
      { word: "brown", status: "pending" },
      { word: "fox.", status: "pending" },
    ]);
  });

  it("stays inside the script", () => {
    const voiceTracking = createVoiceTracking("The quick brown fox.");

    voiceTracking.jumpReaderTo(100);
    const nextWordAfterEnd = voiceTracking.getNextWord();
    voiceTracking.jumpReaderTo(-1);

    expect(nextWordAfterEnd).toBeUndefined();
    expect(voiceTracking.getNextWord()).toBe("The");
  });
});

describe("Voice tracking, known limitations", () => {
  it.fails("matches numbers spoken as words", () => {
    const voiceTracking = createVoiceTracking("We sold 100 tickets today.");

    voiceTracking.matchRecentWords("we sold one hundred tickets today");

    expect(voiceTracking.getNextWord()).toBeUndefined();
    expect(voiceTracking.getSkippedWords()).toEqual([]);
  });
});
