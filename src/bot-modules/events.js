const QRCode = require("qrcode");
const Bot = require("../models/Bot");
const { handleRefreshMessage } = require("./refresh-handler");

function setupEvents(bot) {
    bot.refreshRateLimits = new Map();

    bot.client.on("qr", async (qr) => {
        try {
            const url = await QRCode.toDataURL(qr);
            bot.updateStatus("disconnected", url);
        } catch (err) {
            bot.log("error", "QR Error: " + err.message);
        }
    });

    bot.client.on("message", (msg) => handleRefreshMessage(bot, msg));

    bot.client.on("loading_screen", () => {
        if (bot.status !== "authenticated" && bot.status !== "ready") {
            bot.updateStatus("loading");
        }
        // Silent if already authenticated/ready — Baileys re-emits during
        // transient reconnects which would otherwise spam the log.
    });

    bot.client.on("authenticated", () => {
        bot.updateStatus("authenticated");
        bot.restartCount = 0;
    });

    bot.client.on("ready", () => {
        bot.log("success", "Ready!");
        bot.updateStatus("ready");
        bot.restartCount = 0;
        // Persist the reset + lastReadyAt so a process crash doesn't lose
        // recovery context.
        Bot.updateOne(
            { platformId: bot.id },
            { restartCount: 0, lastReadyAt: new Date() },
        ).exec();
        bot.initializeDefaultRefreshServices();
        setTimeout(() => {
            bot.stopTasks();
            bot.setupBroadcastCron();
            bot.setupMigrationCron();
            bot.setupBackupCron();
            bot.setupHeartbeatCron();
        }, 5000);
    });

    bot.client.on("disconnected", (reason) => {
        bot.log("warn", `Disconnected: ${reason}`);
        const wipeAuth = String(reason || "").toUpperCase().includes("LOGOUT");
        bot.restartClient({ wipeAuth });
    });

    bot.client.on("error", (err) => {
        bot.log("error", `Client error: ${err?.message || err}`);
    });
}

module.exports = { setupEvents };
