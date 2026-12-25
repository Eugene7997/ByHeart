import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["evals/**/*.eval.ts"],
    reporters: ["default"],
    testTimeout: 120_000,
    hookTimeout: 60_000,
  },
});
