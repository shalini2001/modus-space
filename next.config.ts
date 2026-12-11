import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Keep npm start (including Playwright) on the default Next.js build.
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
};

export default config;
