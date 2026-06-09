import { Mutex, withTimeout } from "async-mutex";
import Bot from "../models/Bot";
import User from "../models/User";
import { delay } from "../utils";
import type { BotLike } from "../types/bot";

export async function getSettings(bot: BotLike): Promise<Record<string, unknown>> {
    try {
        const user = await User.findById(bot.userId);
        const userSettings: Record<string, unknown> = (user?.settings as Record<string, unknown>) || {};

        const botDoc = await Bot.findOne({ platformId: bot.id });
        const botConfig: Record<string, unknown> = {};
        if (botDoc && botDoc.config) {
            botDoc.config.forEach((value: string, key: string) => {
                if (value === "true") botConfig[key] = true;
                else if (value === "false") botConfig[key] = false;
                else if (!isNaN(Number(value)) && value.trim() !== "") botConfig[key] = Number(value);
                else botConfig[key] = value;
            });
        }

        return { ...userSettings, ...botConfig };
    } catch {
        return {};
    }
}

function isClientReady(bot: BotLike): boolean {
    return !!(bot && bot.client && bot.client.isReady && bot.status === "ready");
}

async function pickPeerBot(bot: BotLike, peerId: string | undefined, label: string): Promise<BotLike> {
    if (!peerId || peerId === bot.id) {
        bot.log("info", `No separate ${label} bot configured (or self), using self (${bot.name})`);
        return bot;
    }
    try {
        const botManager = (globalThis as { botManager?: { getBot: (id: string) => BotLike; getBotByName: (name: string) => BotLike } }).botManager;
        const peer = botManager?.getBot(peerId) || botManager?.getBotByName(peerId);
        if (!peer) {
            bot.log("warn", `${label} bot "${peerId}" not found in manager, using self`);
            return bot;
        }
        if (!isClientReady(peer)) {
            bot.log("warn", `${label} bot "${peer.name}" not ready (status: ${peer.status}), using self`);
            return bot;
        }
        bot.log("info", `Selected ${label} bot: ${peer.name}`);
        return peer;
    } catch (e) {
        bot.log("warn", `Error selecting ${label} bot: ${(e as Error).message}, using self`);
        return bot;
    }
}

export async function getReadingBotInstance(bot: BotLike): Promise<BotLike> {
    const settings = await bot.getSettings();
    if (!settings.enable_separate_read_bot) {
        bot.log("info", `Separate read bot disabled, using self (${bot.name})`);
        return bot;
    }
    return pickPeerBot(bot, settings.reading_bot_id as string | undefined, "reading");
}

export async function getAddingBotInstance(bot: BotLike): Promise<BotLike> {
    const settings = await bot.getSettings();
    return pickPeerBot(bot, settings.adding_bot_id as string | undefined, "adding");
}

function getChatsMutex(bot: BotLike) {
    if (!bot._chatsMutex) {
        bot._chatsMutex = withTimeout(new Mutex(), 90_000, new Error("getChatsSafe mutex timeout"));
    }
    return bot._chatsMutex;
}

export async function getChatsSafe(bot: BotLike): Promise<unknown[]> {
    if (bot.status !== "ready") {
        bot.log("warn", `getChatsSafe: skipping (status="${bot.status}")`);
        throw new Error(`Bot is not ready (status: ${bot.status})`);
    }

    const mutex = getChatsMutex(bot);
    return mutex.runExclusive(async () => {
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                if (!bot.client) throw new Error("Client is not initialized");
                if (!bot.client.isReady) throw new Error("Client is not ready");
                return await bot.client.getChats();
            } catch (err) {
                bot.log("warn", `getChatsSafe error (attempt ${attempt}/${maxRetries}): ${(err as Error).message}`);
                if (attempt === maxRetries) throw err;
                await delay(3000);
            }
        }
        return [];
    });
}

export async function getContactSafe(bot: BotLike, id: string): Promise<string> {
    if (bot.contactCache.has(id)) return bot.contactCache.get(id)!;
    try {
        const contact = await bot.client!.getContactById(id);
        const name = contact.name || contact.pushname || contact.number || id.split("@")[0];
        if (bot.contactCache.size > 10_000) {
            const firstKey = bot.contactCache.keys().next().value;
            if (firstKey) bot.contactCache.delete(firstKey);
        }
        bot.contactCache.set(id, name);
        return name;
    } catch {
        return id.split("@")[0];
    }
}

module.exports = {
    getSettings,
    getReadingBotInstance,
    getAddingBotInstance,
    getChatsSafe,
    getContactSafe,
};
