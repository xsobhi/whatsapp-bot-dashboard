const logger = require("../logger");

module.exports = (io, manager) => {
    io.on("connection", (socket) => {
        socket.on("join-bot", (botId) => {
            socket.join(`bot_${botId}`);
            const bot = manager.getBot(botId);
            if (bot) socket.emit("status", { botId, status: bot.status, qr: bot.lastQrCode });
        });
        socket.emit("init", { logs: logger.getLogs() });
    });
};
