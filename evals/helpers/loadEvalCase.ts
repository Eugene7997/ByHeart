import { readFileSync } from "node:fs";
import path from "node:path";
import type { WordStatus } from "../../src/ui/teleprompter/scriptMatcher";
import { splitTextIntoWords } from "../../src/ui/text/splitTextIntoWords";
import { readWavSamples } from "./readWavSamples";

// In script.txt, [brackets] mark the words every reader skips.
function listExpectedStatuses(markedScript: string): WordStatus[] {
  const skippedOrRead = markedScript.split(/(\[[^\]]*\])/);
  return skippedOrRead.flatMap((text) =>
    splitTextIntoWords(text).map(
      (): WordStatus => (text.startsWith("[") ? "skipped" : "done"),
    ),
  );
}

export function loadEvalCase(evalCase: string, reader: string) {
  const dir = path.join(import.meta.dirname, "..", "cases", evalCase);
  const markedScript = readFileSync(path.join(dir, "script.txt"), "utf-8");
  return {
    scriptText: markedScript.replace(/[[\]]/g, ""),
    expectedStatuses: listExpectedStatuses(markedScript),
    samples: readWavSamples(path.join(dir, `${reader}.wav`)),
  };
}
