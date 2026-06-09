const cron = require("node-cron");
const config = require("../config");

// Periodic health check that catches "silent death" of the WhatsApp socket:
// the BotInstance thinks status is "ready" but the underlying client has
// quietly died. Baileys' internal reconnect catches most cases; the heartbeat
// is the safety net for the cases it doesn't.
function setupHeartbeatCron(bot) {
    if (bot.heartbeatTasks) bot.heartbeatTasks.forEach((t) => { try { t.stop(); } catch (e) {} });
    bot.heartbeatTasks = [];
    const sched = config.HEARTBEAT_CRON;
    if (!sched) return;
    const task = cron.schedule(sched, async () => {
        // Per-bot random jitter up to 30s so multiple bots don't all probe
        // at the top of the same minute.
        const jitter = Math.floor(Math.random() * 30_000);
        await new Promise((r) => setTimeout(r, jitter));
        probe(bot);
    }, { scheduled: true });
    bot.heartbeatTasks.push(task);
    bot.log("info", `Heartbeat scheduled: ${sched}`);
}

function probe(bot) {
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
        bot.log("error", `Heartbeat error: ${e.message}`);
    }
}

module.exports = { setupHeartbeatCron };
