const path = require("path");
const { WhatsAppClient } = require("./whatsapp-client");
const config = require("./config");
const logger = require("./logger");

const Bot = require("./models/Bot");

const helpers = require("./bot-modules/helpers");
const migration = require("./bot-modules/migration");
const broadcast = require("./bot-modules/broadcast");
const refresh = require("./bot-modules/refresh");
const events = require("./bot-modules/events");
const backup = require("./bot-modules/backup");
const heartbeat = require("./bot-modules/heartbeat");
const members = require("./bot-modules/members");
const exclusions = require("./bot-modules/exclusions");
const refreshServices = require("./bot-modules/refresh-services");
const alerts = require("./alerts");

const AUTH_ROOT = "bots_auth_baileys";

class BotInstance {
    constructor(botData, io) {
        this.id = botData.platformId;
        this._mongoId = botData._id;
        this.userId = botData.userId;
        this.name = botData.name;
        this.platform = botData.platform || "whatsapp";
        this.io = io;
        this.client = null;
        this.lastQrCode = null;
        this.status = "disconnected";
        this.isRestarting = false;
        // Restore persisted state so a process restart doesn't reset the
        // backoff counter or un-quarantine a bad bot.
        this.restartCount = botData.restartCount || 0;
        this.quarantinedAt = botData.quarantinedAt || null;
        this.isGettingChats = false;
        this.contactCache = new Map();
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
        this.heartbeatTasks = [];
    }

    init() {
        this.log("info", "Initializing...");
        if (this.quarantinedAt) {
            this.log("warn", `Bot was quarantined at ${this.quarantinedAt.toISOString()}; staying offline until reset.`);
            this.updateStatus("quarantined");
            return;
        }
        this.initializeClient();
    }

    async initializeClient() {
        if (this.isRestarting) return;
        try {
            const authDir = this.getSessionDir();
            this.log("info", `Starting Baileys client (auth: ${authDir})...`);
            this.client = new WhatsAppClient({
                authDir,
                browserName: this.name || "WhatsApp Bot",
                sendMinIntervalMs: config.SEND_MIN_INTERVAL_MS,
            });
            events.setupEvents(this);
            await this.client.initialize();
        } catch (err) {
            this.log("error", "Setup Error: " + err.message);
            setTimeout(() => this.initializeClient(), 5000);
        }
    }

    async restartClient({ wipeAuth = false } = {}) {
        if (this.status === "quarantined") {
            this.log("warn", "Restart suppressed: bot is quarantined. Use unquarantine() to reset.");
            return;
        }
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.log("warn", `🔄 Restarting Client${wipeAuth ? " (wiping auth)" : ""}...`);
        this.updateStatus("restarting");

        try {
            if (this.client) {
                if (wipeAuth) await this.client.logout();
                else await this.client.destroy();
            }
        } catch (err) {
            this.log("error", "Destroy Error: " + err.message);
        }
        this.client = null;
        this.lastQrCode = null;

        this.restartCount = (this.restartCount || 0) + 1;
        Bot.updateOne({ platformId: this.id }, { restartCount: this.restartCount }).exec();
        if (this.restartCount > config.MAX_RESTART_ATTEMPTS) {
            this.log("error", `❌ Restart attempts exceeded ${config.MAX_RESTART_ATTEMPTS}. Quarantining bot.`);
            this.isRestarting = false;
            this.quarantinedAt = new Date();
            Bot.updateOne({ platformId: this.id }, { quarantinedAt: this.quarantinedAt }).exec();
            this.updateStatus("quarantined");
            alerts.notify("critical", `Bot quarantined: ${this.name}`, {
                botId: this.id,
                restartCount: this.restartCount,
            });
            return;
        }
        const delay = Math.min(10000 * Math.pow(1.5, Math.max(0, this.restartCount - 1)), 120000);
        this.log("info", `Scheduling restart in ${delay}ms (attempt ${this.restartCount}/${config.MAX_RESTART_ATTEMPTS})`);
        setTimeout(() => {
            this.isRestarting = false;
            this.initializeClient();
        }, delay);
    }

