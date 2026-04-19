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

    const task = cron.schedule(sched, () => bot.processDailyMigration(), { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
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

        const sourceNames = botDoc.files.source_groups.split('\n').filter(l => l.trim());
        const targetName = botDoc.files.target_group.split('\n')[0]?.trim(); // One line
        
        if (!targetName || sourceNames.length === 0) {
            bot.log("warn", "Migration skipped: Source or Target groups not configured in editor.");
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

        // Get bot instances
        const addingBot = await bot.getAddingBotInstance();
        const readingBot = await bot.getReadingBotInstance();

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

        // Get Candidates from source groups (searching BOTH bots)
        let candidates = new Set();
        const allAvailableChats = [...addingChats];
        // Add unique chats from reading bot
        readingChats.forEach(rc => {
            if (!allAvailableChats.find(ac => ac.id._serialized === rc.id._serialized)) {
                allAvailableChats.push(rc);
            }
        });

        for (const name of sourceNames) {
            // Find group in the combined list
            let group = allAvailableChats.find(c => c.isGroup && c.name === name);
            
            if (group) {
                // We need participants. If not there, try to fetch from the bot that owns this group
                if (!group.participants || group.participants.length === 0) {
                    try {
                        const ownerBot = readingChats.find(rc => rc.id._serialized === group.id._serialized) ? readingBot : addingBot;
                        group = await ownerBot.client.getChatById(group.id._serialized);
                    } catch (e) {
                        bot.log("warn", `Migration: Could not fetch participants for source group "${name}": ${e.message}`);
                    }
                }

                if (group.participants && group.participants.length > 0) {
                    // Ignore first N members
                    const participants = group.participants.slice(ignoreFirstN);
                    participants.forEach(p => { 
                        if (!p.isAdmin && !p.isSuperAdmin) candidates.add(p.id._serialized); 
                    });
                    bot.log("info", `Migration: Found ${participants.length} candidates in source group "${name}"`);
                } else {
                    bot.log("warn", `Migration: Group "${name}" has no participants loaded.`);
                }
            } else {
                bot.log("warn", `Migration: Source group "${name}" not found.`);
            }
        }

        if (candidates.size === 0) {
            bot.log("info", "Migration: No candidates found in source groups.");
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
            bot.log("info", `Migration: No new eligible members found (Total candidates: ${candidates.size}).`);
            return;
        }

        bot.log("info", `Migration: Processing batch of ${maxBatchSize} (Remaining runs today: ${remainingRuns}, Daily progress: ${state.dailyCount}/${maxDaily}, Eligible: ${finalIds.length})`);

        let added = 0;
        for (let i = 0; i < finalIds.length && added < maxBatchSize; i++) {
            const id = finalIds[i];
            try {
                const name = await bot.getContactSafe(id);
                
                // Check if name contains excluded keywords
                if (bot.hasExcludedKeyword(name, excludedKeywords)) {
                    bot.log("info", `⏭️ Skipped: ${name} (contains excluded keyword)`);
                    state.processedIds.push(id);
                    await state.save();
                    continue;
                }
                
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
