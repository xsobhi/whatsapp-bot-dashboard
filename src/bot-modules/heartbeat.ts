import cron from "node-cron";
import config from "../config";
import type { BotLike } from "../types/bot";

export function setupHeartbeatCron(bot: BotLike): void {
    if (bot.heartbeatTasks) bot.heartbeatTasks.forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
    bot.heartbeatTasks = [];
    const sched = config.HEARTBEAT_CRON;
    if (!sched) return;
    const task = cron.schedule(sched, async () => {
        const jitter = Math.floor(Math.random() * 30_000);
        await new Promise<void>((r) => setTimeout(r, jitter));
        probe(bot);
    });
    bot.heartbeatTasks.push(task as unknown as { stop(): void });
    bot.log("info", `Heartbeat scheduled: ${sched}`);
}

function probe(bot: BotLike): void {
    try {
        if (bot.status === "quarantined") return;
        const expectsReady = bot.status === "ready";
        const actuallyReady = !!(bot.client && bot.client.isReady);
        if (expectsReady && !actuallyReady) {
            bot.log("warn", "Heartbeat: status=ready but client is not ready. Forcing restart.");
            bot.restartClient();
            return;
        }
        if (!bot.client && bot.status !== "restarting" && !bot.isRestarting) {
            bot.log("warn", "Heartbeat: client missing entirely. Forcing restart.");
            bot.restartClient();
        }
    } catch (e) {
        bot.log("error", `Heartbeat error: ${(e as Error).message}`);
    }
}

module.exports = { setupHeartbeatCron };
