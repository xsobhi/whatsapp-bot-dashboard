const cron = require("node-cron");
const config = require("../config");
const Bot = require("../models/Bot");
const Schedule = require("../models/Schedule");
const { getDialogsSafe, findTargetDialog } = require("./dialogs");

function normalizeScheduleEntries(schedules, botDoc) {
    const fallbackMessage = botDoc?.files?.message || "";
    return schedules.flatMap((s) => {
        const cronList = Array.isArray(s.cron) ? s.cron.filter(Boolean) : [];
        const enabled = s.enabled !== false;
        const message = s.message || fallbackMessage;
        if (s.group) return [{ group: s.group, message, cron: cronList, enabled }];
        return (s.groups || []).filter(Boolean).map((group) => ({ group, message, cron: cronList, enabled }));
    });
}

async function setupBroadcastCron(tg) {
    const settings = await tg.getSettings();
    const isEnabled = settings.enable_broadcasts ?? config.ENABLE_BROADCASTS;
    tg.broadcastTasks.forEach((t) => { try { t.stop(); } catch (e) {} });
    tg.broadcastTasks = [];

    if (!isEnabled) {
        tg.log("info", "Broadcasts are disabled in user settings.");
        return;
    }

    const botDoc = await Bot.findOne({ platformId: tg.id });
    const schedules = await Schedule.find({ botId: tg._mongoId, enabled: true });
    const entries = normalizeScheduleEntries(schedules, botDoc)
        .filter((e) => e.enabled && e.group && e.message && e.cron.length > 0);

    for (const entry of entries) {
        for (const time of entry.cron) {
            const task = cron.schedule(time, async () => {
                const cur = await tg.getSettings();
                if (!(cur.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;
                await broadcastToGroups(tg, [entry.group], entry.message);
            }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
            tg.broadcastTasks.push(task);
        }
    }
    if (tg.broadcastTasks.length > 0) {
        tg.log("info", `Scheduled ${tg.broadcastTasks.length} Telegram broadcast tasks.`);
    }
}

async function broadcastToGroups(tg, groupNames, content) {
    const dialogs = await getDialogsSafe(tg);
    for (const targetName of groupNames) {
        const dialog = await findTargetDialog(tg, targetName, dialogs);
        if (!dialog) {
            tg.log("warn", `Broadcast skipped: Telegram target "${targetName}" not found.`);
            continue;
        }
        await tg.client.sendMessage(dialog.entity, { message: content });
        tg.log("success", `Broadcast to Telegram: ${dialog.title || targetName}`);
    }
}

module.exports = { setupBroadcastCron, broadcastToGroups, normalizeScheduleEntries };
