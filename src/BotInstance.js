const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const cron = require("node-cron");
const config = require("./config");
const utils = require("./utils");
const logger = require("./logger");

// Models
const Bot = require("./models/Bot");
const User = require("./models/User");
const Schedule = require("./models/Schedule");
const ExcludedMember = require("./models/ExcludedMember");
const MigrationState = require("./models/MigrationState");

// Helpers to replace FS operations for specific fields
async function getBotFileContent(botId, field) {
    const bot = await Bot.findOne({ platformId: botId }); 
    // Wait, platformId is the ID we use in constructor.
    // field match schema: groups, message, source_groups, target_group
    return bot && bot.files ? bot.files[field] : "";
}

class BotInstance {
    constructor(botData, io) {
        this.id = botData.platformId; // e.g. bot_123 - used for clientId
        this._mongoId = botData._id; // ObjectId - used for refs
        this.name = botData.name;
        this.io = io;
        this.client = null;
        this.lastQrCode = null;
        this.status = "disconnected";
        this.isRestarting = false;
        this.contactCache = new Map();
        
        // Cron tasks
        this.broadcastTasks = [];
        this.migrationTasks = [];
    }

    init() {
        this.log("info", "Initializing...");
        this.initializeClient();
    }

    initializeClient() {
        if (this.isRestarting) return;
        
        try {
            this.client = new Client({
                authStrategy: new LocalAuth({ clientId: this.id, dataPath: "bots_auth" }),
                puppeteer: {
                    headless: config.IS_HEADLESS,
                    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-extensions", "--disable-dev-shm-usage", "--disable-accelerated-2d-canvas", "--no-first-run"],
                },
            });
            this.setupEvents();
            this.client.initialize().catch(err => {
                this.log("error", "Client Init Error: " + err.message);
                this.restartClient();
            });
        } catch (err) {
            this.log("error", "Setup Error: " + err.message);
            setTimeout(() => this.initializeClient(), 5000);
        }
    }

    async restartClient() {
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.log("warn", "🔄 Restarting Client...");
        this.updateStatus("restarting");
        
        try {
            if (this.client) {
                await this.client.destroy();
            }
        } catch (err) { this.log("error", "Destroy Error: " + err.message); }
        
        this.client = null;
        this.lastQrCode = null;
        setTimeout(() => { this.isRestarting = false; this.initializeClient(); }, 5000);
    }

    updateStatus(status, qr = null) {
        this.status = status;
        this.lastQrCode = qr;
        
        // Update DB async (fire and forget)
        Bot.updateOne({ platformId: this.id }, { status }).exec();

        if (this.io) {
            this.io.to(`bot_${this.id}`).emit('status', {
                botId: this.id,
                status: this.status,
                qr: this.lastQrCode
            });
        }
    }

    log(type, message) {
        logger[type](`[${this.name}] ${message}`);
        if(this.io) {
            this.io.to(`bot_${this.id}`).emit('log', {
                time: new Date().toLocaleTimeString(),
                type: type,
                message: `[${this.name}] ${message}`
            });
        }
    }

    setupEvents() {
        this.client.on("qr", async (qr) => {
            try {
                const url = await QRCode.toDataURL(qr);
                this.updateStatus("disconnected", url);
            } catch (err) { this.log("error", "QR Error: " + err.message); }
        });
        
        this.client.on("loading_screen", (percent, message) => {
            this.updateStatus("loading");
        });
        
        this.client.on("authenticated", () => {
            this.updateStatus("authenticated");
        });
        
        this.client.on("ready", () => {
            this.log("success", "Ready!");
            this.updateStatus("ready");
            setTimeout(() => {
                this.stopTasks();
                this.setupBroadcastCron();
                this.setupMigrationCron();
            }, 5000);
        });
        
        this.client.on("disconnected", () => this.restartClient());
    }

    // --- UTILS WRAPPERS ---

    stopTasks() {
        this.log("info", "Cleaning up all existing tasks...");
        
        if (this.broadcastTasks) {
            this.broadcastTasks.forEach(task => {
                try { task.stop(); } catch(e) {}
            });
            this.broadcastTasks = [];
        }
        
        if (this.migrationTasks) {
            this.migrationTasks.forEach(task => {
                try { task.stop(); } catch(e) {}
            });
            this.migrationTasks = [];
        }
    }
    
