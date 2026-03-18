module.exports = {
  apps: [
    {
      name: "whatsapp-auto-sender",
      script: "index.js",
      env: {
        PUPPETEER_EXECUTABLE_PATH: "/usr/bin/chromium-browser"
      }
    },
  ],
};
