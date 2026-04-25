const QRCode = require("qrcode");
const Bot = require("../models/Bot");
const utils = require("../utils");
const { refreshPhoneNumber } = require("../refresh");

function setupEvents(bot) {
    bot.client.on("qr", async (qr) => {
        try {
            const url = await QRCode.toDataURL(qr);
            bot.updateStatus("disconnected", url);
        } catch (err) { bot.log("error", "QR Error: " + err.message); }
    });
    
    // Refresh Feature Message Handler
    bot.refreshRateLimits = new Map();
    
    bot.client.on("message", async (msg) => {
        try {
            if (!msg.body || !msg.body.trim()) return;
            
            const body = msg.body.trim();
            
            // Check for refresh command prefixes (!, !!)
            let prefix = null;
            let phoneStr = null;
            
            if (body.startsWith("!!")) {
                prefix = "!!";
                phoneStr = body.substring(2).trim();
            } else if (body.startsWith("!")) {
                prefix = "!";
                phoneStr = body.substring(1).trim();
            } else {
                return; // Not a refresh command
            }
            
            // Extract phone number
            const phone = utils.extractPhone ? utils.extractPhone(phoneStr) : phoneStr.match(/\b0?\d{8,10}\b/)?.[0];
            if (!phone) return;

            const settings = await bot.getSettings();
            const botDoc = await Bot.findOne({ platformId: bot.id });
            if (!botDoc) return;

            const chat = await msg.getChat();
            let isAllowed = false;

            const allowedGroups = botDoc.files.refresh_groups ? botDoc.files.refresh_groups.split('\n').map(g => g.trim()).filter(Boolean) : [];

            if (chat.isGroup) {
                if (allowedGroups.includes(chat.name)) {
                    isAllowed = true;
                }
            } else {
                // It's a DM
                if (settings.enable_dm_refresh) {
                    isAllowed = true;
                } else if (allowedGroups.length > 0) {
                    // Check if the user is in any of the allowed groups
                    const userContactId = msg.from;
                    const allChats = await bot.getChatsSafe();
                    for (const gChat of allChats) {
                        if (gChat.isGroup && allowedGroups.includes(gChat.name)) {
                            const isMember = gChat.participants.some(p => p.id._serialized === userContactId);
                            if (isMember) {
                                isAllowed = true;
                                break;
                            }
                        }
                    }
                }
            }

            if (!isAllowed) return;

            // Get user ID for logging
            const fromId = msg.from;

            // Try to use the new refresh service system
            bot.log("info", `🔄 Refresh triggered with prefix '${prefix}': ${phone} requested by ${fromId}`);
            
            // For SmileSIM, use the legacy detailed response format
            if (prefix === '!') {
                const baseUrl = process.env.BASE_URL || "https://rn.smilesim.net/";
                const result = await refreshPhoneNumber(phone, baseUrl);
                bot.log("info", `📊 SmileSIM Response: ${JSON.stringify(result)}`);
                
                let reply;
                if (result.status === "SUCCESS") {
                    reply = `${result.message || `تم تحديث رقمك ${phone} بنجاح`} | ESIM & SIM HUNTER`;
                } else if (result.status === "WAIT") {
                    reply = `${result.message || `تم تحديث الرقم ${phone} قبل قليل، الرجاء الانتظار ثم المحاولة مرة أخرى`} | ESIM & SIM HUNTER`;
                } else if (result.status === "BLOCKED") {
                    reply = `${result.message || `تعذر تحديث الرقم ${phone} بسبب حظر/حماية الموقع. حاول لاحقاً`} | ESIM & SIM HUNTER`;
                } else if (result.status === "HTTP_ERROR") {
                    reply = `تعذر تحديث الرقم ${phone} بسبب خطأ في الاتصال (${result.http_status}) | ESIM & SIM HUNTER`;
                } else {
                    reply = `تعذر التأكد من نتيجة تحديث الرقم ${phone}. حاول لاحقاً | ESIM & SIM HUNTER`;
                }
                await msg.reply(reply);
            } else {
                // For other services, use the generic service handler
                const result = await bot.refreshNumberWithService(phone, prefix);
                
                if (result.success === null) {
                    // No service configured for this prefix
                    bot.log("warn", `No refresh service configured for prefix '${prefix}'`);
                    await msg.reply(`❌ لم يتم تكوين خدمة تحديث للبادئة '${prefix}' | ESIM & SIM HUNTER`);
                } else if (result.success === true) {
                    await msg.reply(`✅ ${result.message} | ESIM & SIM HUNTER`);
                } else {
                    await msg.reply(`❌ ${result.message} | ESIM & SIM HUNTER`);
                }
            }

        } catch (err) {
            bot.log("error", "Refresh Message Error: " + err.message);
        }
    });

    bot.client.on("loading_screen", (percent, message) => {
        if (bot.status !== "authenticated" && bot.status !== "ready") {
            bot.updateStatus("loading");
        } else {
            bot.log("info", `Loading screen ignored (already ${bot.status}): ${percent}%`);
        }
    });
    
    bot.client.on("authenticated", () => {
        bot.updateStatus("authenticated");
        bot.restartCount = 0; // Reset on successful auth
    });
    
    bot.client.on("ready", () => {
        if (bot.authTimeout) clearTimeout(bot.authTimeout);
        bot.log("success", "Ready!");
        bot.updateStatus("ready");
        bot.restartCount = 0; // Reset on successful ready
        bot.initializeDefaultRefreshServices();
        setTimeout(() => {
            bot.stopTasks();
            bot.setupBroadcastCron();
            bot.setupMigrationCron();
            bot.setupBackupCron();
        }, 5000);
    });
    
    bot.client.on("disconnected", (reason) => {
        bot.log("warn", `Disconnected: ${reason}`);
        bot.restartClient();
    });
}

module.exports = {
    setupEvents
};
