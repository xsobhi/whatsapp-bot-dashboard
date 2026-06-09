const QRCode = require("qrcode");
const Bot = require("../models/Bot");
const User = require("../models/User");
const logger = require("../logger");

const session = require("./session");
const broadcast = require("./broadcast");
const migration = require("./migration");
const members = require("./members");

class TelegramBotInstance {
    constructor(botData, io) {
        this.id = botData.platformId;
        this._mongoId = botData._id;
        this.userId = botData.userId;
        this.name = botData.name;
        this.platform = "telegram";
        this.io = io;
        this.client = null;
        this.lastQrCode = null;
        this.status = "disconnected";
        this.isRestarting = false;
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
    }

    init() {
        this.log("info", "Initializing Telegram session...");
        this.initializeClient().catch((err) => {
            this.log("error", `Telegram init failed: ${err.message}`);
            this.updateStatus("error");
        });
    }

    async initializeClient() {
        const { apiId, apiHash } = session.getCredentials();
        if (!apiId || !apiHash) {
            this.log("error", "Missing TELEGRAM_API_ID or TELEGRAM_API_HASH for Telegram QR login.");
            this.updateStatus("error");
            return;
        }

        const botDoc = await Bot.findOne({ platformId: this.id });
        const saved = botDoc?.config?.get("telegramSession") || session.getLegacySessionString();
        const twoFactor = botDoc?.config?.get("telegramPassword") || "";

        const restored = await session.tryRestoreSession(this, saved, apiId, apiHash, botDoc, (tg) => tg.onReady());
        if (restored) return;

        this.updateStatus("disconnected");
        this.log("info", "Waiting for Telegram QR scan...");
        this.client = session.createClient("", apiId, apiHash);
        await this.client.connect();

        await this.client.signInUserWithQrCode({ apiId, apiHash }, {
            qrCode: async ({ token }) => {
                const loginUrl = `tg://login?token=${Buffer.from(token).toString("base64")}`;
                const qr = await QRCode.toDataURL(loginUrl);
                this.updateStatus("disconnected", qr);
            },
            password: async () => {
                if (!twoFactor) throw new Error("Telegram account requires 2FA password. Save telegramPassword in bot config first.");
                return twoFactor;
            },
            onError: async (err) => {
                this.log("warn", `Telegram auth error: ${err.message}`);
                return false;
            },
        });

        await session.persistSession(this, botDoc);
        await this.onReady();
    }

    async onReady() {
        const me = await this.client.getMe();
        this.log("success", `Telegram connected as ${me.username || me.firstName || me.id}`);
        this.updateStatus("ready");
        this.stopTasks();
        await this.setupBroadcastCron();
        await this.setupMigrationCron();
    }

    async restartClient() {
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.updateStatus("restarting");
        this.stopTasks();
        try { await this.client?.disconnect(); } catch (e) { this.log("error", `Telegram disconnect failed: ${e.message}`); }
        this.client = null;
        this.lastQrCode = null;
        try { await this.initializeClient(); } finally { this.isRestarting = false; }
    }

    stopTasks() {
        for (const tasks of [this.broadcastTasks, this.migrationTasks, this.backupTasks]) {
            tasks.forEach((t) => { try { t.stop(); } catch (e) {} });
        }
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
    }

    async getSettings() {
        try {
            const user = await User.findById(this.userId);
            return user?.settings || {};
        } catch (e) {
            return {};
        }
    }

    // --- Wrappers around modular functions ---
    async setupBroadcastCron() { return broadcast.setupBroadcastCron(this); }
    async broadcastToGroups(groupNames, content) { return broadcast.broadcastToGroups(this, groupNames, content); }
    async setupMigrationCron() { return migration.setupMigrationCron(this); }
    async processDailyMigration() { return migration.processDailyMigration(this); }
    async getGroups() { return members.getGroups(this); }
    async getAllGroupMembers() { return members.getAllGroupMembers(this); }
    async getMemberInfo(number) { return members.getMemberInfo(this, number); }
    async addExcludedMember(number, name) { return members.addExcludedMember(this, number, name); }

    async performBackup() {
        return { error: "Telegram backup is not implemented yet." };
    }

    updateStatus(status, qr = null) {
        this.status = status;
        this.lastQrCode = qr;
        Bot.updateOne({ platformId: this.id }, { status }).exec();
        if (this.io) this.io.to(`bot_${this.id}`).emit("status", { botId: this.id, status: this.status, qr: this.lastQrCode });
    }

    log(type, message) {
        logger[type](`[${this.name}] ${message}`);
        if (this.io) this.io.to(`bot_${this.id}`).emit("log", { time: new Date().toLocaleTimeString(), type, message: `[${this.name}] ${message}` });
    }
}

module.exports = TelegramBotInstance;
