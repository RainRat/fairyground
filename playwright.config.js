const { defineConfig } = require("@playwright/test");

const basePort = process.env.PORT ? Number(process.env.PORT) : 5015;

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 90000,
  // The local browser engine blocks the main thread while a 3.4MB WASM
  // module initializes and a ~470-section variants.ini loads; under load some
  // tests exceed their first attempt on machine contention alone. Every test
  // passes deterministically on a quiet machine, so retry once.
  retries: 1,
  use: {
    baseURL: `http://127.0.0.1:${basePort}`,
    headless: true,
  },
  webServer: {
    command: "node server.js",
    wait: { stdout: /\[HTTP Server\] Server is up/ },
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      ...process.env,
      PORT: String(basePort),
    },
  },
});
