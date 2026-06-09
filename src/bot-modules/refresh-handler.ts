import Bot from "../models/Bot";
import config from "../config";
import { extractPhone as extractPhoneUtil } from "../utils";
import { refreshPhoneNumber, type RefreshResult } from "../refresh";
import type { BotLike } from "../types/bot";

const SMILESIM_PREFIX = "!";

interface IncomingMsg {
    body: string;
    from: string;
    author?: string;
    getChat: () => Promise<{ isGroup: boolean; name: string }>;
    reply: (text: string) => Promise<void>;
}

function parsePrefix(body: string): { prefix: string | null; phoneStr: string | null } {
    if (body.startsWith("!!")) return { prefix: "!!", phoneStr: body.substring(2).trim() };
    if (body.startsWith("!")) return { prefix: "!", phoneStr: body.substring(1).trim() };
    return { prefix: null, phoneStr: null };
}

function extractPhone(phoneStr: string): string | undefined {
    return extractPhoneUtil(phoneStr) || phoneStr.match(/\b0?\d{8,10}\b/)?.[0];
}

async function isAllowed(bot: BotLike, msg: IncomingMsg, botDoc: { files: { refresh_groups?: string } }, settings: Record<string, unknown>): Promise<boolean> {
    const chat = await msg.getChat();
    const allowedGroups = (botDoc.files.refresh_groups || "")
        .split("\n").map((g) => g.trim()).filter(Boolean);

    if (chat.isGroup) return allowedGroups.includes(chat.name);
    if (settings.enable_dm_refresh) return true;
    if (allowedGroups.length === 0) return false;

    const userId = msg.from;
    const allChats = (await bot.getChatsSafe()) as { isGroup: boolean; name: string; participants: { id: { _serialized: string } }[] }[];
    return allChats.some(
        (g) => g.isGroup
            && allowedGroups.includes(g.name)
            && g.participants.some((p) => p.id._serialized === userId),
    );
}

function checkRateLimit(bot: BotLike, userKey: string): { ok: boolean; waitSec?: number } {
    const cooldown = config.REFRESH_COOLDOWN_MS;
    if (!cooldown) return { ok: true };
    const last = bot.refreshRateLimits?.get(userKey) || 0;
    const elapsed = Date.now() - last;
    if (elapsed < cooldown) return { ok: false, waitSec: Math.ceil((cooldown - elapsed) / 1000) };
    return { ok: true };
}

function markUsed(bot: BotLike, userKey: string): void {
    bot.refreshRateLimits?.set(userKey, Date.now());
}

function buildSmileSimReply(phone: string, result: RefreshResult): string {
    const suffix = "| ESIM & SIM HUNTER";
    if (result.status === "SUCCESS") return `${result.message || `تم تحديث رقمك ${phone} بنجاح`} ${suffix}`;
    if (result.status === "WAIT") return `${result.message || `تم تحديث الرقم ${phone} قبل قليل، الرجاء الانتظار ثم المحاولة مرة أخرى`} ${suffix}`;
    if (result.status === "BLOCKED") return `${result.message || `تعذر تحديث الرقم ${phone} بسبب حظر/حماية الموقع. حاول لاحقاً`} ${suffix}`;
    if (result.status === "HTTP_ERROR") return `تعذر تحديث الرقم ${phone} بسبب خطأ في الاتصال (${result.http_status}) ${suffix}`;
    return `تعذر التأكد من نتيجة تحديث الرقم ${phone}. حاول لاحقاً ${suffix}`;
}

async function handleSmileSim(bot: BotLike, msg: IncomingMsg, phone: string): Promise<void> {
    const result = await refreshPhoneNumber(phone, config.SMILESIM_BASE_URL);
    bot.log("info", `📊 SmileSIM Response: ${JSON.stringify(result)}`);
    await msg.reply(buildSmileSimReply(phone, result));
}

async function handleService(bot: BotLike, msg: IncomingMsg, phone: string, prefix: string): Promise<void> {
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

export async function handleRefreshMessage(bot: BotLike, msg: IncomingMsg): Promise<void> {
    try {
        if (!msg.body || !msg.body.trim()) return;
        const { prefix, phoneStr } = parsePrefix(msg.body.trim());
        if (!prefix || !phoneStr) return;

        const phone = extractPhone(phoneStr);
        if (!phone) return;

        const [settings, botDoc] = await Promise.all([
            bot.getSettings(),
            Bot.findOne({ platformId: bot.id }),
        ]);
        if (!botDoc) return;
        if (!(await isAllowed(bot, msg, botDoc as unknown as { files: { refresh_groups?: string } }, settings))) return;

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
        bot.log("error", "Refresh Message Error: " + (err as Error).message);
    }
}

module.exports = { handleRefreshMessage };
