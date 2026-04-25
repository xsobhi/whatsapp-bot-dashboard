const { Client, LocalAuth } = require("whatsapp-web.js");
const cron = require("node-cron");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const logger = require("./logger");

// Models
const Bot = require("./models/Bot");
const Schedule = require("./models/Schedule");

// Modules
const helpers = require("./bot-modules/helpers");
const migration = require("./bot-modules/migration");
const broadcast = require("./bot-modules/broadcast");
const refresh = require("./bot-modules/refresh");
const events = require("./bot-modules/events");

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
        this.restartCount = 0;
        this.isGettingChats = false; // Lock mechanism
        this.contactCache = new Map();
        
        // Cron tasks
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
    }

    // --- Core Lifecycle ---

    init() {
        this.log("info", "Initializing...");
        this.initializeClient();
    }

    async initializeClient() {
        if (this.isRestarting) return;
        try {
            await this.cleanupBrowserSession();
            
            const settings = await this.getSettings();
            const browserType = settings.browser_type || config.BROWSER_TYPE || "chromium";
            const isFirefox = browserType === "firefox";
            const dataPath = isFirefox ? path.join("bots_auth_firefox", this.id) : "bots_auth";
            
            if (isFirefox) process.env.MOZ_HEADLESS = '1';
            
            const chromePaths = [
                '/usr/bin/google-chrome-stable',
                '/usr/bin/google-chrome',
                '/usr/bin/chromium-browser',
                '/usr/bin/chromium'
            ];
            
            let executablePath = isFirefox ? '/usr/bin/firefox' : null;
            let detectedBrowser = isFirefox ? 'firefox' : 'chromium';

            if (!isFirefox) {
                for (const p of chromePaths) {
                    if (fs.existsSync(p)) {
                        executablePath = p;
                        detectedBrowser = p.includes('chrome') ? 'google-chrome' : 'chromium';
                        break;
                    }
                }
            }
            
            this.log("info", `Launching browser: ${detectedBrowser} (Path: ${executablePath || 'bundled'})...`);

            const puppeteerConfig = {
                product: isFirefox ? 'firefox' : 'chromium',
                executablePath: executablePath || undefined,
                headless: config.IS_HEADLESS,
                timeout: 90000, // Launch timeout
                args: isFirefox ? [
                    "--no-sandbox",
                    "--no-remote"
                ] : [
                    "--no-sandbox",
                    // "--disable-setuid-sandbox",
                    // "--disable-dev-shm-usage",
                    // "--disable-gpu",
                    // "--disable-accelerated-2d-canvas",
                    // "--no-first-run",
                    // "--no-zygote",
                    // "--disable-extensions",
                    // "--disable-component-extensions-with-background-pages",
                    // "--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter,OptimizationHints,PaintHolding,TranslateUI",
                    // "--js-flags=\"--max-old-space-size=512\"",
                    // "--memory-pressure-thresholds=1",
                    // "--disable-canvas-aa",
                    // "--disable-2d-canvas-clip-aa",
                    // "--disable-gl-drawing-for-tests",
                    // "--disable-dev-shm-usage"
                ],
            };
            this.client = new Client({
                authStrategy: new LocalAuth({ clientId: this.id, dataPath: dataPath }),
                puppeteer: {
                    ...puppeteerConfig,
                    protocolTimeout: 180000, // 180 seconds
                },
                webVersionCache: {
                    type: "remote",
                    remotePath: "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html",
                },
            });
            this.setupEvents();

            // Safety timeout: If stuck in authenticated but not ready
            this.authTimeout = setTimeout(() => {
                if (this.status === "authenticated") {
                    this.log("warn", "Stuck in authenticated state for too long. Restarting...");
                    this.restartClient();
                }
            }, 300000); // 5 minutes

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
        if (this.authTimeout) clearTimeout(this.authTimeout);
        try { if (this.client) await this.client.destroy(); } catch (err) { this.log("error", "Destroy Error: " + err.message); }
        this.cleanupBrowserSession();
        this.client = null;
        this.lastQrCode = null;
        const retryCount = (this.restartCount || 0) + 1;
        this.restartCount = retryCount;
        let delay = Math.min(10000 * Math.pow(1.5, Math.max(0, retryCount - 1)), 120000);
        this.log("info", `Scheduling restart in ${delay}ms (attempt ${retryCount})`);
        setTimeout(() => { this.isRestarting = false; this.initializeClient(); }, delay);
    }

    // --- Status and Logging ---

    updateStatus(status, qr = null) {
        this.log("info", `Status change: ${this.status} -> ${status}${qr ? " (with QR)" : ""}`);
        this.status = status;
        this.lastQrCode = qr;
        Bot.updateOne({ platformId: this.id }, { status }).exec();
        if (this.io) this.io.to(`bot_${this.id}`).emit('status', { botId: this.id, status: this.status, qr: this.lastQrCode });
    }

    log(type, message) {
        logger[type](`[${this.name}] ${message}`);
        if(this.io) this.io.to(`bot_${this.id}`).emit('log', { time: new Date().toLocaleTimeString(), type: type, message: `[${this.name}] ${message}` });
    }

    // --- Modularized Methods Wrappers ---

    setupEvents() { events.setupEvents(this); }
    async getSettings() { return await helpers.getSettings(this); }
    async getReadingBotInstance() { return await helpers.getReadingBotInstance(this); }
    async getAddingBotInstance() { return await helpers.getAddingBotInstance(this); }
    async getChatsSafe() { return await helpers.getChatsSafe(this); }
    async getContactSafe(id) { return await helpers.getContactSafe(this, id); }
    
    async setupBroadcastCron() { await broadcast.setupBroadcastCron(this); }
    async broadcastToGroups(groupNamesArray, content) { await broadcast.broadcastToGroups(this, groupNamesArray, content); }
    
    async setupMigrationCron() { await migration.setupMigrationCron(this); }
    async processDailyMigration() { await migration.processDailyMigration(this); }
    
    async refreshNumberWithService(phone, prefix) { return await refresh.refreshNumberWithService(this, phone, prefix); }
    async initializeDefaultRefreshServices() { await refresh.initializeDefaultRefreshServices(this); }

    // --- Utilities ---

    async getSessionDir() { 
        const settings = await this.getSettings();
        const browserType = settings.browser_type || config.BROWSER_TYPE || "chromium";
        const isFirefox = browserType === "firefox";
        const dataPath = isFirefox ? path.join("bots_auth_firefox", this.id) : "bots_auth";
        return path.join(process.cwd(), dataPath, `session-${this.id}`); 
    }
    
    async cleanupBrowserSession() {
        const sessionDir = await this.getSessionDir();
        if (!fs.existsSync(sessionDir)) return;

        // Chromium locks
        for (const lockName of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) {
            const lockPath = path.join(sessionDir, lockName);
            try { if (fs.existsSync(lockPath)) fs.rmSync(lockPath, { force: true }); } catch (e) {}
        }

        // Firefox locks (parent.lock is common on Linux, .parentlock on Windows)
        const locks = ["parent.lock", "lock", ".parentlock"];
        
        const removeLocksRecursively = (dir) => {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    removeLocksRecursively(fullPath);
                } else if (locks.includes(entry.name)) {
                    try { fs.rmSync(fullPath, { force: true }); } catch (e) {}
                }
            }
        };

        try { removeLocksRecursively(sessionDir); } catch (e) {}
    }

    stopTasks() {
        this.log("info", "Cleaning up all existing tasks...");
        [this.broadcastTasks, this.migrationTasks, this.backupTasks].forEach(tasks => {
            if (tasks) tasks.forEach(t => { try { t.stop(); } catch(e) {} });
        });
        this.broadcastTasks = []; this.migrationTasks = []; this.backupTasks = [];
    }

    normalizeScheduleEntries(schedules, botDoc) {
        const fallbackMessage = botDoc?.files?.message || "";
        const normalized = [];
        for (const schedule of schedules) {
            const cronList = Array.isArray(schedule.cron) ? schedule.cron.filter(Boolean) : [];
            const message = schedule.message || fallbackMessage;
            if (schedule.group) {
                normalized.push({ _id: schedule._id, name: schedule.name || "", group: schedule.group, cron: cronList, message, enabled: schedule.enabled !== false });
                continue;
            }
            const legacyGroups = Array.isArray(schedule.groups) ? schedule.groups.filter(Boolean) : [];
            for (const group of legacyGroups) {
                normalized.push({ _id: schedule._id, name: schedule.name || group, group, cron: cronList, message, enabled: schedule.enabled !== false });
            }
        }
        return normalized;
    }

    async setupBackupCron() {
        const settings = await this.getSettings();
        const sched = settings.backup_schedule || config.BACKUP_SCHEDULE;
        const backupNumber = settings.backup_number || config.BACKUP_NUMBER;
        if (this.backupTasks) this.backupTasks.forEach(task => { try { task.stop(); } catch(e) {} });
        this.backupTasks = [];
        if (!sched || !backupNumber) return;
        const task = cron.schedule(sched, () => this.performBackup(), { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
        this.backupTasks.push(task);
        this.log("info", `Backup scheduled: ${sched}`);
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
        if (this.status !== "ready") return { error: "Bot not ready" };
        try {
            const settings = await this.getSettings();
            const backupNumber = settings.backup_number || config.BACKUP_NUMBER;
            if (!backupNumber) return { error: "No backup number" };
            this.log("info", "📦 Generating backup...");
            const archiver = require("archiver");
            const { MessageMedia } = require("whatsapp-web.js");
            const ExcludedMember = require("./models/ExcludedMember");
            const MigrationState = require("./models/MigrationState");
            const backupFilename = `backup_${this.id}_${new Date().toISOString().replace(/[:.]/g, "-")}.zip`;
            const backupPath = path.join(process.cwd(), backupFilename);
            const output = fs.createWriteStream(backupPath);
            const archive = archiver("zip", { zlib: { level: 9 } });
            const promise = new Promise((resolve, reject) => { output.on("close", resolve); archive.on("error", reject); });
            archive.pipe(output);
            const botDoc = await Bot.findOne({ platformId: this.id });
            const schedules = await Schedule.find({ botId: this._mongoId });
            const excluded = await ExcludedMember.find({ botId: this._mongoId });
            const state = await MigrationState.findOne({ botId: this._mongoId });
            archive.append(JSON.stringify(botDoc, null, 2), { name: "bot_info.json" });
            archive.append(JSON.stringify(schedules, null, 2), { name: "schedules.json" });
            archive.append(JSON.stringify(excluded, null, 2), { name: "excluded_members.json" });
            archive.append(JSON.stringify(state, null, 2), { name: "migration_state.json" });
            archive.append(JSON.stringify(settings, null, 2), { name: "user_settings.json" });
            await archive.finalize(); await promise;
            const media = MessageMedia.fromFilePath(backupPath);
            let tid = backupNumber.includes("@") ? backupNumber : `${backupNumber}@c.us`;
            await this.client.sendMessage(tid, media, { caption: `📦 Backup for ${this.name}\n📅 ${new Date().toLocaleString()}` });
            this.log("success", "✅ Backup sent successfully!");
            fs.unlinkSync(backupPath); return { success: true };
        } catch (err) { this.log("error", "❌ Backup failed: " + err.message); return { error: err.message }; }
    }

    hasExcludedKeyword(name, excludedKeywords) {
        const nameLower = (name || "").toLowerCase();
        for (const keyword of excludedKeywords) if (nameLower.includes(keyword)) return true;
        return false;
    }
}

module.exports = BotInstance;
