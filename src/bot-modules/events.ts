import QRCode from "qrcode";
import Bot from "../models/Bot";
import { handleRefreshMessage } from "./refresh-handler";
import type { BotLike } from "../types/bot";

export function setupEvents(bot: BotLike): void {
    bot.refreshRateLimits = new Map();
    if (!bot.client) return;

    bot.client.on("qr", async (qr: string) => {
        try {
            const url = await QRCode.toDataURL(qr);
            bot.updateStatus("disconnected", url);
        } catch (err) {
            bot.log("error", "QR Error: " + (err as Error).message);
        }
    });

    bot.client.on("message", (msg: any) => handleRefreshMessage(bot, msg));

    bot.client.on("loading_screen", () => {
        if (bot.status !== "authenticated" && bot.status !== "ready") {
            bot.updateStatus("loading");
        }
    });

    bot.client.on("authenticated", () => {
        bot.updateStatus("authenticated");
        bot.restartCount = 0;
    });

    bot.client.on("ready", () => {
        bot.log("success", "Ready!");
        bot.updateStatus("ready");
        bot.restartCount = 0;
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

    bot.client.on("disconnected", (reason: string) => {
        bot.log("warn", `Disconnected: ${reason}`);
        const wipeAuth = String(reason || "").toUpperCase().includes("LOGOUT");
        bot.restartClient({ wipeAuth });
    });

    bot.client.on("error", (err: Error) => {
        bot.log("error", `Client error: ${err?.message || err}`);
    });
}

module.exports = { setupEvents };
