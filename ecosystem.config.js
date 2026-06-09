module.exports = {
  apps: [
    {
      name: "whatsapp-bot",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "index.ts",
      cwd: "C:\\Users\\Administrator\\Desktop\\whatsapp-bot",
      env: { NODE_ENV: "production" },
      max_memory_restart: "1G",
      merge_logs: true,
      time: true,
      autorestart: true,
      watch: false,
    },
    {
      name: "whatsapp-bot-web",
      script: "node_modules/next/dist/bin/next",
      args: "start --port 3030 --hostname 127.0.0.1",
      cwd: "C:\\Users\\Administrator\\Desktop\\whatsapp-bot\\web",
      env: { NODE_ENV: "production", PORT: "3030" },
      max_memory_restart: "512M",
      merge_logs: true,
      time: true,
      autorestart: true,
      watch: false,
    },
    // Telegram bot was split into its own repo:
    //   github.com/xsobhi/telegram-bot — managed by its own ecosystem.config.js
    //   under C:\Users\Administrator\Desktop\telegram-bot.
  ],
};
