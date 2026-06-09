const cron = require("node-cron");
const config = require("../config");
const Bot = require("../models/Bot");
const Schedule = require("../models/Schedule");
const { normalizeScheduleEntries } = require("./schedule-utils");

async function setupBroadcastCron(bot) {
    const settings = await bot.getSettings();
    const isEnabled = settings.enable_broadcasts ?? config.ENABLE_BROADCASTS;

    // Clear existing broadcast tasks
    if (bot.broadcastTasks) {
        bot.broadcastTasks.forEach(task => {
            try { task.stop(); } catch(e) {}
        });
    }
    bot.broadcastTasks = [];
    
    if (!isEnabled) {
        bot.log("info", "Broadcasts are disabled in user settings.");
        return;
    }

    try {
        const botDoc = await Bot.findOne({ platformId: bot.id });
        if (!botDoc) return;

        const schedules = await Schedule.find({ botId: bot._mongoId, enabled: true });
        const scheduleEntries = normalizeScheduleEntries(schedules, botDoc)
            .filter(schedule => schedule.enabled && schedule.group && schedule.message && schedule.cron.length > 0);

        scheduleEntries.forEach((schedule) => {
            schedule.cron.forEach((time) => {
                const task = cron.schedule(time, async () => {
                    try {
                        // Stagger start to prevent multiple tasks hitting getChatsSafe at exact same millisecond
                        const startDelay = Math.floor(Math.random() * 15000); // 0-15s delay
                        await new Promise(r => setTimeout(r, startDelay));

                        // Re-check enablement at runtime
                        const currentSettings = await bot.getSettings();
                        if (!(currentSettings.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;

                        if (schedule.group === "*") {
                            const chats = await bot.getChatsSafe();
                            const allGroupsList = chats
                                .filter(chat => chat.isGroup)
                                .map(chat => chat.name)
                                .filter(Boolean);

                            if (allGroupsList.length > 0) {
                                await bot.broadcastToGroups(allGroupsList, schedule.message);
                            }
                            return;
                        }

                        await bot.broadcastToGroups([schedule.group], schedule.message);
                    } catch (e) {
                        bot.log("error", `Broadcast Task Execution Error: ${e.message}`);
                    }
                }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
                bot.broadcastTasks.push(task);
            });
        });
        if (bot.broadcastTasks.length > 0) {
            bot.log("info", `Scheduled ${bot.broadcastTasks.length} broadcast tasks.`);
        }
    } catch (e) { bot.log("error", "Broadcast Setup Error: " + e.message); }
}

async function broadcastToGroups(bot, groupNamesArray, content) {
    const utils = require("../utils");
    try {
        if (!bot.client) {
            bot.log("warn", "Broadcast skipped: Client not initialized");
            return;
        }
        const chats = await bot.getChatsSafe();
        const allGroups = chats.filter((chat) => chat.isGroup);
        for (const targetName of groupNamesArray) {
            const targetGroup = allGroups.find((chat) => chat.name === targetName);
            if (targetGroup) {
                await targetGroup.sendMessage(content);
                bot.log("success", `Broadcast to: ${targetName}`);
            } else {
                bot.log("warn", `Group not found for broadcast: ${targetName}`);
            }
            // Add a small delay between each group to let the browser breathe
            await utils.delay(2000); 
        }
    } catch (error) { 
        bot.log("error", "Broadcast Error: " + error.message); 
    }
}

module.exports = {
    setupBroadcastCron,
    broadcastToGroups
};
