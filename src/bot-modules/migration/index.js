const cron = require("node-cron");
const config = require("../../config");
const utils = require("../../utils");
const Bot = require("../../models/Bot");
const ExcludedMember = require("../../models/ExcludedMember");
const ExclusionKeyword = require("../../models/ExclusionKeyword");

const { loadOrCreate, resetIfNewDay } = require("./state");
const { gatherFrom } = require("./candidates");
const { filterEligible, buildBatch } = require("./eligibility");
const { addBatch } = require("./add-loop");

async function setupMigrationCron(bot) {
    const settings = await bot.getSettings();
    const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;

    if (bot.migrationTasks) {
        bot.migrationTasks.forEach((t) => { try { t.stop(); } catch (e) {} });
    }
    bot.migrationTasks = [];

    const task = cron.schedule(sched, async () => {
        // Stagger to avoid colliding with broadcasts
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 30000)));
        bot.processDailyMigration();
    }, { scheduled: true, timezone: settings.timezone || config.TIMEZONE });
    bot.migrationTasks.push(task);
    bot.log("info", `Migration scheduled: ${sched}`);
}

async function readSourceNames(doc) {
    if (!doc?.files?.source_groups) return [];
    return doc.files.source_groups.split("\n").filter((l) => l.trim());
}

async function loadConfig(bot) {
    const settings = await bot.getSettings();
    const botDoc = await Bot.findOne({ platformId: bot.id });
    if (!botDoc) return null;
    const targetName = botDoc.files.target_group.split("\n")[0]?.trim();
    if (!targetName) {
        bot.log("warn", "Migration skipped: Target group not configured in editor.");
        return null;
    }
    return {
        settings,
        botDoc,
        targetName,
        isEnabled: settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION,
        maxDaily: settings.max_daily_additions || config.MAX_DAILY_ADDITIONS,
        ignoreFirstN: parseInt(settings.ignore_first_n) || 0,
        maxPerRun: settings.max_per_run || 5,
        sched: settings.migration_schedule || config.MIGRATION_SCHEDULE,
        trackHistory: settings.track_migration_history !== false,
        autoExcludeFailed: settings.auto_exclude_failed || false,
    };
}

async function loadExclusions(bot) {
    const [excludedDocs, keywordDocs] = await Promise.all([
        ExcludedMember.find({ botId: bot._mongoId }),
        ExclusionKeyword.find({ botId: bot._mongoId }),
    ]);
    return {
        excludedNumbers: new Set(excludedDocs.map((e) => e.number)),
        excludedKeywords: new Set(keywordDocs.map((k) => k.keyword.toLowerCase())),
    };
}

async function resolveTargetGroup(bot, addingBot, addingChats, targetName) {
    let target = addingChats.find((c) => c.isGroup && c.name === targetName);
    if (!target) {
        bot.log("error", `Migration: Target group "${targetName}" not found on adding bot (${addingBot.name}).`);
        return null;
    }
    bot.log("info", `Migration: Found target group "${targetName}" (ID: ${target.id._serialized}) on bot "${addingBot.name}"`);
    if (!target.participants || target.participants.length === 0) {
        try {
            bot.log("info", `Migration: Refreshing target participants...`);
            target = await addingBot.client.getChatById(target.id._serialized);
        } catch (e) {
            bot.log("warn", `Migration: Could not fetch target participants: ${e.message}`);
        }
    }
    return target;
}

