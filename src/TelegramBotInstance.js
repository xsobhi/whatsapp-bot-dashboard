const fs = require("fs");
const path = require("path");
const cron = require("node-cron");
const QRCode = require("qrcode");
const { Api, TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const Bot = require("./models/Bot");
const Schedule = require("./models/Schedule");
const ExcludedMember = require("./models/ExcludedMember");
const MigrationState = require("./models/MigrationState");
const MigrationHistory = require("./models/MigrationHistory");
const config = require("./config");
const logger = require("./logger");
const utils = require("./utils");

const LEGACY_TELEGRAM_DIR = "/home/ubuntu/telegram-bot";
const LEGACY_SESSION_FILE = path.join(LEGACY_TELEGRAM_DIR, "telegram_session.txt");
const FALLBACK_API_ID = 2040;
const FALLBACK_API_HASH = "b18441a1ff607e10a989891a5462e627";

function getTelegramApiCredentials() {
    return {
        apiId: Number(process.env.TELEGRAM_API_ID || FALLBACK_API_ID),
        apiHash: process.env.TELEGRAM_API_HASH || FALLBACK_API_HASH
    };
}

function getLegacySessionString() {
    try {
        if (fs.existsSync(LEGACY_SESSION_FILE)) {
            return fs.readFileSync(LEGACY_SESSION_FILE, "utf8").trim();
        }
    } catch (error) {}

    return "";
}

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
        this.initializeClient().catch((error) => {
            this.log("error", `Telegram init failed: ${error.message}`);
            this.updateStatus("error");
        });
    }

    async initializeClient() {
        const { apiId, apiHash } = getTelegramApiCredentials();

        if (!apiId || !apiHash) {
            this.log("error", "Missing TELEGRAM_API_ID or TELEGRAM_API_HASH for Telegram QR login.");
            this.updateStatus("error");
            return;
        }

        const botDoc = await Bot.findOne({ platformId: this.id });
        const savedSession = botDoc?.config?.get("telegramSession") || getLegacySessionString();
        const twoFactorPassword = botDoc?.config?.get("telegramPassword") || "";

        const restored = await this.tryRestoreSession(savedSession, apiId, apiHash, botDoc);
        if (restored) return;

        this.updateStatus("disconnected");
        this.log("info", "Waiting for Telegram QR scan...");
        this.client = this.createClient("", apiId, apiHash);
        await this.client.connect();

        await this.client.signInUserWithQrCode(
            { apiId, apiHash },
            {
                qrCode: async ({ token }) => {
                    const loginUrl = `tg://login?token=${Buffer.from(token).toString("base64")}`;
                    const qr = await QRCode.toDataURL(loginUrl);
                    this.updateStatus("disconnected", qr);
                },
                password: async () => {
                    if (!twoFactorPassword) {
                        throw new Error("Telegram account requires 2FA password. Save telegramPassword in bot config first.");
                    }
                    return twoFactorPassword;
                },
                onError: async (error) => {
                    this.log("warn", `Telegram auth error: ${error.message}`);
                    return false;
                }
            }
        );

        await this.persistSession(botDoc);
        await this.onReady();
    }

    createClient(session, apiId, apiHash) {
        return new TelegramClient(new StringSession(session), apiId, apiHash, {
            connectionRetries: 5
        });
    }

    async tryRestoreSession(savedSession, apiId, apiHash, botDoc) {
        if (!savedSession) return false;

        try {
            this.client = this.createClient(savedSession, apiId, apiHash);
            await this.client.connect();

            if (await this.client.checkAuthorization()) {
                await this.onReady();
                return true;
            }
        } catch (error) {
            const isDuplicatedKey = String(error.message || "").includes("AUTH_KEY_DUPLICATED");
            if (isDuplicatedKey) {
                this.log("warn", "Existing Telegram session is already used elsewhere. Falling back to a fresh QR login for this app.");
                if (botDoc?.config?.get("telegramSession")) {
                    botDoc.config.delete("telegramSession");
                    await botDoc.save();
                }
            } else {
                this.log("warn", `Stored Telegram session could not be reused: ${error.message}`);
            }
            try {
                await this.client?.disconnect();
            } catch (disconnectError) {}
            this.client = null;
        }

        return false;
    }

    async persistSession(botDoc) {
        botDoc.config = botDoc.config || new Map();
        botDoc.config.set("telegramSession", this.client.session.save());
        await botDoc.save();

        try {
            fs.writeFileSync(LEGACY_SESSION_FILE, this.client.session.save());
        } catch (error) {}
    }

    async onReady() {
        const me = await this.client.getMe();
        this.log("success", `Telegram connected as ${me.username || me.firstName || me.id}`);
        this.updateStatus("ready");
        this.stopTasks();
        await this.setupBroadcastCron();
        await this.setupMigrationCron();
    }

    stopTasks() {
        [this.broadcastTasks, this.migrationTasks, this.backupTasks].forEach((tasks) => {
            tasks.forEach((task) => {
                try { task.stop(); } catch (error) {}
            });
        });
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
    }

    async getSettings() {
        try {
            const User = require("./models/User");
            const user = await User.findById(this.userId);
            return user?.settings || {};
        } catch (error) {
            return {};
        }
    }

    normalizeScheduleEntries(schedules, botDoc) {
        const fallbackMessage = botDoc?.files?.message || "";
        return schedules.flatMap((schedule) => {
            const cronList = Array.isArray(schedule.cron) ? schedule.cron.filter(Boolean) : [];
            const enabled = schedule.enabled !== false;
            const message = schedule.message || fallbackMessage;

            if (schedule.group) {
                return [{ group: schedule.group, message, cron: cronList, enabled }];
            }

            return (schedule.groups || []).filter(Boolean).map((group) => ({
                group,
                message,
                cron: cronList,
                enabled
            }));
        });
    }

    async getDialogsSafe() {
        if (!this.client) throw new Error("Telegram client not ready");
        return this.client.getDialogs({});
    }

    async findTargetDialog(name, dialogs = null) {
        const target = (name || "").trim();
        if (!target) return null;
        const list = dialogs || await this.getDialogsSafe();
        const normalizedId = target.startsWith("-100") ? target.slice(4) : target;

        return list.find((dialog) => {
            if (!(dialog.isGroup || dialog.isChannel)) return false;
            if ((dialog.title || "").toLowerCase() === target.toLowerCase()) return true;
            if (dialog.entity?.username && `@${dialog.entity.username}`.toLowerCase() === target.toLowerCase()) return true;
            return dialog.entity?.id?.toString() === normalizedId;
        }) || null;
    }

    async setupBroadcastCron() {
        const settings = await this.getSettings();
        const isEnabled = settings.enable_broadcasts ?? config.ENABLE_BROADCASTS;
        this.broadcastTasks.forEach((task) => { try { task.stop(); } catch (error) {} });
        this.broadcastTasks = [];

        if (!isEnabled) {
            this.log("info", "Broadcasts are disabled in user settings.");
            return;
        }

        const botDoc = await Bot.findOne({ platformId: this.id });
        const schedules = await Schedule.find({ botId: this._mongoId, enabled: true });
        const entries = this.normalizeScheduleEntries(schedules, botDoc)
            .filter((entry) => entry.enabled && entry.group && entry.message && entry.cron.length > 0);

        entries.forEach((entry) => {
            entry.cron.forEach((time) => {
                const task = cron.schedule(time, async () => {
                    const currentSettings = await this.getSettings();
                    if (!(currentSettings.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;
                    await this.broadcastToGroups([entry.group], entry.message);
                }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
                this.broadcastTasks.push(task);
            });
        });

        if (this.broadcastTasks.length > 0) {
            this.log("info", `Scheduled ${this.broadcastTasks.length} Telegram broadcast tasks.`);
        }
    }

    async broadcastToGroups(groupNamesArray, content) {
        const dialogs = await this.getDialogsSafe();
        for (const targetName of groupNamesArray) {
            const dialog = await this.findTargetDialog(targetName, dialogs);
            if (!dialog) {
                this.log("warn", `Broadcast skipped: Telegram target "${targetName}" not found.`);
                continue;
            }

            await this.client.sendMessage(dialog.entity, { message: content });
            this.log("success", `Broadcast to Telegram: ${dialog.title || targetName}`);
        }
    }

    async setupMigrationCron() {
        const settings = await this.getSettings();
        const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;
        this.migrationTasks.forEach((task) => { try { task.stop(); } catch (error) {} });
        this.migrationTasks = [];
        const task = cron.schedule(sched, () => this.processDailyMigration(), {
            scheduled: true,
            timezone: settings.timezone || config.TIMEZONE
        });
        this.migrationTasks.push(task);
        this.log("info", `Telegram migration scheduled: ${sched}`);
    }

    async fetchDialogParticipants(dialog) {
        const participants = [];
        for await (const user of this.client.iterParticipants(dialog.entity)) {
            participants.push(user);
        }
        return participants;
    }

    async processDailyMigration() {
        try {
            const settings = await this.getSettings();
            const isEnabled = settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION;
            const maxDaily = settings.max_daily_additions || config.MAX_DAILY_ADDITIONS;
            const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;
            if (!isEnabled) return;

            const botDoc = await Bot.findOne({ platformId: this.id });
            const sourceNames = (botDoc.files.source_groups || "").split("\n").map((line) => line.trim()).filter(Boolean);
            const targetName = (botDoc.files.target_group || "").split("\n")[0]?.trim();
            if (!targetName || sourceNames.length === 0) {
                this.log("warn", "Telegram migration skipped: Source or target groups not configured.");
                return;
            }

            let state = await MigrationState.findOne({ botId: this._mongoId, targetGroup: targetName });
            if (!state) state = new MigrationState({ botId: this._mongoId, targetGroup: targetName, dailyCount: 0, processedIds: [] });

            const today = new Date().toISOString().split("T")[0];
            if (state.lastRun !== today) {
                state.dailyCount = 0;
                state.lastRun = today;
            }
            if (state.dailyCount >= maxDaily) {
                this.log("warn", `Telegram migration: Daily limit reached (${maxDaily}) for ${targetName}`);
                await state.save();
                return;
            }

            const remainingRuns = utils.getRemainingRunsToday(sched);
            const batchSize = Math.min(Math.max(Math.floor((maxDaily - state.dailyCount) / remainingRuns), 1), maxDaily - state.dailyCount);

            const dialogs = await this.getDialogsSafe();
            const targetDialog = await this.findTargetDialog(targetName, dialogs);
            if (!targetDialog) {
                this.log("error", `Telegram migration: Target "${targetName}" not found.`);
                return;
            }

            const excludedDocs = await ExcludedMember.find({ botId: this._mongoId });
            const excludedKeys = new Set(excludedDocs.flatMap((doc) => [doc.number, ...(doc.groups || [])]));
            const targetParticipants = await this.fetchDialogParticipants(targetDialog);
            const targetIds = new Set(targetParticipants.map((user) => user.id.toString()));
            const candidateMap = new Map();

            for (const sourceName of sourceNames) {
                const sourceDialog = await this.findTargetDialog(sourceName, dialogs);
                if (!sourceDialog) {
                    this.log("warn", `Telegram migration: Source "${sourceName}" not found.`);
                    continue;
                }
                const participants = await this.fetchDialogParticipants(sourceDialog);
                participants.forEach((user) => {
                    if (user.bot) return;
                    candidateMap.set(user.id.toString(), user);
                });
            }

            const candidates = Array.from(candidateMap.values()).filter((user) => {
                const phone = user.phone || "";
                return !state.processedIds.includes(user.id.toString()) &&
                    !targetIds.has(user.id.toString()) &&
                    !excludedKeys.has(user.id.toString()) &&
                    !excludedKeys.has(phone);
            });

            if (candidates.length === 0) {
                this.log("info", "Telegram migration: No new eligible members found.");
                return;
            }

            let added = 0;
            for (const user of candidates) {
                if (added >= batchSize) break;
                try {
                    await this.addUserToDialog(targetDialog, user);
                    state.processedIds.push(user.id.toString());
                    state.dailyCount += 1;
                    added += 1;
                    await state.save();
                    await MigrationHistory.create({
                        botId: this._mongoId,
                        number: user.phone || user.id.toString(),
                        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.id.toString(),
                        timestamp: new Date()
                    });
                    this.log("success", `Telegram migration: Added ${user.username || user.id.toString()}`);
                    await utils.delay(3000);
                } catch (error) {
                    state.processedIds.push(user.id.toString());
                    await state.save();
                    this.log("error", `Telegram migration failed for ${user.id.toString()}: ${error.message}`);
                }
            }
        } catch (error) {
            this.log("error", `Telegram migration error: ${error.message}`);
        }
    }

    async addUserToDialog(targetDialog, user) {
        const inputUser = await this.client.getInputEntity(user);
        if (targetDialog.entity.className === "Chat") {
            return this.client.invoke(new Api.messages.AddChatUser({
                chatId: targetDialog.entity.id,
                userId: inputUser,
                fwdLimit: 10
            }));
        }

        return this.client.invoke(new Api.channels.InviteToChannel({
            channel: targetDialog.inputEntity,
            users: [inputUser]
        }));
    }

    async restartClient() {
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.updateStatus("restarting");
        this.stopTasks();

        try {
            await this.client?.disconnect();
        } catch (error) {
            this.log("error", `Telegram disconnect failed: ${error.message}`);
        }

        this.client = null;
        this.lastQrCode = null;

        try {
            await this.initializeClient();
        } finally {
            this.isRestarting = false;
        }
    }

    async getGroups() {
        const dialogs = await this.getDialogsSafe();
        return dialogs
            .filter((dialog) => dialog.isGroup || dialog.isChannel)
            .map((dialog) => ({
                name: dialog.title,
                id: dialog.entity.id.toString()
            }));
    }

    async getAllGroupMembers() {
        const dialogs = await this.getDialogsSafe();
        const targets = dialogs.filter((dialog) => dialog.isGroup || dialog.isChannel);
        const members = [];

        for (const dialog of targets) {
            const participants = await this.fetchDialogParticipants(dialog);
            participants.forEach((user) => {
                members.push({
                    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.id.toString(),
                    number: user.phone || user.id.toString(),
                    group: dialog.title,
                    isAdmin: "Unknown"
                });
            });
        }

        return members;
    }

    async getMemberInfo(number) {
        const dialogs = await this.getDialogsSafe();
        const groups = [];
        let name = "";

        for (const dialog of dialogs.filter((entry) => entry.isGroup || entry.isChannel)) {
            const participants = await this.fetchDialogParticipants(dialog);
            const match = participants.find((user) => user.id.toString() === number || user.phone === number);
            if (match) {
                name = name || [match.firstName, match.lastName].filter(Boolean).join(" ") || match.username || match.id.toString();
                groups.push(dialog.title);
            }
        }

        return { name, groups };
    }

    async addExcludedMember(number, name = "Imported") {
        try {
            const info = await this.getMemberInfo(number);
            await ExcludedMember.create({
                botId: this._mongoId,
                number,
                name: name || info.name || "Imported",
                groups: info.groups || []
            });
            return true;
        } catch (error) {
            return false;
        }
    }

    async performBackup() {
        return { error: "Telegram backup is not implemented yet." };
    }

    updateStatus(status, qr = null) {
        this.status = status;
        this.lastQrCode = qr;
        Bot.updateOne({ platformId: this.id }, { status }).exec();

        if (this.io) {
            this.io.to(`bot_${this.id}`).emit("status", {
                botId: this.id,
                status: this.status,
                qr: this.lastQrCode
            });
        }
    }

    log(type, message) {
        logger[type](`[${this.name}] ${message}`);
        if (this.io) {
            this.io.to(`bot_${this.id}`).emit("log", {
                time: new Date().toLocaleTimeString(),
                type,
                message: `[${this.name}] ${message}`
            });
        }
    }
}

module.exports = TelegramBotInstance;
