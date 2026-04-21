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
            botDoc.config.forEach((value, key) => {
                // Convert string values back to appropriate types if needed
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
    
    // Guard: Don't even try if we aren't ready
    if (bot.status !== 'ready') {
        bot.log("warn", `getChatsSafe: Skipping because bot status is "${bot.status}"`);
        throw new Error(`Bot is not ready (status: ${bot.status})`);
    }

    // Locking mechanism: if another request is already fetching, wait for it
    const maxWaitLock = 60; // 60 seconds wait for lock
    let waited = 0;
    while (bot.isGettingChats && waited < maxWaitLock) {
        await utils.delay(1000);
        waited++;
    }
    
    bot.isGettingChats = true;

    try {
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                if (!bot) {
                    console.error("getChatsSafe: bot instance is undefined!");
                    throw new Error("Bot instance is undefined");
                }

                if (!bot.client) {
                    bot.log("warn", `getChatsSafe: Client is not initialized (attempt ${attempt}/${maxRetries})`);
                    console.log("DEBUG BOT OBJECT:", { id: bot.id, name: bot.name, hasClient: !!bot.client, clientType: typeof bot.client });
                    throw new Error("Client is not initialized");
                }
                
                // Absolute check for client existence before calling method
                const client = bot.client;
                if (!client) {
                    throw new Error("Client became undefined unexpectedly");
                }

                if (!client.pupPage) {
                    bot.log("warn", `getChatsSafe: Puppeteer is not ready (attempt ${attempt}/${maxRetries})`);
                    throw new Error("Puppeteer is not ready");
                }
                
                // Wait for WWebJS to be injected if needed
                try {
                    await client.pupPage.waitForFunction(() => window.WWebJS !== undefined, { timeout: 15000 }); // Increased timeout
                } catch (e) {
                    bot.log("warn", `getChatsSafe: WWebJS not found in page after 15s (attempt ${attempt}/${maxRetries})`);
                    throw new Error("WWebJS is not defined in the browser context");
                }

                bot.log("info", `getChatsSafe: Calling client.getChats() (attempt ${attempt}/${maxRetries}) - Client State: ${client.pupPage ? 'PupReady' : 'PupNull'}`);
                try {
                    return await client.getChats();
                } catch (innerErr) {
                    bot.log("error", `getChatsSafe: client.getChats() THREW: ${innerErr.message}`);
                    throw innerErr;
                }
            } catch (err) {
                bot.log("warn", `getChatsSafe error (attempt ${attempt}/${maxRetries}): ${err.message}`);
                
                // Detect browser-side crashes, timeouts, or injection failures (WWebJS undefined)
                const isCriticalBrowserError = err.message && (
                    err.message.includes("detached") || 
                    err.message.includes("closed") || 
                    err.message.includes("timeout") ||
                    err.message.includes("WWebJS is not defined")
                );

                // If critical error or injection failure, we must restart
                if (isCriticalBrowserError) {
                    bot.log("error", `getChatsSafe: CRITICAL browser/injection issue detected: ${err.message}. Triggering full restart...`);
                    bot.restartClient();
                    throw new Error("Puppeteer critical failure: " + err.message);
                }                
                if (attempt === maxRetries) throw err;
                await utils.delay(5000); // Increased delay between retries
            }
        }
    } finally {
        bot.isGettingChats = false; // Always release the lock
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
