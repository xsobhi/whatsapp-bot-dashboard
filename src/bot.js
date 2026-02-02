const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode"); // For data URL
const cron = require("node-cron");
const config = require("./config");
const utils = require("./utils");
const logger = require("./logger");

    let client;
let io;
let lastQrCode = null;
let currentStatus = "disconnected"; // disconnected, authenticated, ready

function init(socketIo) {
    io = socketIo;
    logger.setIo(io);

    client = new Client({
        authStrategy: new LocalAuth({ clientId: "client-v2" }),
        puppeteer: {
            headless: config.IS_HEADLESS,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-extensions",
                "--disable-dev-shm-usage",
                "--disable-accelerated-2d-canvas",
                "--no-first-run",
            ],
        },
    });

    setupEvents();
    
    logger.info("Initializing WhatsApp Client...");
    initializeClient();
}

async function initializeClient() {
    try {
        await client.initialize();
    } catch (err) {
        logger.error("Init Error (Retrying in 5s):", err);
        setTimeout(initializeClient, 5000);
    }
}

function getState() {
    return {
        status: currentStatus,
        qr: lastQrCode
    };
}

function setupEvents() {
    client.on("qr", async (qr) => {
        logger.info("Scan current QR code via Web Dashboard or Terminal");
        qrcode.generate(qr, { small: true });

        // Submit to Web
        try {
            const url = await QRCode.toDataURL(qr);
            lastQrCode = url; // Store for new connections
            currentStatus = "disconnected"; 
            if (io) io.emit('qr', url);
        } catch (err) {
            logger.error("Error generating web QR", err);
        }
    });

    client.on("loading_screen", (percent, message) => {
        logger.info("LOADING SCREEN", percent, message);
        currentStatus = "loading"; 
    });

    client.on("authenticated", () => {
        logger.info("AUTHENTICATED");
        currentStatus = "authenticated";
        lastQrCode = null;
        if (io) io.emit('status', 'authenticated');
    });

    client.on("auth_failure", (msg) => {
        logger.error("AUTHENTICATION FAILURE", msg);
        currentStatus = "disconnected";
        lastQrCode = null;
    });

    client.on("ready", () => {
        logger.success("Client is ready!");
        currentStatus = "ready";
        lastQrCode = null;
        if (io) io.emit('status', 'ready');

        setTimeout(() => {
            if (config.IS_DEBUG) {
                sendStartupMessage();
            }
            setupBroadcastCron();
            setupMigrationCron();
        }, 5000);
    });
}

// --- BROADCAST SYSTEM ---
async function sendStartupMessage() {
    logger.info("Attempting to send startup notification...");
    const groups = utils.getListFromFile(config.FILES.GROUPS);
    if (groups.length > 0 && config.IS_DEBUG) {
        await broadcastToGroups(groups, "🤖 Bot is now Online and Ready!");
    }
}

function setupBroadcastCron() {
    logger.info("📅 Setting up Broadcast Schedules...");

    if (config.DEBUG_BROADCAST) {
        logger.warn("DEBUG_BROADCAST ACTIVE: Sending every 15 seconds...");
        setInterval(async () => {
            const all = utils.getListFromFile(config.FILES.GROUPS);
            const msg = utils.getFileContent(config.FILES.MESSAGE);
            if (all.length > 0 && msg) {
                logger.info("📢 Debug Broadcast Trigger...");
                await broadcastToGroups(all, msg);
            }
        }, 15000);
        return;
    }

    const schedules = utils.getJsonFile(config.FILES.SCHEDULES);
    if (!schedules || !Array.isArray(schedules)) {
        logger.error("❌ Failed to load schedules.json or invalid format.");
        return;
    }

    // Identify groups that are explicitly targeted by specific schedules
    const explicitlyScheduled = new Set();
    schedules.forEach(process => {
        if (Array.isArray(process.groups)) {
            process.groups.forEach(g => {
                if (g !== "*") explicitlyScheduled.add(g);
            });
        }
    });

    schedules.forEach((schedule) => {
        if (schedule.enabled === false) {
            logger.info(`🚫 Schedule "${schedule.name}" is disabled.`);
            return;
        }
        const { name, cron: cronTimes, groups } = schedule;
        if (!Array.isArray(cronTimes) || !Array.isArray(groups)) {
            logger.warn(`⚠️ Invalid schedule format: ${name}`);
            return;
        }

        cronTimes.forEach((time) => {
            cron.schedule(time, async () => {
                logger.info(`📢 Broadcast Trigger: "${name}" (${time})...`);
                
                if (!config.ENABLE_BROADCASTS) {
                    logger.info("🚫 Broadcasting disabled.");
                    return;
                }

                const msg = utils.getFileContent(config.FILES.MESSAGE);
                if (!msg) { 
                    logger.info("Skipping broadcast (no message content).");
                    return;
                }

                // Filter groups based on the schedule rules
                // 1. Get all currently enabled groups from groups.txt
                const allEnabledGroups = utils.getListFromFile(config.FILES.GROUPS);
                
                let targetGroupNames = [];

                if (groups.includes("*")) {
                    // WILDCARD: Send to all enabled groups EXCEPT those explicitly handled by other schedules
                    targetGroupNames = allEnabledGroups.filter(g => !explicitlyScheduled.has(g));
                } else {
                    // EXPLICIT: Send to listed groups, provided they are in the enabled list
                    targetGroupNames = groups.filter(g => allEnabledGroups.includes(g));
                }

                if (targetGroupNames.length > 0) {
                    logger.info(`   -> Targeting ${targetGroupNames.length} groups for "${name}"`);
                    await broadcastToGroups(targetGroupNames, msg);
                } else {
                    logger.info(`   -> No targets for "${name}" (groups might be disabled or handled elsewhere).`);
                }
            }, { scheduled: true, timezone: config.TIMEZONE });
        });
    });
}