    async getChatsSafe() {
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                if (!this.client || !this.client.pupPage) throw new Error("Not ready");
                return await this.client.getChats();
            } catch (err) {
                if (err.message.includes("detached") || err.message.includes("closed")) {
                    this.restartClient();
                    throw new Error("Puppeteer crashed");
                }
                if (attempt === maxRetries) throw err;
                await utils.delay(2000);
            }
        }
    }

    async getContactSafe(id) {
        if (this.contactCache.has(id)) return this.contactCache.get(id);
        try {
            const contact = await this.client.getContactById(id);
            const name = contact.name || contact.pushname || id.split("@")[0];
            this.contactCache.set(id, name);
            return name;
        } catch (e) { return id.split("@")[0]; }
    }

    // --- FEATURES (MONGO REFACTORED) ---

    async getSettings() {
        try {
            const User = require("./models/User");
            const user = await User.findById(this.userId);
            return user?.settings || {};
        } catch (e) { return {}; }
    }

    async setupBroadcastCron() {
        const settings = await this.getSettings();
        const isEnabled = settings.enable_broadcasts ?? config.ENABLE_BROADCASTS;

        // Clear existing broadcast tasks
        if (this.broadcastTasks) {
            this.broadcastTasks.forEach(task => {
                try { task.stop(); } catch(e) {}
            });
        }
        this.broadcastTasks = [];
        
        if (!isEnabled) {
            this.log("info", "Broadcasts are disabled in user settings.");
            return;
        }

        try {
            const schedules = await Schedule.find({ botId: this._mongoId, enabled: true });
            
            schedules.forEach((schedule) => {
                schedule.cron.forEach((time) => {
                    const task = cron.schedule(time, async () => {
                        // Re-check enablement at runtime
                        const currentSettings = await this.getSettings();
                        if (!(currentSettings.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;
                        
                        const botDoc = await Bot.findOne({ platformId: this.id });
                        if (!botDoc) return;
                        
                        const msg = botDoc.files.message;
                        const allGroupsList = botDoc.files.groups.split('\n').filter(l => l.trim().length > 0);

                        let targets = schedule.groups.includes("*") ? allGroupsList : schedule.groups.filter(g => allGroupsList.includes(g));
                        
                        if (targets.length > 0 && msg) await this.broadcastToGroups(targets, msg);
                    }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
                    this.broadcastTasks.push(task);
                });
            });
            if (this.broadcastTasks.length > 0) {
                this.log("info", `Scheduled ${this.broadcastTasks.length} broadcast tasks.`);
            }
        } catch (e) { this.log("error", "Broadcast Setup Error: " + e.message); }
    }

    async broadcastToGroups(groupNamesArray, content) {
        try {
            const chats = await this.getChatsSafe();
            const allGroups = chats.filter((chat) => chat.isGroup);
            for (const targetName of groupNamesArray) {
                const targetGroup = allGroups.find((chat) => chat.name === targetName);
                if (targetGroup) {
                    await targetGroup.sendMessage(content);
                    this.log("success", `Broadcast to: ${targetName}`);
                }
            }
        } catch (error) { this.log("error", "Broadcast Error: " + error.message); }
    }

    async setupMigrationCron() {
        const settings = await this.getSettings();
        const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;

        if (this.migrationTasks) {
            this.migrationTasks.forEach(task => {
                try { task.stop(); } catch(e) {}
            });
        }
        this.migrationTasks = [];

        const task = cron.schedule(sched, () => this.processDailyMigration(), { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
        this.migrationTasks.push(task);
        this.log("info", `Migration scheduled: ${sched}`);
    }

    async processDailyMigration() {
        try {
            const settings = await this.getSettings();
            const isEnabled = settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION;
            const maxDaily = settings.max_daily_additions || config.MAX_DAILY_ADDITIONS;
            const ignoreFirstN = parseInt(settings.ignore_first_n) || 0;
            const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;

            if (!isEnabled) {
                if (config.IS_DEBUG) this.log("info", "Migration skipped: Feature disabled in user settings.");
                return;
            }
            
            let state = await MigrationState.findOne({ botId: this._mongoId });
            if (!state) {
                state = new MigrationState({ botId: this._mongoId, dailyCount: 0, processedIds: [] });
            }
            
            const today = new Date().toISOString().split("T")[0];
            if (state.lastRun !== today) { state.dailyCount = 0; state.lastRun = today; }
            
            if (state.dailyCount >= maxDaily) {
                this.log("warn", `Migration: Daily limit reached (${maxDaily})`);
                await state.save();
                return;
            }

            // Calculate equal distribution
            const remainingRuns = utils.getRemainingRunsToday(sched);
            const batchSize = Math.floor((maxDaily - state.dailyCount) / remainingRuns);

            if (batchSize <= 0 && state.dailyCount < maxDaily && remainingRuns > 1) {
                this.log("info", "Migration: Skipping this run to balance distribution.");
                return;
            }

            const botDoc = await Bot.findOne({ platformId: this.id });
            if (!botDoc) return;

            const sourceNames = botDoc.files.source_groups.split('\n').filter(l => l.trim());
            const targetName = botDoc.files.target_group.split('\n')[0]?.trim(); // One line
            
            if (!targetName || sourceNames.length === 0) {
                this.log("warn", "Migration skipped: Source or Target groups not configured in editor.");
                return;
            }

            const excludedDocs = await ExcludedMember.find({ botId: this._mongoId });
            const excludedNumbers = new Set(excludedDocs.map(e => e.number));

            const chats = await this.getChatsSafe();
            const targetGroup = chats.find(c => c.isGroup && c.name === targetName);
            if (!targetGroup) {
                this.log("error", `Migration: Target group "${targetName}" not found on WhatsApp.`);
                return;
            }

            // Get Candidates
            let candidates = new Set();
            for (const name of sourceNames) {
                const group = chats.find(c => c.isGroup && c.name === name);
                if (group) {
                    if (group.participants) {
                        // Ignore first N members
                        const participants = group.participants.slice(ignoreFirstN);
                        participants.forEach(p => { 
                            if (!p.isAdmin && !p.isSuperAdmin) candidates.add(p.id._serialized); 
                        });
                    } else {
                        this.log("warn", `Migration: Group "${name}" has no participants loaded.`);
                    }
                } else {
                    this.log("warn", `Migration: Source group "${name}" not found.`);
                }
            }

            if (candidates.size === 0) {
                this.log("info", "Migration: No candidates found in source groups.");
                return;
            }

            const targetMemberIds = new Set(targetGroup.participants.map(p => p.id._serialized));
            const finalIds = Array.from(candidates).filter(id => {
                const num = id.replace("@c.us", "");
                // Palestinian/Israeli numbers as per original logic
                const isCorrectRegion = (num.startsWith("970") || num.startsWith("972"));
                return isCorrectRegion && !state.processedIds.includes(id) && !targetMemberIds.has(id) && !excludedNumbers.has(num);
            });

            if (finalIds.length === 0) {
                this.log("info", "Migration: No new eligible members found to add.");
                return;
            }

            const finalBatchSize = Math.min(batchSize || 1, finalIds.length, maxDaily - state.dailyCount);
            this.log("info", `Migration: Processing batch of ${finalBatchSize} (Remaining runs today: ${remainingRuns})`);

            let added = 0;
            for (let i = 0; i < finalIds.length && added < finalBatchSize; i++) {
                const id = finalIds[i];
                try {
                    const name = await this.getContactSafe(id);
                    this.log("info", `Adding: ${name} (${id.split('@')[0]})`);
                    await targetGroup.addParticipants([id]);
                    state.processedIds.push(id);
                    state.dailyCount++;
                    added++;
                    await state.save(); 
                    await utils.delay(config.DELAY_MIN_MS);
                } catch (e) { 
                    this.log("error", `Failed to add ${id}: ${e.message}`);
                    state.processedIds.push(id); 
                    await state.save();
                }
            }
            this.log("success", `Migration: Successfully added ${added} members.`);
            await state.save();

        } catch (e) { this.log("error", "Migration Error: " + e.message); }
    }

    // --- API and DB Helpers ---

    async getAllGroupMembers() {
        try {
            const chats = await this.getChatsSafe();
            const groups = chats.filter(c => c.isGroup);
            const members = [];
            
            this.log("info", `📦 Exporting members from ${groups.length} groups...`);
    
            for (const chat of groups) {
                for (const p of chat.participants) {
                    const id = p.id._serialized;
                    const name = this.contactCache.get(id) || id.split("@")[0];
    
                    members.push({
                        name: name,
                        number: id.replace("@c.us", ""),
                        group: chat.name,
                        isAdmin: p.isAdmin || p.isSuperAdmin ? "Yes" : "No"
                    });
                }
            }
            return members;
        } catch (err) { this.log("error", "Export Error: " + err.message); return []; }
    }

    async addExcludedMember(number, name = "Imported") {
        const normalized = number.replace(/[^0-9]/g, "");
        try {
            await ExcludedMember.create({
                botId: this._mongoId,
                number: normalized,
                name: name
            });
            return true;
        } catch(e) {
            // Likely duplicate
            return false;
        }
    }

    async getGroups() { 
        try { 
            const chats = await this.getChatsSafe(); 
            return chats.filter(c => c.isGroup).map(c => ({ name: c.name, id: c.id._serialized })); 
        } catch (e) { return []; } 
    }

    async getMemberInfo(number) {
        try {
            let id = number.includes("@") ? number : `${number}@c.us`;
            const name = await this.getContactSafe(id);
            const chats = await this.getChatsSafe();
            const groups = chats.filter(c => c.isGroup && c.participants.some(p => p.id._serialized === id)).map(c => c.name);
            return { name, groups };
        } catch (e) { return { name: "", groups: [] }; }
    }
}

module.exports = BotInstance;
