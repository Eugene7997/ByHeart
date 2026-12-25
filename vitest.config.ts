import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        extends: "./vite.config.ts",
        test: {
          name: "node",
          include: ["tests/**/*.test.ts"],
        },
      },
      {
        extends: "./vite.config.ts",
        // Vite must bundle these before the tests start. If it finds one during a
        // run, it loads a second copy of React and hooks fail.
        optimizeDeps: {
          include: ["react", "react-dom/client", "react-dropzone", "lucide-react"],
        },
        test: {
          name: "browser",
          include: ["tests/**/*.browser.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