async function processDailyMigration(bot) {
    try {
        bot.log("info", `🚀 Starting scheduled migration process...`);
        if (!bot.client || !bot.client.isReady) {
            if (config.IS_DEBUG) bot.log("info", "Migration skipped: client not ready");
            return;
        }

        const cfg = await loadConfig(bot);
        if (!cfg) return;
        bot.log("info", `Migration Settings: separate_read=${cfg.settings.enable_separate_read_bot}, read_id=${cfg.settings.reading_bot_id}, add_id=${cfg.settings.adding_bot_id}`);
        if (!cfg.isEnabled) {
            if (config.IS_DEBUG) bot.log("info", "Migration skipped: disabled in settings.");
            return;
        }

        const addingBot = await bot.getAddingBotInstance();
        const readingBot = await bot.getReadingBotInstance();
        const sourceNamesSelf = await readSourceNames(cfg.botDoc);
        let sourceNamesReading = [];
        if (readingBot.id !== addingBot.id) {
            const readingDoc = await Bot.findOne({ platformId: readingBot.id });
            sourceNamesReading = await readSourceNames(readingDoc);
            bot.log("info", `Migration: ${sourceNamesReading.length} source groups for reading bot (${readingBot.name})`);
        }
        if (sourceNamesSelf.length === 0 && sourceNamesReading.length === 0) {
            bot.log("warn", "Migration skipped: no source groups configured.");
            return;
        }

        const state = await loadOrCreate(bot, cfg.targetName);
        if (!state) return;
        resetIfNewDay(state);
        if (state.dailyCount >= cfg.maxDaily) {
            bot.log("warn", `Migration: Daily limit reached (${cfg.maxDaily}) for ${cfg.targetName}`);
            await state.save();
            return;
        }

        const remainingRuns = utils.getRemainingRunsToday(cfg.sched);
        const computed = Math.max(1, Math.floor((cfg.maxDaily - state.dailyCount) / remainingRuns));
        const maxBatchSize = Math.min(computed, cfg.maxDaily - state.dailyCount, cfg.maxPerRun);

        const { excludedNumbers, excludedKeywords } = await loadExclusions(bot);

        const addingChats = await addingBot.getChatsSafe();
        const readingChats = addingBot.id === readingBot.id ? addingChats : await readingBot.getChatsSafe();
        const targetGroup = await resolveTargetGroup(bot, addingBot, addingChats, cfg.targetName);
        if (!targetGroup) return;
        bot.log("info", `Migration: Found ${addingChats.length} chats on Adding Bot, ${readingChats.length} chats on Reading Bot`);

        const sourceInfo = new Map();
        const existing = new Set();
        const candidatesFromSelf = await gatherFrom(bot, addingBot, addingChats, sourceNamesSelf, cfg.ignoreFirstN, sourceInfo, existing);
        const candidatesFromReading = readingBot.id !== addingBot.id
            ? await gatherFrom(bot, readingBot, readingChats, sourceNamesReading, cfg.ignoreFirstN, sourceInfo, existing)
            : [];

        const targetMemberIds = new Set((targetGroup.participants || []).map((p) => p.id._serialized));
        const filterArgs = { targetMemberIds, processedIds: state.processedIds, excludedNumbers };
        const eligibleSelf = filterEligible(candidatesFromSelf, filterArgs);
        const eligibleReading = filterEligible(candidatesFromReading, filterArgs);

        if (eligibleSelf.length === 0 && eligibleReading.length === 0) {
            bot.log("info", "Migration: No eligible candidates found.");
            return;
        }
        bot.log("info", `Migration: Eligible - Self: ${eligibleSelf.length}, Reading (${readingBot.name}): ${eligibleReading.length}`);

        const batch = buildBatch(eligibleSelf, eligibleReading, maxBatchSize);
        bot.log("info", `Migration: Processing batch of ${batch.length} using 50/50 strategy.`);

        const added = await addBatch({
            bot, addingBot, targetGroup, targetName: cfg.targetName, batch, sourceInfo, state,
            opts: {
                excludedKeywords,
                autoExcludeFailed: cfg.autoExcludeFailed,
                trackHistory: cfg.trackHistory,
            },
        });
        bot.log("success", `Migration: Successfully added ${added} members.`);
        await state.save();
    } catch (e) {
        bot.log("error", "Migration Error: " + e.message);
    }
}

module.exports = { setupMigrationCron, processDailyMigration };
