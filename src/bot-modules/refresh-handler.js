const Bot = require("../models/Bot");
const utils = require("../utils");
const config = require("../config");
const { refreshPhoneNumber } = require("../refresh");

const SMILESIM_PREFIX = "!";

function parsePrefix(body) {
    if (body.startsWith("!!")) return { prefix: "!!", phoneStr: body.substring(2).trim() };
    if (body.startsWith("!")) return { prefix: "!", phoneStr: body.substring(1).trim() };
    return { prefix: null, phoneStr: null };
}

function extractPhone(phoneStr) {
    if (utils.extractPhone) return utils.extractPhone(phoneStr);
    return phoneStr.match(/\b0?\d{8,10}\b/)?.[0];
}

async function isAllowed(bot, msg, botDoc, settings) {
    const chat = await msg.getChat();
    const allowedGroups = (botDoc.files.refresh_groups || "")
        .split("\n").map((g) => g.trim()).filter(Boolean);

    if (chat.isGroup) return allowedGroups.includes(chat.name);
    if (settings.enable_dm_refresh) return true;
    if (allowedGroups.length === 0) return false;

    // DM allowed if user is in any allowed group
    const userId = msg.from;
    const allChats = await bot.getChatsSafe();
    return allChats.some(
        (g) => g.isGroup
            && allowedGroups.includes(g.name)
            && g.participants.some((p) => p.id._serialized === userId)
    );
}

function checkRateLimit(bot, userKey) {
    const cooldown = config.REFRESH_COOLDOWN_MS;
    if (!cooldown) return { ok: true };
    const last = bot.refreshRateLimits.get(userKey) || 0;
    const elapsed = Date.now() - last;
    if (elapsed < cooldown) {
        return { ok: false, waitSec: Math.ceil((cooldown - elapsed) / 1000) };
    }
    return { ok: true };
}

function markUsed(bot, userKey) {
    bot.refreshRateLimits.set(userKey, Date.now());
}

function buildSmileSimReply(phone, result) {
    const suffix = "| ESIM & SIM HUNTER";
    if (result.status === "SUCCESS") return `${result.message || `تم تحديث رقمك ${phone} بنجاح`} ${suffix}`;
    if (result.status === "WAIT") return `${result.message || `تم تحديث الرقم ${phone} قبل قليل، الرجاء الانتظار ثم المحاولة مرة أخرى`} ${suffix}`;
    if (result.status === "BLOCKED") return `${result.message || `تعذر تحديث الرقم ${phone} بسبب حظر/حماية الموقع. حاول لاحقاً`} ${suffix}`;
    if (result.status === "HTTP_ERROR") return `تعذر تحديث الرقم ${phone} بسبب خطأ في الاتصال (${result.http_status}) ${suffix}`;
    return `تعذر التأكد من نتيجة تحديث الرقم ${phone}. حاول لاحقاً ${suffix}`;
}

async function handleSmileSim(bot, msg, phone) {
    const result = await refreshPhoneNumber(phone, config.SMILESIM_BASE_URL);
    bot.log("info", `📊 SmileSIM Response: ${JSON.stringify(result)}`);
    await msg.reply(buildSmileSimReply(phone, result));
}

async function handleService(bot, msg, phone, prefix) {
    const result = await bot.refreshNumberWithService(phone, prefix);
    const suffix = "| ESIM & SIM HUNTER";
    if (result.success === null) {
        bot.log("warn", `No refresh service configured for prefix '${prefix}'`);
        await msg.reply(`❌ لم يتم تكوين خدمة تحديث للبادئة '${prefix}' ${suffix}`);
        return;
    }
    const mark = result.success === true ? "✅" : "❌";
    await msg.reply(`${mark} ${result.message} ${suffix}`);
}

async function handleRefreshMessage(bot, msg) {
    try {
        if (!msg.body || !msg.body.trim()) return;
        const { prefix, phoneStr } = parsePrefix(msg.body.trim());
        if (!prefix) return;

        const phone = extractPhone(phoneStr);
        if (!phone) return;

        const [settings, botDoc] = await Promise.all([
            bot.getSettings(),
            Bot.findOne({ platformId: bot.id }),
        ]);
        if (!botDoc) return;
        if (!(await isAllowed(bot, msg, botDoc, settings))) return;

        const userKey = msg.author || msg.from;
        const rl = checkRateLimit(bot, userKey);
        if (!rl.ok) {
            bot.log("info", `🚫 Refresh rate-limit hit for ${userKey} (wait ${rl.waitSec}s)`);
            await msg.reply(`⏳ يرجى الانتظار ${rl.waitSec} ثانية قبل المحاولة مرة أخرى | ESIM & SIM HUNTER`);
            return;
        }
        markUsed(bot, userKey);

        bot.log("info", `🔄 Refresh '${prefix}' for ${phone} from ${userKey}`);
        if (prefix === SMILESIM_PREFIX) await handleSmileSim(bot, msg, phone);
        else await handleService(bot, msg, phone, prefix);
    } catch (err) {
        bot.log("error", "Refresh Message Error: " + err.message);
    }
}

module.exports = { handleRefreshMessage };
