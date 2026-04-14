const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const cron = require("node-cron");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const config = require("./config");
const utils = require("./utils");
const logger = require("./logger");
const { refreshPhoneNumber } = require("./refresh");

// Models
const Bot = require("./models/Bot");
const User = require("./models/User");
const Schedule = require("./models/Schedule");
const ExcludedMember = require("./models/ExcludedMember");
const ExclusionKeyword = require("./models/ExclusionKeyword");
const RefreshService = require("./models/RefreshService");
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
        this.userId = botData.userId; // User ID - used for settings lookup
        this.name = botData.name;
        this.platform = botData.platform || "whatsapp";
        this.io = io;
        this.client = null;
        this.lastQrCode = null;
        this.status = "disconnected";
        this.isRestarting = false;
        this.restartCount = 0;
        this.contactCache = new Map();
        
        // Cron tasks
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
    }

    normalizeScheduleEntries(schedules, botDoc) {
        const fallbackMessage = botDoc?.files?.message || "";
        const normalized = [];

        for (const schedule of schedules) {
            const cronList = Array.isArray(schedule.cron) ? schedule.cron.filter(Boolean) : [];
            const baseName = schedule.name || "";
            const enabled = schedule.enabled !== false;
            const message = schedule.message || fallbackMessage;

            if (schedule.group) {
                normalized.push({
                    _id: schedule._id,
                    name: baseName,
                    group: schedule.group,
                    cron: cronList,
                    message,
                    enabled
                });
                continue;
            }

            const legacyGroups = Array.isArray(schedule.groups) ? schedule.groups.filter(Boolean) : [];
            for (const group of legacyGroups) {
                normalized.push({
                    _id: schedule._id,
                    name: baseName || group,
                    group,
                    cron: cronList,
                    message,
                    enabled
                });
            }
        }

        return normalized;
    }

    getSessionDir() {
        return path.join(process.cwd(), "bots_auth", `session-${this.id}`);
    }

    cleanupBrowserSession() {
        const sessionDir = this.getSessionDir();
        // const escapedDir = sessionDir.replace(/(["\\$`])/g, "\\$1");

        // try {
        //    execSync(`pkill -f "${escapedDir}"`, { stdio: "ignore" });
        //    this.log("info", `Cleaned stale Chromium processes for ${this.id}`);
        // } catch (e) {}

        for (const lockName of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) {
            const lockPath = path.join(sessionDir, lockName);
            try {
                if (fs.existsSync(lockPath)) {
                    fs.rmSync(lockPath, { force: true });
                }
            } catch (e) {
                this.log("warn", `Failed removing ${lockName}: ${e.message}`);
            }
        }
    }

    init() {
        this.log("info", "Initializing...");
        this.initializeClient();
    }

    initializeClient() {
        if (this.isRestarting) return;
        
        try {
            this.cleanupBrowserSession();
            
            // Use default puppeteer browser
            const puppeteerConfig = {
                executablePath: '/usr/bin/chromium',
                headless: config.IS_HEADLESS,
                args: [
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                    "--disable-software-rasterizer",
                    "--disable-accelerated-2d-canvas",
                    "--disable-extensions",
                    "--disable-default-apps",
                    "--disable-component-extensions-with-background-pages",
                    "--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter,OptimizationHints,PaintHolding,TranslateUI",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--no-zygote",
                    "--disable-background-networking",
                    "--disable-breakpad",
                    "--disable-client-side-phishing-detection",
                    "--disable-popup-blocking",
                    "--disable-prompt-on-repost",
                    "--disable-sync",
                    "--enable-automation",
                    "--disable-seccomp-filter-sandbox"
                ],
            };
            
            this.client = new Client({
                authStrategy: new LocalAuth({ clientId: this.id, dataPath: "bots_auth" }),
                puppeteer: puppeteerConfig,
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

        this.cleanupBrowserSession();
        
        this.client = null;
        this.lastQrCode = null;
        
        // Exponential backoff: 5s, 7.5s, 11.25s, 16.875s, 25.3s, 37.9s, 56.9s, caps at 120s
        // Provides more time for snap/cgroup issues to resolve
        const retryCount = (this.restartCount || 0) + 1;
        this.restartCount = retryCount;
        let delay = Math.min(5000 * Math.pow(1.5, Math.max(0, retryCount - 1)), 120000); // Max 120s
        
        this.log("info", `Scheduling restart in ${delay}ms (attempt ${retryCount})`);
        setTimeout(() => { this.isRestarting = false; this.initializeClient(); }, delay);
    }

    updateStatus(status, qr = null) {
        this.log("info", `Status change: ${this.status} -> ${status}${qr ? " (with QR)" : ""}`);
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
        
        // Refresh Feature Message Handler
        this.refreshRateLimits = new Map();
        
        this.client.on("message", async (msg) => {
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

                const settings = await this.getSettings();
                const botDoc = await Bot.findOne({ platformId: this.id });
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
                        const allChats = await this.client.getChats();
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
                this.log("info", `🔄 Refresh triggered with prefix '${prefix}': ${phone} requested by ${fromId}`);
                
                // For SmileSIM, use the legacy detailed response format
                if (prefix === '!') {
                    const baseUrl = process.env.BASE_URL || "https://rn.smilesim.net/";
                    const result = await refreshPhoneNumber(phone, baseUrl);
                    this.log("info", `📊 SmileSIM Response: ${JSON.stringify(result)}`);
                    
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
                    const result = await this.refreshNumberWithService(phone, prefix);
                    
                    if (result.success === null) {
                        // No service configured for this prefix
                        this.log("warn", `No refresh service configured for prefix '${prefix}'`);
                        await msg.reply(`❌ لم يتم تكوين خدمة تحديث للبادئة '${prefix}' | ESIM & SIM HUNTER`);
                    } else if (result.success === true) {
                        await msg.reply(`✅ ${result.message} | ESIM & SIM HUNTER`);
                    } else {
                        await msg.reply(`❌ ${result.message} | ESIM & SIM HUNTER`);
                    }
                }

            } catch (err) {
                this.log("error", "Refresh Message Error: " + err.message);
            }
        });

        this.client.on("loading_screen", (percent, message) => {
            if (this.status !== "authenticated" && this.status !== "ready") {
                this.updateStatus("loading");
            } else {
                this.log("info", `Loading screen ignored (already ${this.status}): ${percent}%`);
            }
        });
        
        this.client.on("authenticated", () => {
            this.updateStatus("authenticated");
            this.restartCount = 0; // Reset on successful auth
        });
        
        this.client.on("ready", () => {
            this.log("success", "Ready!");
            this.updateStatus("ready");
            this.restartCount = 0; // Reset on successful ready
            this.initializeDefaultRefreshServices();
            setTimeout(() => {
                this.stopTasks();
                this.setupBroadcastCron();
                this.setupMigrationCron();
                this.setupBackupCron();
            }, 5000);
        });
        
        this.client.on("disconnected", (reason) => {
            this.log("warn", `Disconnected: ${reason}`);
            this.restartClient();
        });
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

        if (this.backupTasks) {
            this.backupTasks.forEach(task => {
                try { task.stop(); } catch(e) {}
            });
            this.backupTasks = [];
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
            const botDoc = await Bot.findOne({ platformId: this.id });
            if (!botDoc) return;

            const schedules = await Schedule.find({ botId: this._mongoId, enabled: true });
            const scheduleEntries = this.normalizeScheduleEntries(schedules, botDoc)
                .filter(schedule => schedule.enabled && schedule.group && schedule.message && schedule.cron.length > 0);

            scheduleEntries.forEach((schedule) => {
                schedule.cron.forEach((time) => {
                    const task = cron.schedule(time, async () => {
                        // Re-check enablement at runtime
                        const currentSettings = await this.getSettings();
                        if (!(currentSettings.enable_broadcasts ?? config.ENABLE_BROADCASTS)) return;

                        if (schedule.group === "*") {
                            const chats = await this.getChatsSafe();
                            const allGroupsList = chats
                                .filter(chat => chat.isGroup)
                                .map(chat => chat.name)
                                .filter(Boolean);

                            if (allGroupsList.length > 0) {
                                await this.broadcastToGroups(allGroupsList, schedule.message);
                            }
                            return;
                        }

                        await this.broadcastToGroups([schedule.group], schedule.message);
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

    async setupBackupCron() {
        const settings = await this.getSettings();
        const sched = settings.backup_schedule || config.BACKUP_SCHEDULE;
        const backupNumber = settings.backup_number || config.BACKUP_NUMBER;

        if (this.backupTasks) {
            this.backupTasks.forEach(task => { try { task.stop(); } catch(e) {} });
        }
        this.backupTasks = [];

        if (!sched || !backupNumber) return;

        const task = cron.schedule(sched, () => this.performBackup(), { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
        this.backupTasks.push(task);
        this.log("info", `Backup scheduled: ${sched}`);
    }

    async processDailyMigration() {
        try {
            // Guard: Don't run migration if client isn't ready
            if (!this.client || !this.client.pupPage) {
                if (config.IS_DEBUG) this.log("info", "Migration skipped: WhatsApp client not ready");
                return;
            }

            const settings = await this.getSettings();
            const isEnabled = settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION;
            const maxDaily = settings.max_daily_additions || config.MAX_DAILY_ADDITIONS;
            const ignoreFirstN = parseInt(settings.ignore_first_n) || 0;
            const maxPerRun = settings.max_per_run || 5;
            const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;

            if (!isEnabled) {
                if (config.IS_DEBUG) this.log("info", "Migration skipped: Feature disabled in user settings.");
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

            let state = await MigrationState.findOne({ botId: this._mongoId, targetGroup: targetName });
            if (!state) {
                try {
                    state = await MigrationState.findOneAndUpdate(
                        { botId: this._mongoId, targetGroup: targetName },
                        { botId: this._mongoId, targetGroup: targetName, dailyCount: 0, processedIds: [] },
                        { upsert: true, new: true }
                    );
                } catch (e) {
                    if (e.code === 11000) {
                        state = await MigrationState.findOne({ botId: this._mongoId, targetGroup: targetName });
                        if (!state) {
                            this.log("error", `Migration: Unable to create or retrieve MigrationState: ${e.message}`);
                            return;
                        }
                    } else {
                        throw e;
                    }
                }
            }
            
            const today = new Date().toISOString().split("T")[0];
            if (state.lastRun !== today) { state.dailyCount = 0; state.lastRun = today; }
            
            if (state.dailyCount >= maxDaily) {
                this.log("warn", `Migration: Daily limit reached (${maxDaily}) for ${targetName}`);
                await state.save();
                return;
            }

            const remainingRuns = utils.getRemainingRunsToday(sched);
            const batchSize = Math.max(1, Math.floor((maxDaily - state.dailyCount) / remainingRuns));
            const finalBatchSizeBeforeCap = Math.min(batchSize, maxDaily - state.dailyCount);
            const maxBatchSize = Math.min(finalBatchSizeBeforeCap, maxPerRun);

            const excludedDocs = await ExcludedMember.find({ botId: this._mongoId });
            const excludedNumbers = new Set(excludedDocs.map(e => e.number));

            // Load exclusion keywords
            const keywordDocs = await ExclusionKeyword.find({ botId: this._mongoId });
            const excludedKeywords = new Set(keywordDocs.map(k => k.keyword.toLowerCase()));

            const chats = await this.getChatsSafe();
            let targetGroup = chats.find(c => c.isGroup && c.name === targetName);
            if (!targetGroup) {
                this.log("error", `Migration: Target group "${targetName}" not found on WhatsApp.`);
                return;
            }
            
            this.log("info", `Migration: Found target group "${targetName}" (ID: ${targetGroup.id._serialized})`);

            // Ensure target participants are loaded
            if (!targetGroup.participants || targetGroup.participants.length === 0) {
                try {
                    this.log("info", `Migration: Attempting to refresh participants for "${targetName}"...`);
                    targetGroup = await this.client.getChatById(targetGroup.id._serialized);
                    this.log("info", `Migration: Refreshed target group - ${targetGroup.participants?.length || 0} current members`);
                } catch (e) {
                    this.log("warn", `Migration: Could not fetch participants for target group: ${e.message}`);
                }
            } else {
                this.log("info", `Migration: Target group has ${targetGroup.participants.length} current members`);
            }

            // Check bot's role in the target group
            try {
                if (!this.client.info) {
                    this.log("warn", `Migration: Client info not available yet`);
                } else {
                    const botNumber = this.client.info.wid?.user;
                    if (!botNumber) {
                        this.log("warn", `Migration: Could not determine bot number from client.info`);
                    } else {
                        const botParticipant = targetGroup.participants?.find(p => p.id?.user === botNumber);
                        if (botParticipant) {
                            const isAdmin = botParticipant.isAdmin;
                            this.log("info", `Migration: Bot admin status in group: ${isAdmin ? '✓ ADMIN' : '✗ NOT ADMIN'}`);
                        } else {
                            this.log("warn", `Migration: Bot (${botNumber}) not found in group participants (${targetGroup.participants?.length || 0} total)`);
                        }
                    }
                }
            } catch (e) {
                this.log("warn", `Migration: Could not check bot admin status: ${e.message}`);
            }

            // Get Candidates
            let candidates = new Set();
            for (const name of sourceNames) {
                let group = chats.find(c => c.isGroup && c.name === name);
                if (group) {
                    if (!group.participants || group.participants.length === 0) {
                        try {
                            group = await this.client.getChatById(group.id._serialized);
                        } catch (e) {}
                    }

                    if (group.participants && group.participants.length > 0) {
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

            const targetMemberIds = new Set((targetGroup.participants || []).map(p => p.id._serialized));
            const finalIds = Array.from(candidates).filter(id => {
                const num = id.replace("@c.us", "");
                // Palestinian/Israeli numbers as per original logic
                const isCorrectRegion = (num.startsWith("970") || num.startsWith("972"));
                return isCorrectRegion && !state.processedIds.includes(id) && !targetMemberIds.has(id) && !excludedNumbers.has(num);
            });

            if (finalIds.length === 0) {
                this.log("info", `Migration: No new eligible members found (Total candidates: ${candidates.size}).`);
                return;
            }

            this.log("info", `Migration: Processing batch of ${maxBatchSize} (Remaining runs today: ${remainingRuns}, Daily progress: ${state.dailyCount}/${maxDaily}, Eligible: ${finalIds.length})`);

            let added = 0;
            for (let i = 0; i < finalIds.length && added < maxBatchSize; i++) {
                const id = finalIds[i];
                try {
                    const name = await this.getContactSafe(id);
                    
                    // Check if name contains excluded keywords
                    if (this.hasExcludedKeyword(name, excludedKeywords)) {
                        this.log("info", `⏭️ Skipped: ${name} (contains excluded keyword)`);
                        state.processedIds.push(id);
                        await state.save();
                        continue;
                    }
                    
                    this.log("info", `Adding: ${name} (${id.split('@')[0]})`);
                    
                    // Refresh targetGroup reference before each operation to prevent detached frame errors
                    let freshTargetGroup = targetGroup;
                    try {
                        freshTargetGroup = await this.client.getChatById(targetGroup.id._serialized);
                    } catch (e) {
                        this.log("warn", `Failed to refresh target group reference: ${e.message}. Using cached reference.`);
                    }
                    
                    // Attempt to add participant - returns object with result codes per participant
                    const addResult = await freshTargetGroup.addParticipants([id]);
                    
                    // Handle different response types
                    let participantResult = null;
                    
                    if (typeof addResult === 'string') {
                        // Error message returned as string
                        if (addResult.includes("no admin rights")) {
                            this.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${addResult}`);
                            this.log("error", `Bot account must be an ADMIN in group "${targetName}" to add members!`);
                            break; // Exit loop - can't proceed without admin rights
                        } else {
                            this.log("error", `Unexpected error for ${id}: ${addResult}`);
                            state.processedIds.push(id);
                            await state.save();
                            continue;
                        }
                    } else if (typeof addResult === 'object' && addResult !== null) {
                        participantResult = addResult[id]; // Get result for this specific participant
                    }
                    
                    if (!participantResult) {
                        this.log("warn", `No result returned for ${id}. Full result: ${JSON.stringify(addResult)}`);
                        state.processedIds.push(id);
                        await state.save();
                        continue;
                    }
                    
                    const { code, message } = participantResult;
                    
                    // Check result code
                    if (code === 200) {
                        // Success!
                        state.processedIds.push(id);
                        state.dailyCount++;
                        added++;
                        this.log("success", `Successfully added ${name} (${id.split('@')[0]}) to ${targetName}`);
                        await state.save();

                        // Record in History
                        const MigrationHistory = require("./models/MigrationHistory");
                        await MigrationHistory.create({
                            botId: this._mongoId,
                            number: id.replace("@c.us", ""),
                            name: name,
                            timestamp: new Date()
                        });
                    } else {
                        // Failed with specific code
                        this.log("warn", `Unable to add ${name} (${id.split('@')[0]}): ${code} - ${message}`);
                        state.processedIds.push(id); // Mark as processed so we don't retry
                        await state.save();
                    }

                    await utils.delay(config.DELAY_MIN_MS);
                } catch (e) { 
                    if (e.message && e.message.includes("no admin rights")) {
                        this.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${e.message}`);
                        this.log("error", `Bot account must be an ADMIN in group "${targetName}" to add members!`);
                        break; // Stop migration - can't proceed without admin rights
                    }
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
            const info = await this.getMemberInfo(normalized);
            await ExcludedMember.create({
                botId: this._mongoId,
                number: normalized,
                name: name || info.name,
                groups: info.groups || []
            });
            return true;
        } catch(e) {
            // Likely duplicate
            return false;
        }
    }

    async addExclusionKeyword(keyword) {
        try {
            await ExclusionKeyword.create({
                botId: this._mongoId,
                keyword: keyword.toLowerCase().trim()
            });
            return true;
        } catch(e) {
            // Likely duplicate
            return false;
        }
    }

    async removeExclusionKeyword(keyword) {
        const result = await ExclusionKeyword.deleteOne({
            botId: this._mongoId,
            keyword: keyword.toLowerCase().trim()
        });
        return result.deletedCount > 0;
    }

    async getExclusionKeywords() {
        const keywords = await ExclusionKeyword.find({ botId: this._mongoId }).sort({ date: -1 });
        return keywords.map(k => ({ keyword: k.keyword, date: k.date }));
    }

    hasExcludedKeyword(name, excludedKeywords) {
        const nameLower = (name || "").toLowerCase();
        for (const keyword of excludedKeywords) {
            if (nameLower.includes(keyword)) {
                return true;
            }
        }
        return false;
    }

    async refreshNumberWithService(phoneNumber, prefix = null) {
        try {
            let query = { botId: this._mongoId, enabled: true };
            if (prefix) {
                query.prefix = prefix;
            }
            
            this.log("info", `🔍 Searching for service with query: botId=${this._mongoId}, prefix="${prefix}"`);
            
            const service = await RefreshService.findOne(query);
            if (!service) {
                this.log("warn", `❌ No refresh service found for prefix: "${prefix}"`);
                // Debug: show all services for this bot
                const allServices = await RefreshService.find({ botId: this._mongoId });
                if (allServices.length > 0) {
                    this.log("info", `Available services: ${allServices.map(s => `${s.name}(${s.prefix})`).join(', ')}`);
                } else {
                    this.log("warn", `No services found at all for this bot`);
                }
                return { success: null, message: 'Service not configured' }; // Service not configured
            }

            this.log("info", `✅ Using refresh service: ${service.name} (prefix: ${service.prefix})`);

            const fetch = (await import('node-fetch')).default;
            
            let fetchOptions = {
                method: service.method || 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    ...service.headers
                }
            };

            let url = service.url;
            if (service.method === 'POST') {
                const body = new URLSearchParams();
                body.append(service.phoneField || 'phone_number', phoneNumber);
                fetchOptions.body = body;
            } else {
                const urlObj = new URL(service.url);
                urlObj.searchParams.append(service.phoneField || 'phone_number', phoneNumber);
                url = urlObj.toString();
            }

            const response = await fetch(url, fetchOptions);
            const responseText = await response.text();
            
            this.log("info", `📊 ${service.name} Response: ${responseText}`);
            
            // Try to parse JSON response
            let responseData = null;
            try {
                responseData = JSON.parse(responseText);
            } catch (e) {
                // Not JSON, check for success keyword in raw text
                const isSuccess = responseText.includes(service.successKeyword || '"status":true');
                if (isSuccess) {
                    this.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                    return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
                } else {
                    this.log("warn", `⚠️ Failed to refresh with ${service.name}: ${phoneNumber}`);
                    return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
                }
            }
            
            // Handle JSON response
            if (responseData) {
                // For Aloha service - check specific responses
                if (service.name === 'Aloha' || service.name === 'aloha') {
                    if (responseData.status === true) {
                        this.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                        return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
                    } else if (responseData.status === false) {
                        // Check the message to determine the reason
                        const msg = (responseData.message || '').toLowerCase();
                        if (msg.includes('last') && msg.includes('6') && msg.includes('hour')) {
                            this.log("warn", `⚠️ ${service.name}: Number was updated in past 6 hours`);
                            return { success: false, message: `تم تحديث الرقم ${phoneNumber} في الساعات الـ 6 الماضية، يرجى الانتظار قبل المحاولة مرة أخرى` };
                        } else if (msg.includes('invalid') || msg.includes('not found') || msg.includes('not in') || msg.includes('system') || msg.includes('wrong')) {
                            this.log("warn", `⚠️ ${service.name}: Invalid number`);
                            return { success: false, message: `الرقم ${phoneNumber} غير موجود في النظام أو غير صحيح` };
                        } else {
                            this.log("warn", `⚠️ Failed to refresh with ${service.name}: ${responseData.message}`);
                            return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}: ${responseData.message}` };
                        }
                    }
                }
                
                // Generic JSON handler - check success keyword
                const isSuccess = responseText.includes(service.successKeyword || '"status":true');
                if (isSuccess) {
                    this.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                    return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
                } else {
                    this.log("warn", `⚠️ Failed to refresh with ${service.name}: ${phoneNumber}`);
                    return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
                }
            }
            
            return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
        } catch (err) {
            this.log("warn", `Refresh service error for ${phoneNumber}: ${err.message}`);
            return { success: false, message: `خطأ في خدمة التحديث: ${err.message}` };
        }
    }

    async getRefreshServices() {
        return await RefreshService.find({ botId: this._mongoId }).sort({ date: -1 });
    }

    async addRefreshService(name, prefix, url, phoneField, method, successKeyword, headers, enabled = true) {
        try {
            const service = await RefreshService.create({
                botId: this._mongoId,
                name: name.trim(),
                prefix: prefix.trim(),
                url: url.trim(),
                phoneField: phoneField || 'phone_number',
                method: method || 'POST',
                successKeyword: successKeyword || '"status":true',
                headers: headers || {},
                enabled: enabled
            });
            return { success: true, service };
        } catch (err) {
            return { success: false, error: err.message };
        }
    }

    async updateRefreshService(serviceId, updates) {
        try {
            const service = await RefreshService.findByIdAndUpdate(serviceId, updates, { new: true });
            return { success: true, service };
        } catch (err) {
            return { success: false, error: err.message };
        }
    }

    async deleteRefreshService(serviceId) {
        try {
            await RefreshService.findByIdAndDelete(serviceId);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.message };
        }
    }

    async initializeDefaultRefreshServices() {
        try {
            const existing = await RefreshService.countDocuments({ botId: this._mongoId });
            if (existing > 0) {
                this.log("info", `Refresh services already exist (${existing} found), skipping defaults`);
                return;
            }

            // Add SmileSIM with ! prefix
            const smilesim = await RefreshService.create({
                botId: this._mongoId,
                name: 'SmileSIM',
                prefix: '!',
                url: 'https://smilesim.co.il/api/refresh',
                phoneField: 'phone',
                method: 'POST',
                successKeyword: '"success":true',
                headers: {},
                enabled: true
            });
            this.log("info", `✅ Created SmileSIM service: ${smilesim._id}`);

            // Add Aloha with !! prefix
            const aloha = await RefreshService.create({
                botId: this._mongoId,
                name: 'Aloha',
                prefix: '!!',
                url: 'https://refresh.telecom.co.il/home/refreshNumber',
                phoneField: 'phone_number',
                method: 'POST',
                successKeyword: '"status":false',
                headers: {
                    'accept': 'application/json',
                    'cache-control': 'no-cache'
                },
                enabled: true
            });
            this.log("info", `✅ Created Aloha service: ${aloha._id}`);
            
            this.log("info", "✅ Default refresh services initialized successfully");
        } catch (err) {
            this.log("warn", `Failed to initialize default refresh services: ${err.message}`);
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

    async performBackup() {
        if (this.status !== "ready") {
            this.log("warn", "Backup skipped: Bot is not ready.");
            return { error: "Bot not ready" };
        }

        try {
            const settings = await this.getSettings();
            const backupNumber = settings.backup_number || config.BACKUP_NUMBER;
            if (!backupNumber) {
                this.log("warn", "Backup skipped: No destination number configured.");
                return { error: "No backup number" };
            }

            this.log("info", "📦 Generating backup...");
            const archiver = require("archiver");
            const fs = require("fs");
            const path = require("path");
            const { MessageMedia } = require("whatsapp-web.js");
            const Schedule = require("./models/Schedule");
            const ExcludedMember = require("./models/ExcludedMember");
            const MigrationState = require("./models/MigrationState");
            const MigrationHistory = require("./models/MigrationHistory");
            const Bot = require("./models/Bot");

            const backupFilename = `backup_${this.id}_${new Date().toISOString().replace(/[:.]/g, "-")}.zip`;
            const backupPath = path.join(process.cwd(), backupFilename);
            const output = fs.createWriteStream(backupPath);
            const archive = archiver("zip", { zlib: { level: 9 } });

            const promise = new Promise((resolve, reject) => {
                output.on("close", resolve);
                archive.on("error", reject);
            });

            archive.pipe(output);

            // Fetch Data from DB
            const botDoc = await Bot.findOne({ platformId: this.id });
            const schedules = await Schedule.find({ botId: this._mongoId });
            const excluded = await ExcludedMember.find({ botId: this._mongoId });
            const state = await MigrationState.findOne({ botId: this._mongoId });

            // Add files to archive
            archive.append(JSON.stringify(botDoc, null, 2), { name: "bot_info.json" });
            archive.append(JSON.stringify(schedules, null, 2), { name: "schedules.json" });
            archive.append(JSON.stringify(excluded, null, 2), { name: "excluded_members.json" });
            archive.append(JSON.stringify(state, null, 2), { name: "migration_state.json" });
            archive.append(JSON.stringify(settings, null, 2), { name: "user_settings.json" });

            await archive.finalize();
            await promise;

            // Send via WhatsApp
            const media = MessageMedia.fromFilePath(backupPath);
            let tid = backupNumber.includes("@") ? backupNumber : `${backupNumber}@c.us`;
            await this.client.sendMessage(tid, media, { caption: `📦 Backup for ${this.name}\n📅 ${new Date().toLocaleString()}` });
            
            this.log("success", "✅ Backup sent successfully!");
            fs.unlinkSync(backupPath);
            return { success: true };

        } catch (err) {
            this.log("error", "❌ Backup failed: " + err.message);
            return { error: err.message };
        }
    }
}

module.exports = BotInstance;