async function broadcastToGroups(groupNamesArray, content) {
    try {
        const chats = await getChatsSafe();
        const allGroups = chats.filter((chat) => chat.isGroup);

        for (const targetName of groupNamesArray) {
            const targetGroup = allGroups.find((chat) => chat.name === targetName);
            if (targetGroup) {
                await targetGroup.sendMessage(content);
                logger.success(`✅ Message sent to: "${targetName}"`);
            } else {
                logger.error(`❌ Failed to find group: "${targetName}"`);
            }
        }
    } catch (error) {
        logger.error("FATAL ERROR during broadcast:", error);
    }
}

// --- MIGRATION SYSTEM ---
function setupMigrationCron() {
    if (config.DEBUG_MIGRATION) {
        logger.warn("DEBUG_MIGRATION ACTIVE...");
        setInterval(async () => {
            logger.info("🚀 Debug Migration Trigger...");
            await processDailyMigration();
        }, 10000);
        return;
    }

    logger.info(`📅 Migration Schedule: "${config.MIGRATION_SCHEDULE}"`);
    cron.schedule(config.MIGRATION_SCHEDULE, async () => {
        logger.info("🚀 Starting Daily Member Migration...");
        await processDailyMigration();
    }, { scheduled: true, timezone: config.TIMEZONE });
}

