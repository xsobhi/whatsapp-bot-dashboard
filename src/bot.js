const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const cron = require("node-cron");
const fs = require("fs");
const path = require("path");
const archiver = require("archiver");
const config = require("./config");
const utils = require("./utils");
const logger = require("./logger");

let client;
let io;
let lastQrCode = null;
let currentStatus = "disconnected";
let isRestarting = false;

const contactCache = new Map();

function init(socketIo) {
    io = socketIo;
    logger.setIo(io);
    initializeClient();
}

function initializeClient(clientId = "client-v2") {
    if (isRestarting) return;
    logger.info(`Initializing WhatsApp Client (${clientId})...`);
    try {
        client = new Client({
            authStrategy: new LocalAuth({ clientId: clientId }),
            puppeteer: {
                headless: true,
                args: [
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                    "--no-first-run",
                    "--no-zygote",
                    `--user-data-dir=/home/ubuntu/whatsapp-bot/.wwebjs_auth/session-${clientId}`
                ]
            },
        });
        setupEvents();
        client.initialize().catch(err => {
            logger.error("Client Init Error:", err);
            restartClient();
        });
    } catch (err) {
        logger.error("Setup Error:", err);
        setTimeout(initializeClient, 5000);
    }
}

async function restartClient() {
    if (isRestarting) return;
    isRestarting = true;
    logger.warn("🔄 Restarting WhatsApp Client...");
    currentStatus = "restarting";
    if (io) io.emit('status', 'restarting');
    try {
        if (client) {
            await client.destroy();
            logger.info("✅ Session destroyed.");
        }
    } catch (err) { logger.error("Destroy Error:", err); }
    client = null;
    lastQrCode = null;
    setTimeout(() => { isRestarting = false; initializeClient(); }, 5000);
}

function getState() { return { status: currentStatus, qr: lastQrCode }; }

function setupEvents() {
    client.on("qr", async (qr) => {
        qrcode.generate(qr, { small: true });
        try {
            const url = await QRCode.toDataURL(qr);
            lastQrCode = url;
            currentStatus = "disconnected"; 
            if (io) io.emit('qr', url);
        } catch (err) { logger.error("QR Error", err); }
    });
    client.on("loading_screen", (percent, message) => {
        currentStatus = "loading"; 
        if (io) io.emit('status', 'loading');
    });
    client.on("authenticated", () => {
        currentStatus = "authenticated";
        if (io) io.emit('status', 'authenticated');
    });
    client.on("ready", () => {
        logger.success("Bot Ready!");
        currentStatus = "ready";
        if (io) io.emit('status', 'ready');
        setTimeout(() => {
            setupBroadcastCron();
            setupMigrationCron();
            setupBackupCron();
        }, 5000);
    });
    client.on("disconnected", () => restartClient());
}

async function getChatsSafe() {
    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            if (!client) throw new Error("Client is not initialized");
            if (!client.pupPage) throw new Error("Puppeteer is not ready");
            return await client.getChats();
        } catch (err) {
            if (err.message.includes("detached") || err.message.includes("closed")) {
                restartClient();
                throw new Error("Puppeteer crashed");
            }
            if (attempt === maxRetries) throw err;
            await utils.delay(2000);
        }
    }
}

async function getContactSafe(id) {
    if (contactCache.has(id)) return contactCache.get(id);
    try {
        // Fast path: check if we can get it without a heavy call
        const contact = await client.getContactById(id);
        const name = contact.name || contact.pushname || id.split("@")[0];
        contactCache.set(id, name);
        return name;
    } catch (e) { return id.split("@")[0]; }
}

function setupBroadcastCron() {
    const schedules = utils.getJsonFile(config.FILES.SCHEDULES);
    if (!schedules || !Array.isArray(schedules)) return;
    schedules.forEach((schedule) => {
        if (!schedule.enabled) return;
        schedule.cron.forEach((time) => {
            cron.schedule(time, async () => {
                if (!config.ENABLE_BROADCASTS) return;
                const msg = utils.getFileContent(config.FILES.MESSAGE);
                const allEnabledGroups = utils.getListFromFile(config.FILES.GROUPS);
                let targets = schedule.groups.includes("*") ? allEnabledGroups : schedule.groups.filter(g => allEnabledGroups.includes(g));
                if (targets.length > 0 && msg) await broadcastToGroups(targets, msg);
            }, { scheduled: true, timezone: config.TIMEZONE });
        });
    });
}

async function broadcastToGroups(groupNamesArray, content) {
    try {
        if (!client) {
            logger.warn("Broadcast skipped: Client not initialized");
            return;
        }
        const chats = await getChatsSafe();
        const allGroups = chats.filter((chat) => chat.isGroup);
        for (const targetName of groupNamesArray) {
            const targetGroup = allGroups.find((chat) => chat.name === targetName);
            if (targetGroup) {
                await targetGroup.sendMessage(content);
                logger.success(`Broadcast: ${targetName}`);
            } else {
                logger.warn(`Group not found for broadcast: ${targetName}`);
            }
        }
    } catch (error) { 
        logger.error("Broadcast Error", error); 
    }
}

function setupMigrationCron() {
    cron.schedule(config.MIGRATION_SCHEDULE, () => processDailyMigration(), { scheduled: true, timezone: config.TIMEZONE });
}

