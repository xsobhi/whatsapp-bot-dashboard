const fs = require("fs");
const path = require("path");
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");

const LEGACY_TELEGRAM_DIR = "/home/ubuntu/telegram-bot";
const LEGACY_SESSION_FILE = path.join(LEGACY_TELEGRAM_DIR, "telegram_session.txt");
const FALLBACK_API_ID = 2040;
const FALLBACK_API_HASH = "b18441a1ff607e10a989891a5462e627";

function getCredentials() {
    return {
        apiId: Number(process.env.TELEGRAM_API_ID || FALLBACK_API_ID),
        apiHash: process.env.TELEGRAM_API_HASH || FALLBACK_API_HASH,
    };
}

function getLegacySessionString() {
    try {
        if (fs.existsSync(LEGACY_SESSION_FILE)) {
            return fs.readFileSync(LEGACY_SESSION_FILE, "utf8").trim();
        }
    } catch (e) {}
    return "";
}

function createClient(session, apiId, apiHash) {
    return new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 5 });
}

async function tryRestoreSession(tg, savedSession, apiId, apiHash, botDoc, onReady) {
    if (!savedSession) return false;
    try {
        tg.client = createClient(savedSession, apiId, apiHash);
        await tg.client.connect();
        if (await tg.client.checkAuthorization()) {
            await onReady(tg);
            return true;
        }
    } catch (error) {
        const dupKey = String(error.message || "").includes("AUTH_KEY_DUPLICATED");
        if (dupKey) {
            tg.log("warn", "Existing Telegram session is in use elsewhere. Falling back to fresh QR login.");
            if (botDoc?.config?.get("telegramSession")) {
                botDoc.config.delete("telegramSession");
                await botDoc.save();
            }
        } else {
            tg.log("warn", `Stored Telegram session could not be reused: ${error.message}`);
        }
        try { await tg.client?.disconnect(); } catch (e) {}
        tg.client = null;
    }
    return false;
}

async function persistSession(tg, botDoc) {
    botDoc.config = botDoc.config || new Map();
    botDoc.config.set("telegramSession", tg.client.session.save());
    await botDoc.save();
    try { fs.writeFileSync(LEGACY_SESSION_FILE, tg.client.session.save()); } catch (e) {}
}

module.exports = { getCredentials, getLegacySessionString, createClient, tryRestoreSession, persistSession };