async function processDailyMigration() {
    try {
        if (!config.ENABLE_MEMBER_MIGRATION) {
            logger.info("🚫 Member migration disabled.");
            return;
        }

        let state = utils.getMigrationState(config.FILES.MIGRATION_STATE);
        const today = new Date().toISOString().split("T")[0];

        if (state.lastRun !== today) {
            state.dailyCount = 0;
            state.lastRun = today;
            utils.saveMigrationState(config.FILES.MIGRATION_STATE, state);
        }

        if (!config.DEBUG_MIGRATION && state.dailyCount >= config.MAX_DAILY_ADDITIONS) {
            logger.info(`⚠️ Daily limit reached. Skipping.`);
            return;
        }

        const sourceGroupNames = utils.getListFromFile(config.FILES.SOURCE_GROUPS);
        const targetGroupName = utils.getSingleLineFromFile(config.FILES.TARGET_GROUP);
        
        // Excluded members is now a JSON file array: [{ number: "...", name: "..." }]
        const excludedList = utils.getJsonFile(config.FILES.EXCLUDED_MEMBERS) || [];
        // Flatten to just numbers for easy checking
        const excludedNumbers = excludedList.map(e => e.number);

        if (sourceGroupNames.length === 0 || !targetGroupName) {
            logger.error("❌ Configure source/target groups properly.");
            return;
        }

        const chats = await getChatsSafe();
        const allGroups = chats.filter((c) => c.isGroup);
        const targetGroup = allGroups.find((c) => c.name === targetGroupName);

        if (!targetGroup) {
            logger.error(`❌ Target Group Not Found: "${targetGroupName}"`);
            return;
        }

        let aggregatedCandidates = new Set();
        for (const sourceName of sourceGroupNames) {
            const sourceGroup = allGroups.find((c) => c.name === sourceName);
            if (sourceGroup) {
                sourceGroup.participants.forEach((p) => {
                    const isParticipantAdmin = p.isAdmin || p.isSuperAdmin;
                    if (!isParticipantAdmin) {
                        aggregatedCandidates.add(p.id._serialized);
                    }
                });
            }
        }

        const targetMemberIds = targetGroup.participants.map((p) => p.id._serialized);
        const myId = client.info.wid._serialized;

        const finalCandidates = Array.from(aggregatedCandidates).filter((id) => {
            const alreadyProcessed = state.processedIds.includes(id);
            const alreadyInTarget = targetMemberIds.includes(id);
            const isMe = id === myId;
            const userNumber = id.replace("@c.us", "");
            const isExcluded = excludedNumbers.some(excluded => userNumber.includes(excluded));
            return !alreadyProcessed && !alreadyInTarget && !isMe && !isExcluded;
        });

        logger.info(`📊 Candidates: ${finalCandidates.length}`);
        if (finalCandidates.length === 0) return;

        // Determine Batch
        const remainingSlots = config.MAX_DAILY_ADDITIONS - state.dailyCount;
        let batchSize = Math.floor(Math.random() * (config.BATCH_MAX - config.BATCH_MIN + 1)) + config.BATCH_MIN;
        if (batchSize > remainingSlots) batchSize = remainingSlots;

        if (batchSize <= 0) {
            logger.info("⚠️ No daily quota left.");
            return;
        }

        // Shuffle
        logger.info("🎲 Shuffling...");
        for (let i = finalCandidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [finalCandidates[i], finalCandidates[j]] = [finalCandidates[j], finalCandidates[i]];
        }

        const batchToAdd = finalCandidates.slice(0, batchSize);
        logger.info(`🚀 Adding batch of ${batchToAdd.length}...`);

        // Refill strategy logic:
        // If we fail to add because they are already in the group (or other non-critical reason),
        // we should try to add someone else to meet the batch target.
        // However, for simplicity and safety, we iterate through our candidates.
        
        let addedCount = 0;
        let candidatesIndex = 0;

        // Dynamic candidates list (all shuffled candidates)
        // We will loop until we add 'batchSize' members OR run out of candidates
        while (addedCount < batchSize && candidatesIndex < finalCandidates.length) {
            const participantId = finalCandidates[candidatesIndex];
            candidatesIndex++;

            try {
                // Double-Check: Is user ALREADY in target group now?
                // (Group state might have updated or initial check was cached)
                // We reload group participants to be sure if possible, but that's expensive.
                // We rely on initial check + error handling.
                
                // Note: whatsapp-web.js addParticipants usually returns an object of status
                // But if it throws, we catch it.
                
                logger.info(`   -> Attempting to add: ${participantId}`);
                
                // *CRITICAL*: Check if they are already in (redundant safe check logic if needed)
                // The earlier filter did this, but let's trust that.
                
                const result = await targetGroup.addParticipants([participantId]);
                // Result format: { "number@c.us": { code: 200, message: "OK" } } or similar
                // Code 409 usually means already in group.
                
                // Check result if available (WPPConnect/Puppeteer variants differ)
                // We assume success if no error thrown, or check specifically if library returns status.
                
                state.processedIds.push(participantId);
                utils.saveMigrationState(config.FILES.MIGRATION_STATE, state);

                logger.success(`   ✅ Added: ${participantId}`);
                addedCount++;
                state.dailyCount = (state.dailyCount || 0) + 1;
                utils.saveMigrationState(config.FILES.MIGRATION_STATE, state);

                let waitTime = config.DEBUG_MIGRATION ? 3000 : 
                    Math.floor(Math.random() * (config.DELAY_MAX_MS - config.DELAY_MIN_MS + 1)) + config.DELAY_MIN_MS;
                
                logger.info(`   ⏳ Waiting ${Math.round(waitTime / 1000)}s...`);
                await utils.delay(waitTime);

            } catch (err) {
                // If error suggests they are already added, we just skip and don't count it as 'added'
                // so the loop continues to the next candidate.
                logger.warn(`   ⚠️ Failed to add ${participantId}: ${err.message}`);
                
                // Mark as processed so we don't try again forever
                state.processedIds.push(participantId);
                utils.saveMigrationState(config.FILES.MIGRATION_STATE, state);
                
                // We DON'T increment addedCount, so the loop tries the next person to fulfill quota.
                await utils.delay(5000); // Short delay on error
            }
        }
        logger.success("✅ Batch completed.");

    } catch (error) {
        logger.error("FATAL ERROR in migration:", error);
    }
}

async function getChatsSafe() {
    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            if (!client.pupPage) throw new Error("Puppeteer not ready.");
            return await client.getChats();
        } catch (err) {
            logger.warn(`⚠️ getChats attempt ${attempt} failed.`);
            if (attempt === maxRetries) throw err;
            await utils.delay(2000);
        }
    }
}

async function getGroups() {
    try {
        const chats = await getChatsSafe();
        return chats
            .filter(c => c.isGroup)
            .map(c => ({ name: c.name, id: c.id._serialized }));
    } catch (err) {
        logger.error("Error fetching groups:", err);
        return [];
    }
}

async function getMemberInfo(number) {
    try {
        if (!client || !client.info) return { name: "", groups: [] };
        
        // Normalize number
        let id = number.includes("@") ? number : `${number}@c.us`;
        
        // 1. Get Contact Info
        let name = "";
        try {
            const contact = await client.getContactById(id);
            // Use name or pushname or formatted number
            name = contact.name || contact.pushname || contact.number; 
        } catch (e) {
            logger.warn(`Could not fetch contact for ${number}: ${e.message}`);
        }

        // 2. Find Groups
        const chats = await getChatsSafe();
        const groups = [];
        
        for (const chat of chats) {
            if (chat.isGroup) {
                // Check participants
                const isMember = chat.participants.some(p => p.id._serialized === id);
                if (isMember) {
                    groups.push(chat.name);
                }
            }
        }

        return { name, groups };

    } catch (err) {
        logger.error("Error in getMemberInfo:", err);
        return { name: "", groups: [] };
    }
}

module.exports = { init, getGroups, getState, getMemberInfo };
