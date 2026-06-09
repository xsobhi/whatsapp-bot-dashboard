const { Mutex, withTimeout } = require("async-mutex");
const Bot = require("../models/Bot");
const User = require("../models/User");
const utils = require("../utils");

async function getSettings(bot) {
    try {
        const user = await User.findById(bot.userId);
        const userSettings = user?.settings || {};

        const botDoc = await Bot.findOne({ platformId: bot.id });
        const botConfig = {};
        if (botDoc && botDoc.config) {
            botDoc.config.forEach((value, key) => {
                if (value === "true") botConfig[key] = true;
                else if (value === "false") botConfig[key] = false;
                else if (!isNaN(value) && value.trim() !== "") botConfig[key] = Number(value);
                else botConfig[key] = value;
            });
        }

        return { ...userSettings, ...botConfig };
    } catch (e) {
        return {};
    }
}

function isClientReady(bot) {
    return !!(bot && bot.client && bot.client.isReady && bot.status === "ready");
}

async function pickPeerBot(bot, peerId, label) {
    if (!peerId || peerId === bot.id) {
        bot.log("info", `No separate ${label} bot configured (or self), using self (${bot.name})`);
        return bot;
    }
    try {
        const botManager = global.botManager;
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
        bot.log("warn", `Error selecting ${label} bot: ${e.message}, using self`);
        return bot;
    }
}

async function getReadingBotInstance(bot) {
    const settings = await bot.getSettings();
    if (!settings.enable_separate_read_bot) {
        bot.log("info", `Separate read bot disabled, using self (${bot.name})`);
        return bot;
    }
    return pickPeerBot(bot, settings.reading_bot_id, "reading");
}

async function getAddingBotInstance(bot) {
    const settings = await bot.getSettings();
    return pickPeerBot(bot, settings.adding_bot_id, "adding");
}

function getChatsMutex(bot) {
    if (!bot._chatsMutex) {
        // 90 second timeout — if a holder dies, the lock auto-releases with a
        // rejected acquire so callers don't deadlock forever.
        bot._chatsMutex = withTimeout(new Mutex(), 90_000, new Error("getChatsSafe mutex timeout"));
    }
    return bot._chatsMutex;
}

async function getChatsSafe(bot) {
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
                bot.log("warn", `getChatsSafe error (attempt ${attempt}/${maxRetries}): ${err.message}`);
                if (attempt === maxRetries) throw err;
                await utils.delay(3000);
            }
        }
    });
}

async function getContactSafe(bot, id) {
    if (bot.contactCache.has(id)) return bot.contactCache.get(id);
    try {
        const contact = await bot.client.getContactById(id);
        const name = contact.name || contact.pushname || contact.number || id.split("@")[0];
        // Cap contact cache at 10k entries to prevent unbounded growth.
        if (bot.contactCache.size > 10_000) {
            const firstKey = bot.contactCache.keys().next().value;
            bot.contactCache.delete(firstKey);
        }
        bot.contactCache.set(id, name);
        return name;
    } catch (e) {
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
