const cron = require("node-cron");
const config = require("../config");
const utils = require("../utils");
const Bot = require("../models/Bot");
const ExcludedMember = require("../models/ExcludedMember");
const ExclusionKeyword = require("../models/ExclusionKeyword");
const MigrationState = require("../models/MigrationState");

async function setupMigrationCron(bot) {
    const settings = await bot.getSettings();
    const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;

    if (bot.migrationTasks) {
        bot.migrationTasks.forEach(task => {
            try { task.stop(); } catch(e) {}
        });
    }
    bot.migrationTasks = [];

    const task = cron.schedule(sched, async () => {
        // Stagger migration start to avoid collisions with broadcasts
        await new Promise(r => setTimeout(r, Math.floor(Math.random() * 30000))); // 0-30s delay
        bot.processDailyMigration();
    }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
    bot.migrationTasks.push(task);
    bot.log("info", `Migration scheduled: ${sched}`);
}

async function processDailyMigration(bot) {
    try {
        bot.log("info", `🚀 Starting scheduled migration process...`);
        // Guard: Don't run migration if client isn't ready
        if (!bot.client || !bot.client.pupPage) {
            if (config.IS_DEBUG) bot.log("info", "Migration skipped: WhatsApp client not ready");
            return;
        }

        const settings = await bot.getSettings();
        bot.log("info", `Migration Settings: separate_read=${settings.enable_separate_read_bot}, read_id=${settings.reading_bot_id}, add_id=${settings.adding_bot_id}`);

        const isEnabled = settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION;
        const maxDaily = settings.max_daily_additions || config.MAX_DAILY_ADDITIONS;
        const ignoreFirstN = parseInt(settings.ignore_first_n) || 0;
        const maxPerRun = settings.max_per_run || 5;
        const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;
        const trackHistory = settings.track_migration_history !== false;
        const autoExcludeFailed = settings.auto_exclude_failed || false;

        if (!isEnabled) {
            if (config.IS_DEBUG) bot.log("info", "Migration skipped: Feature disabled in user settings.");
            return;
        }
        
        const botDoc = await Bot.findOne({ platformId: bot.id });
        if (!botDoc) return;

        const targetName = botDoc.files.target_group.split('\n')[0]?.trim(); // One line
        if (!targetName) {
            bot.log("warn", "Migration skipped: Target group not configured in editor.");
            return;
        }

        // Get bot instances
        const addingBot = await bot.getAddingBotInstance();
        const readingBot = await bot.getReadingBotInstance();

        // Load source groups for both bots
        const sourceNamesSelf = botDoc.files.source_groups.split('\n').filter(l => l.trim());
        let sourceNamesReading = [];
        
        if (readingBot.id !== addingBot.id) {
            const readingBotDoc = await Bot.findOne({ platformId: readingBot.id });
            if (readingBotDoc && readingBotDoc.files && readingBotDoc.files.source_groups) {
                sourceNamesReading = readingBotDoc.files.source_groups.split('\n').filter(l => l.trim());
                bot.log("info", `Migration: Loaded ${sourceNamesReading.length} source groups for reading bot (${readingBot.name})`);
            }
        }

        if (sourceNamesSelf.length === 0 && sourceNamesReading.length === 0) {
            bot.log("warn", "Migration skipped: No source groups configured for either adding or reading bot.");
            return;
        }

        let state = await MigrationState.findOne({ botId: bot._mongoId, targetGroup: targetName });
        if (!state) {
            try {
                state = await MigrationState.findOneAndUpdate(
                    { botId: bot._mongoId, targetGroup: targetName },
                    { botId: bot._mongoId, targetGroup: targetName, dailyCount: 0, processedIds: [] },
                    { upsert: true, new: true }
                );
            } catch (e) {
                if (e.code === 11000) {
                    state = await MigrationState.findOne({ botId: bot._mongoId, targetGroup: targetName });
                    if (!state) {
                        bot.log("error", `Migration: Unable to create or retrieve MigrationState: ${e.message}`);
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
            bot.log("warn", `Migration: Daily limit reached (${maxDaily}) for ${targetName}`);
            await state.save();
            return;
        }

        const remainingRuns = utils.getRemainingRunsToday(sched);
        const batchSize = Math.max(1, Math.floor((maxDaily - state.dailyCount) / remainingRuns));
        const finalBatchSizeBeforeCap = Math.min(batchSize, maxDaily - state.dailyCount);
        const maxBatchSize = Math.min(finalBatchSizeBeforeCap, maxPerRun);

        const excludedDocs = await ExcludedMember.find({ botId: bot._mongoId });
        const excludedNumbers = new Set(excludedDocs.map(e => e.number));

        // Load exclusion keywords
        const keywordDocs = await ExclusionKeyword.find({ botId: bot._mongoId });
        const excludedKeywords = new Set(keywordDocs.map(k => k.keyword.toLowerCase()));

        // Get chats from both bots to maximize reach
        const addingChats = await addingBot.getChatsSafe();
        const readingChats = (addingBot.id === readingBot.id) ? addingChats : await readingBot.getChatsSafe();
        
        // The Target Group MUST be accessible by the Adding Bot
        let targetGroup = addingChats.find(c => c.isGroup && c.name === targetName);
        if (!targetGroup) {
            bot.log("error", `Migration: Target group "${targetName}" not found on WhatsApp for the adding bot (${addingBot.name}).`);
            return;
        }
        
        bot.log("info", `Migration: Found target group "${targetName}" (ID: ${targetGroup.id._serialized}) on bot "${addingBot.name}"`);

        // Ensure target participants are loaded (from adding bot)
        if (!targetGroup.participants || targetGroup.participants.length === 0) {
            try {
                bot.log("info", `Migration: Attempting to refresh target participants...`);
                targetGroup = await addingBot.client.getChatById(targetGroup.id._serialized);
            } catch (e) {
                bot.log("warn", `Migration: Could not fetch participants for target group: ${e.message}`);
            }
        }

        bot.log("info", `Migration: Found ${addingChats.length} chats on Adding Bot, ${readingChats.length} chats on Reading Bot`);

        // Get Candidates from source groups (searching BOTH bots)
        let candidatesFromSelf = [];
        let candidatesFromReadingBot = [];
        
        // Use maps to store source info: id -> { botName, groupName }
        let candidateSourceInfo = new Map();

        // Get Candidates from Adding Bot source groups
        for (const name of sourceNamesSelf) {
            let selfGroup = addingChats.find(c => c.isGroup && c.name === name);
            if (selfGroup) {
                bot.log("info", `Migration: Source group "${name}" FOUND on adding bot (${addingBot.name})`);
                if (!selfGroup.participants || selfGroup.participants.length === 0) {
                    try { selfGroup = await addingBot.client.getChatById(selfGroup.id._serialized); } catch (e) {}
                }
                if (selfGroup.participants && selfGroup.participants.length > 0) {
                    const participants = selfGroup.participants.slice(ignoreFirstN);
                    let count = 0;
                    participants.forEach(p => { 
                        if (!p.isAdmin && !p.isSuperAdmin) {
                            const id = p.id._serialized;
                            if (!candidateSourceInfo.has(id)) {
                                candidatesFromSelf.push(id);
                                candidateSourceInfo.set(id, { botName: addingBot.name, groupName: name });
                                count++;
                            }
                        }
                    });
                    bot.log("info", `Migration: Gathered ${count} potential candidates from "${name}" (Adding Bot)`);
                }
            } else {
                bot.log("info", `Migration: Source group "${name}" not in adding bot's list.`);
            }
        }

        // Get Candidates from Reading Bot source groups (searching separate reading bot if applicable)
        if (readingBot.id !== addingBot.id) {
            for (const name of sourceNamesReading) {
                let otherGroup = readingChats.find(c => c.isGroup && c.name === name);
                if (otherGroup) {
                    bot.log("info", `Migration: Source group "${name}" FOUND on reading bot (${readingBot.name})`);
                    if (!otherGroup.participants || otherGroup.participants.length === 0) {
                        try { otherGroup = await readingBot.client.getChatById(otherGroup.id._serialized); } catch (e) {}
                    }
                    if (otherGroup.participants && otherGroup.participants.length > 0) {
                        const participants = otherGroup.participants.slice(ignoreFirstN);
                        let count = 0;
                        participants.forEach(p => { 
                            if (!p.isAdmin && !p.isSuperAdmin) {
                                const id = p.id._serialized;
                                if (!candidateSourceInfo.has(id)) {
                                    candidatesFromReadingBot.push(id);
                                    candidateSourceInfo.set(id, { botName: readingBot.name, groupName: name });
                                    count++;
                                }
                            }
                        });
                        bot.log("info", `Migration: Gathered ${count} potential candidates from "${name}" (Reading Bot)`);
                    }
                } else {
                    bot.log("info", `Migration: Source group "${name}" NOT FOUND on reading bot (${readingBot.name})`);
                }
            }
        }

        const targetMemberIds = new Set((targetGroup.participants || []).map(p => p.id._serialized));
        
        const filterEligible = (ids) => ids.filter(id => {
            const num = id.replace("@c.us", "");
            const isCorrectRegion = (num.startsWith("970") || num.startsWith("972"));
            return isCorrectRegion && !state.processedIds.includes(id) && !targetMemberIds.has(id) && !excludedNumbers.has(num);
        });

        let eligibleFromSelf = filterEligible(candidatesFromSelf);
        let eligibleFromReadingBot = filterEligible(candidatesFromReadingBot);

        if (eligibleFromSelf.length === 0 && eligibleFromReadingBot.length === 0) {
            bot.log("info", "Migration: No eligible candidates found in any source groups.");
            return;
        }

        bot.log("info", `Migration: Eligible members found - Self: ${eligibleFromSelf.length}, Reading Bot (${readingBot.name}): ${eligibleFromReadingBot.length}`);

        // Implement 50/50 Strategy
        let finalIds = [];
        let selfIdx = 0, readIdx = 0;
        
        while (finalIds.length < maxBatchSize && (selfIdx < eligibleFromSelf.length || readIdx < eligibleFromReadingBot.length)) {
            // Try to take from reading bot first to respect the 50/50 priority
            if (readIdx < eligibleFromReadingBot.length && finalIds.length < maxBatchSize) {
                finalIds.push(eligibleFromReadingBot[readIdx++]);
            }
            if (selfIdx < eligibleFromSelf.length && finalIds.length < maxBatchSize) {
                finalIds.push(eligibleFromSelf[selfIdx++]);
            }
        }

        bot.log("info", `Migration: Processing batch of ${finalIds.length} using 50/50 strategy.`);

        let added = 0;
        for (const id of finalIds) {
            try {
                const source = candidateSourceInfo.get(id);
                const name = await bot.getContactSafe(id);
                
                if (bot.hasExcludedKeyword(name, excludedKeywords)) {
                    bot.log("info", `⏭️ Skipped: ${name} (contains excluded keyword)`);
                    state.processedIds.push(id);
                    continue;
                }
                
                bot.log("info", `[Source] From "${source.botName}" group "${source.groupName}"`);
                bot.log("info", `Adding: ${name} (${id.split('@')[0]})`);
                bot.log("info", `[Action] Bot "${addingBot.name}" is sending the ADD command to WhatsApp...`);
                
                // Refresh targetGroup reference before each operation to prevent detached frame errors
                let freshTargetGroup = targetGroup;
                try {
                    freshTargetGroup = await addingBot.client.getChatById(targetGroup.id._serialized);
                } catch (e) {
                    bot.log("warn", `Failed to refresh target group reference: ${e.message}. Using cached reference.`);
                }
                
                // Attempt to add participant - returns object with result codes per participant
                const addResult = await freshTargetGroup.addParticipants([id]);
                
                // Handle different response types
                let participantResult = null;
                
                if (typeof addResult === 'string') {
                    // Error message returned as string
                    if (addResult.includes("no admin rights")) {
                        bot.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${addResult}`);
                        bot.log("error", `Adding bot must be an ADMIN in group "${targetName}" to add members!`);
                        break; // Exit loop - can't proceed without admin rights
                    } else {
                        bot.log("error", `Unexpected error for ${id}: ${addResult}`);
                        state.processedIds.push(id);
                        if (autoExcludeFailed) {
                            await ExcludedMember.create({
                                botId: bot._mongoId,
                                number: id.replace("@c.us", ""),
                                name: name,
                                groups: [targetName]
                            }).catch(() => {});
                        }
                        await state.save();
                        continue;
                    }
                } else if (typeof addResult === 'object' && addResult !== null) {
                    participantResult = addResult[id]; // Get result for this specific participant
                }
                
                if (!participantResult) {
                    bot.log("warn", `No result returned for ${id}. Full result: ${JSON.stringify(addResult)}`);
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
                    bot.log("success", `Successfully added ${name} (${id.split('@')[0]}) to ${targetName}`);
                    await state.save();

                    // Record in History if enabled
                    if (trackHistory) {
                        const MigrationHistory = require("../models/MigrationHistory");
                        await MigrationHistory.create({
                            botId: bot._mongoId,
                            number: id.replace("@c.us", ""),
                            name: name,
                            timestamp: new Date()
                        }).catch(() => {});
                    }
                } else {
                    // Failed with specific code
                    bot.log("warn", `Unable to add ${name} (${id.split('@')[0]}): ${code} - ${message}`);
                    state.processedIds.push(id); // Mark as processed so we don't retry
                    
                    // Auto exclude if enabled
                    if (autoExcludeFailed) {
                        await ExcludedMember.create({
                            botId: bot._mongoId,
                            number: id.replace("@c.us", ""),
                            name: name,
                            groups: [targetName]
                        }).catch(() => {});
                    }
                    await state.save();
                }

                await utils.delay(config.DELAY_MIN_MS);
            } catch (e) { 
                if (e.message && e.message.includes("no admin rights")) {
                    bot.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${e.message}`);
                    bot.log("error", `Adding bot must be an ADMIN in group "${targetName}" to add members!`);
                    break; // Stop migration - can't proceed without admin rights
                }
                bot.log("error", `Failed to add ${id}: ${e.message}`);
                state.processedIds.push(id);
                
                // Auto exclude if enabled
                if (autoExcludeFailed) {
                    await ExcludedMember.create({
                        botId: bot._mongoId,
                        number: id.replace("@c.us", ""),
                        name: await bot.getContactSafe(id),
                        groups: [targetName]
                    }).catch(() => {});
                }
                await state.save();
            }
        }
        bot.log("success", `Migration: Successfully added ${added} members.`);
        await state.save();

    } catch (e) { bot.log("error", "Migration Error: " + e.message); }
}

module.exports = {
    setupMigrationCron,
    processDailyMigration
};
