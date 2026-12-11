import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3262";

export default defineConfig({
  testDir: "./tests/e2e",
  // Keep browser journeys out of Vitest's *.test.ts and *.spec.ts collection.
  testMatch: "**/*.e2e.ts",
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  webServer: {
    command: "npm start -- --hostname 127.0.0.1 --port 3262",
    url: baseURL,
    env: { FIXTURE_MODE: "true", OPENAI_API_KEY: "" },
    reuseExistingServer: false,
  },
});
