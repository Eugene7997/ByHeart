import { eld } from "eld/extrasmall";

function splitIntoDetectableChunks(paragraph: string): string[] {
  // eld stops reading each text after about 350 bytes.
  const maxChunkLength = 350;
  const chunks: string[] = [];

  for (let start = 0; start < paragraph.length; start += maxChunkLength) {
    chunks.push(paragraph.slice(start, start + maxChunkLength));
  }

  return chunks;
}

export function isClearlyNotEnglish(paragraphs: string[]): boolean {
  let englishLength = 0;
  let otherLanguageLength = 0;

  for (const chunk of paragraphs.flatMap(splitIntoDetectableChunks)) {
    const detected = eld.detect(chunk);
    if (!detected.isReliable()) {
      continue;
    }
    if (detected.language === "en") {
      englishLength += chunk.length;
    }
    else {
      otherLanguageLength += chunk.length;
    }
  }

  return otherLanguageLength > englishLength;
}
