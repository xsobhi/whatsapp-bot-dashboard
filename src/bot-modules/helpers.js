const Bot = require("../models/Bot");
const User = require("../models/User");
const config = require("../config");

async function getSettings(bot) {
    try {
        const user = await User.findById(bot.userId);
        const userSettings = user?.settings || {};
        
        // Merge with bot-specific config from the Bot model
        const botDoc = await Bot.findOne({ platformId: bot.id });
        const botConfig = {};
        if (botDoc && botDoc.config) {
            for (let [key, value] of botDoc.config) {
                // Convert string values back to appropriate types if needed
                if (value === "true") botConfig[key] = true;
                else if (value === "false") botConfig[key] = false;
                else if (!isNaN(value) && value.trim() !== "") botConfig[key] = Number(value);
                else botConfig[key] = value;
            }
        }

        return { ...userSettings, ...botConfig };
    } catch (e) { 
        return {}; 
    }
}

async function getReadingBotInstance(bot) {
    const settings = await bot.getSettings();
    
    if (!settings.enable_separate_read_bot) {
        bot.log("info", `Separate read bot disabled, using self (${bot.name}) for reading`);
        return bot;
    }

    const readingBotId = settings.reading_bot_id;
    if (!readingBotId) {
        bot.log("warn", "Separate read bot enabled but no reading bot configured, using self");
        return bot;
    }

    try {
        const botManager = global.botManager;
        let readingBot = botManager?.getBot(readingBotId) || botManager?.getBotByName(readingBotId);
        
        if (!readingBot) {
            bot.log("warn", `Reading bot "${readingBotId}" not found in manager (by ID or name), using self`);
            return bot;
        }

        if (readingBot.status !== 'ready' || !readingBot.client || !readingBot.client.pupPage) {
            bot.log("warn", `Reading bot "${readingBot.name}" is not ready (status: ${readingBot.status}), using self`);
            return bot;
        }

        bot.log("info", `Successfully selected reading bot: ${readingBot.name}`);
        return readingBot;
    } catch (e) {
        bot.log("warn", `Error getting reading bot: ${e.message}, using self`);
        return bot;
    }
}

async function getAddingBotInstance(bot) {
    const settings = await bot.getSettings();
    
    const addingBotId = settings.adding_bot_id;
    if (!addingBotId || addingBotId === bot.id) {
        bot.log("info", `No separate adding bot configured (or set to self), using self (${bot.name}) for adding`);
        return bot;
    }

    try {
        const botManager = global.botManager;
        let addingBot = botManager?.getBot(addingBotId) || botManager?.getBotByName(addingBotId);
        
        if (!addingBot) {
            bot.log("warn", `Adding bot "${addingBotId}" not found in manager (by ID or name), using self`);
            return bot;
        }

        if (addingBot.status !== 'ready' || !addingBot.client || !addingBot.client.pupPage) {
            bot.log("warn", `Adding bot "${addingBot.name}" is not ready (status: ${addingBot.status}), using self`);
            return bot;
        }

        bot.log("info", `Successfully selected adding bot: ${addingBot.name}`);
        return addingBot;
    } catch (e) {
        bot.log("warn", `Error getting adding bot: ${e.message}, using self`);
        return bot;
    }
}

async function getChatsSafe(bot) {
    const utils = require("../utils");
    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            if (!bot.client) {
                bot.log("warn", `getChatsSafe: Client is not initialized (attempt ${attempt}/${maxRetries})`);
                throw new Error("Client is not initialized");
            }
            if (!bot.client.pupPage) {
                bot.log("warn", `getChatsSafe: Puppeteer is not ready (attempt ${attempt}/${maxRetries})`);
                throw new Error("Puppeteer is not ready");
            }
            return await bot.client.getChats();
        } catch (err) {
            bot.log("warn", `getChatsSafe error (attempt ${attempt}/${maxRetries}): ${err.message}`);
            if (err.message.includes("detached") || err.message.includes("closed")) {
                bot.restartClient();
                throw new Error("Puppeteer crashed");
            }
            if (attempt === maxRetries) throw err;
            await utils.delay(2000);
        }
    }
}

async function getContactSafe(bot, id) {
    if (bot.contactCache.has(id)) return bot.contactCache.get(id);
    try {
        const contact = await bot.client.getContactById(id);
        const name = contact.name || contact.pushname || id.split("@")[0];
        bot.contactCache.set(id, name);
        return name;
    } catch (e) { return id.split("@")[0]; }
}

module.exports = {
    getSettings,
    getReadingBotInstance,
    getAddingBotInstance,
    getChatsSafe,
    getContactSafe
};
