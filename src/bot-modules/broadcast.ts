import cron from "node-cron";
import config from "../config";
import Bot from "../models/Bot";
import Schedule from "../models/Schedule";
import { delay } from "../utils";
import { normalizeScheduleEntries } from "./schedule-utils";
import type { BotLike } from "../types/bot";

interface Chat {
    isGroup: boolean;
    name: string;
    sendMessage: (content: unknown) => Promise<unknown>;
}

export async function setupBroadcastCron(bot: BotLike): Promise<void> {
    const settings = await bot.getSettings();
    const isEnabled = settings.enable_broadcasts ?? config.ENABLE_BROADCASTS;

    if (bot.broadcastTasks) bot.broadcastTasks.forEach((task) => { try { task.stop(); } catch { /* ignore */ } });
    bot.broadcastTasks = [];

    if (!isEnabled) {
        bot.log("info", "Broadcasts are disabled in user settings.");
        return;
    }

    try {
        const botDoc = await Bot.findOne({ platformId: bot.id });
        if (!botDoc) return;

        const schedules = await Schedule.find({ botId: bot._mongoId, enabled: true });
        const scheduleEntries = normalizeScheduleEntries(schedules as any, botDoc as any)
            .filter((s) => s.enabled && s.group && s.message && s.cron.length > 0);

        scheduleEntries.forEach((schedule) => {
            schedule.cron.forEach((time) => {
                const task = cron.schedule(time, async () => {
                    try {
                        const startDelay = Math.floor(Math.random() * 15000);
                        await new Promise<void>((r) => setTimeout(r, startDelay));

                        const currentSettings = await bot.getSettings();
                        if (!(currentSettings.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;

                        if (schedule.group === "*") {
                            const chats = (await bot.getChatsSafe()) as Chat[];
                            const allGroupsList = chats.filter((c) => c.isGroup).map((c) => c.name).filter(Boolean);
                            if (allGroupsList.length > 0) {
                                await bot.broadcastToGroups(allGroupsList, schedule.message);
                            }
                            return;
                        }

                        await bot.broadcastToGroups([schedule.group], schedule.message);
                    } catch (e) {
                        bot.log("error", `Broadcast Task Execution Error: ${(e as Error).message}`);
                    }
                }, { timezone: (settings.timezone as string) || config.TIMEZONE } as object);
                bot.broadcastTasks.push(task as unknown as { stop(): void });
            });
        });
        if (bot.broadcastTasks.length > 0) {
            bot.log("info", `Scheduled ${bot.broadcastTasks.length} broadcast tasks.`);
        }
    } catch (e) {
        bot.log("error", "Broadcast Setup Error: " + (e as Error).message);
    }
}

export async function broadcastToGroups(bot: BotLike, groupNamesArray: string[], content: unknown): Promise<void> {
    try {
        if (!bot.client) {
            bot.log("warn", "Broadcast skipped: Client not initialized");
            return;
        }
        const chats = (await bot.getChatsSafe()) as Chat[];
        const allGroups = chats.filter((c) => c.isGroup);
        for (const targetName of groupNamesArray) {
            const targetGroup = allGroups.find((c) => c.name === targetName);
            if (targetGroup) {
                await targetGroup.sendMessage(content);
                bot.log("success", `Broadcast to: ${targetName}`);
            } else {
                bot.log("warn", `Group not found for broadcast: ${targetName}`);
            }
            await delay(2000);
        }
    } catch (error) {
        bot.log("error", "Broadcast Error: " + (error as Error).message);
    }
}

module.exports = { setupBroadcastCron, broadcastToGroups };
