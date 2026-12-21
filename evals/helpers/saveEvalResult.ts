import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { EvalRun } from "./followReader";

function readGitOutput(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf-8" }).trim();
}

export function saveEvalResult(result: {
  recognizer: string;
  evalCase: string;
  reader: string;
  runs: EvalRun[];
}): string {
  const savedAt = new Date().toISOString();
  const dir = path.join(import.meta.dirname, "..", "results");
  const fileName = `${savedAt.replace(/[:.]/g, "-")}_${result.recognizer}_${result.evalCase}_${result.reader}.json`;
  const filePath = path.join(dir, fileName);
  const scores = result.runs.map((run) => run.scorePercent);

  const saved = {
    savedAt,
    commit: readGitOutput("rev-parse", "--short", "HEAD"),
    hasUncommittedChanges: readGitOutput("status", "--porcelain") !== "",
    recognizer: result.recognizer,
    evalCase: result.evalCase,
    reader: result.reader,
    lowestScorePercent: Math.min(...scores),
    highestScorePercent: Math.max(...scores),
    runs: result.runs,
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, JSON.stringify(saved, null, 2) + "\n");
  return filePath;
}
