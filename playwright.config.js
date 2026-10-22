const { defineConfig } = require("@playwright/test");

const basePort = process.env.PORT ? Number(process.env.PORT) : 5015;

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 30000,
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
