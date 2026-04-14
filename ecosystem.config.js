module.exports = {
  apps: [
    {
      name: "whatsapp-auto-sender",
      script: "index.js",
      env: {
        // Remove PUPPETEER_EXECUTABLE_PATH to use bundled version
        // This avoids snap cgroup issues
      }
    },
  ],
};