    unquarantine() {
        if (this.status !== "quarantined") return false;
        this.log("info", "Un-quarantining and reinitializing...");
        this.restartCount = 0;
        this.quarantinedAt = null;
        this.isRestarting = false;
        Bot.updateOne({ platformId: this.id }, { restartCount: 0, quarantinedAt: null }).exec();
        this.updateStatus("disconnected");
        this.initializeClient();
        return true;
    }

    updateStatus(status, qr = null) {
        // Only log meaningful state changes — skip the noisy loading/disconnected
        // cycle that occurs every time WhatsApp regenerates a QR while waiting
        // to be scanned. Errors, ready, quarantined, authenticated still log.
        const QUIET = new Set(["loading", "disconnected"]);
        if (this.status !== status && !(QUIET.has(this.status) && QUIET.has(status))) {
            this.log("info", `Status: ${status}${qr ? " (QR ready)" : ""}`);
        }
        this.status = status;
        this.lastQrCode = qr;
        Bot.updateOne({ platformId: this.id }, { status }).exec();
        if (this.io) this.io.to(`bot_${this.id}`).emit("status", { botId: this.id, status: this.status, qr: this.lastQrCode });
    }

    log(type, message) {
        logger[type](`[${this.name}] ${message}`);
        if (this.io) this.io.to(`bot_${this.id}`).emit("log", { time: new Date().toLocaleTimeString(), type, message: `[${this.name}] ${message}` });
    }

    getSessionDir() {
        return path.join(process.cwd(), AUTH_ROOT, this.id);
    }

    stopTasks() {
        this.log("info", "Cleaning up all existing tasks...");
        for (const tasks of [this.broadcastTasks, this.migrationTasks, this.backupTasks, this.heartbeatTasks]) {
            if (tasks) tasks.forEach((t) => { try { t.stop(); } catch (e) {} });
        }
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
        this.heartbeatTasks = [];
    }

    // --- Thin wrappers around modular functions ---
    async getSettings() { return helpers.getSettings(this); }
    async getReadingBotInstance() { return helpers.getReadingBotInstance(this); }
    async getAddingBotInstance() { return helpers.getAddingBotInstance(this); }
    async getChatsSafe() { return helpers.getChatsSafe(this); }
    async getContactSafe(id) { return helpers.getContactSafe(this, id); }
    async setupBroadcastCron() { return broadcast.setupBroadcastCron(this); }
    async broadcastToGroups(groupNames, content) { return broadcast.broadcastToGroups(this, groupNames, content); }
    async setupMigrationCron() { return migration.setupMigrationCron(this); }
    async processDailyMigration() { return migration.processDailyMigration(this); }
    async refreshNumberWithService(phone, prefix) { return refresh.refreshNumberWithService(this, phone, prefix); }
    async initializeDefaultRefreshServices() { return refresh.initializeDefaultRefreshServices(this); }
    async performBackup() { return backup.performBackup(this); }
    async setupBackupCron() { return backup.setupBackupCron(this); }
    setupHeartbeatCron() { return heartbeat.setupHeartbeatCron(this); }
    async getGroups() { return members.getGroups(this); }
    async getMemberInfo(number) { return members.getMemberInfo(this, number); }
    async getAllGroupMembers() { return members.getAllGroupMembers(this); }
    async addExcludedMember(number, name) { return exclusions.addExcludedMember(this, number, name); }
    async getExclusionKeywords() { return exclusions.getExclusionKeywords(this); }
    async addExclusionKeyword(keyword) { return exclusions.addExclusionKeyword(this, keyword); }
    async removeExclusionKeyword(keyword) { return exclusions.removeExclusionKeyword(this, keyword); }
    async getRefreshServices() { return refreshServices.getRefreshServices(this); }
    async addRefreshService(name, prefix, url, phoneField, method, successKeyword, headers, enabled) {
        return refreshServices.addRefreshService(this, name, prefix, url, phoneField, method, successKeyword, headers, enabled);
    }
    async updateRefreshService(serviceId, updates) { return refreshServices.updateRefreshService(this, serviceId, updates); }
    async deleteRefreshService(serviceId) { return refreshServices.deleteRefreshService(this, serviceId); }
}

module.exports = BotInstance;