async function processDailyMigration() {
    try {
        if (!config.ENABLE_MEMBER_MIGRATION) return;
        let state = utils.getMigrationState(config.FILES.MIGRATION_STATE);
        const today = new Date().toISOString().split("T")[0];
        if (state.lastRun !== today) { state.dailyCount = 0; state.lastRun = today; }
        if (state.dailyCount >= config.MAX_DAILY_ADDITIONS) return;

        const sourceNames = utils.getListFromFile(config.FILES.SOURCE_GROUPS);
        const targetName = utils.getSingleLineFromFile(config.FILES.TARGET_GROUP);
        const excludedList = utils.getJsonFile(config.FILES.EXCLUDED_MEMBERS) || [];
        const excludedNumbers = new Set(excludedList.map(e => String(e.number)));

        const chats = await getChatsSafe();
        const targetGroup = chats.find(c => c.isGroup && c.name === targetName);
        if (!targetGroup) return;

        let candidates = new Set();
        for (const name of sourceNames) {
            const group = chats.find(c => c.isGroup && c.name === name);
            if (group) group.participants.forEach(p => { if (!p.isAdmin) candidates.add(p.id._serialized); });
        }

        const targetMemberIds = new Set(targetGroup.participants.map(p => p.id._serialized));
        const finalIds = Array.from(candidates).filter(id => {
            const num = id.replace("@c.us", "");
            return (num.startsWith("970") || num.startsWith("972")) && !state.processedIds.includes(id) && !targetMemberIds.has(id) && !excludedNumbers.has(num);
        });

        let added = 0;
        let batchSize = Math.min(10, config.MAX_DAILY_ADDITIONS - state.dailyCount);

        for (let i = 0; i < finalIds.length && added < batchSize; i++) {
            const id = finalIds[i];
            try {
                const name = await getContactSafe(id);
                logger.info(`Adding: ${name}`);
                await targetGroup.addParticipants([id]);
                state.processedIds.push(id);
                state.dailyCount++;
                added++;
                utils.saveMigrationState(config.FILES.MIGRATION_STATE, state);
                await utils.delay(config.DELAY_MIN_MS);
            } catch (e) { state.processedIds.push(id); utils.saveMigrationState(config.FILES.MIGRATION_STATE, state); }
        }
    } catch (e) { logger.error("Migration Error", e); }
}

function setupBackupCron() {
    if (!config.BACKUP_SCHEDULE || !config.BACKUP_NUMBER) return;
    cron.schedule(config.BACKUP_SCHEDULE, () => performBackup(), { scheduled: true, timezone: config.TIMEZONE });
}

async function performBackup() {
    if (currentStatus !== "ready") return;
    logger.info("📦 Backup starting...");
    const backupPath = path.join(process.cwd(), "backup.zip");
    const output = fs.createWriteStream(backupPath);
    const archive = archiver("zip", { zlib: { level: 9 } });

    output.on("close", async () => {
        try {
            const media = MessageMedia.fromFilePath(backupPath);
            let tid = config.BACKUP_NUMBER.includes("@") ? config.BACKUP_NUMBER : `${config.BACKUP_NUMBER}@c.us`;
            await client.sendMessage(tid, media, { caption: `📦 Backup: ${new Date().toLocaleString()}` });
            logger.success("✅ Backup sent!");
            fs.unlinkSync(backupPath);
        } catch (err) { logger.error("❌ Backup failed", err); }
    });
    archive.pipe(output);
    config.EDITABLE_FILES.forEach(f => { if (fs.existsSync(f)) archive.file(f, { name: f }); });
    archive.file("settings.json", { name: "settings.json" });
    await archive.finalize();
}

async function getAllGroupMembers() {
    try {
        const chats = await getChatsSafe();
        const groups = chats.filter(c => c.isGroup);
        const members = [];
        
        logger.info(`📦 Exporting members from ${groups.length} groups...`);

        for (const chat of groups) {
            for (const p of chat.participants) {
                // Optimization: Don't call getContactById for every single member during export
                // unless we want absolute accuracy. We'll use IDs if not in cache.
                // Or, we fetch in tiny chunks if needed.
                const id = p.id._serialized;
                const name = contactCache.get(id) || id.split("@")[0];

                members.push({
                    name: name,
                    number: id.replace("@c.us", ""),
                    group: chat.name,
                    isAdmin: p.isAdmin || p.isSuperAdmin ? "Yes" : "No"
                });
            }
        }
        return members;
    } catch (err) { logger.error("Export Logic Error", err); return []; }
}

async function addExcludedMember(number, name = "Imported") {
    const list = utils.getJsonFile(config.FILES.EXCLUDED_MEMBERS) || [];
    const normalized = number.replace(/[^0-9]/g, "");
    if (!list.some(e => String(e.number) === normalized)) {
        list.push({ number: normalized, name, date: new Date().toISOString() });
        utils.saveJsonFile(config.FILES.EXCLUDED_MEMBERS, list);
        return true;
    }
    return false;
}

async function getGroups() { try { const chats = await getChatsSafe(); return chats.filter(c => c.isGroup).map(c => ({ name: c.name, id: c.id._serialized })); } catch (e) { return []; } }
async function getMemberInfo(number) {
    try {
        let id = number.includes("@") ? number : `${number}@c.us`;
        const name = await getContactSafe(id);
        const chats = await getChatsSafe();
        const groups = chats.filter(c => c.isGroup && c.participants.some(p => p.id._serialized === id)).map(c => c.name);
        return { name, groups };
    } catch (e) { return { name: "", groups: [] }; }
}

module.exports = { init, getGroups, getState, getMemberInfo, restartClient, getAllGroupMembers, addExcludedMember, performBackup };
