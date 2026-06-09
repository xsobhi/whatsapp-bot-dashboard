import cron from "node-cron";
import config from "../../config";
import { getRemainingRunsToday } from "../../utils";
import Bot from "../../models/Bot";
import ExcludedMember from "../../models/ExcludedMember";
import ExclusionKeyword from "../../models/ExclusionKeyword";
import { loadOrCreate, resetIfNewDay } from "./state";
import { gatherFrom } from "./candidates";
import { filterEligible, buildBatch } from "./eligibility";
import { addBatch } from "./add-loop";
import type { BotLike } from "../../types/bot";

interface MigrationConfig {
    settings: Record<string, any>;
    botDoc: any;
    targetName: string;
    isEnabled: boolean;
    maxDaily: number;
    ignoreFirstN: number;
    maxPerRun: number;
    sched: string;
    trackHistory: boolean;
    autoExcludeFailed: boolean;
}

export async function setupMigrationCron(bot: BotLike): Promise<void> {
    const settings = await bot.getSettings();
    const sched = (settings.migration_schedule as string) || config.MIGRATION_SCHEDULE;

    if (bot.migrationTasks) bot.migrationTasks.forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
    bot.migrationTasks = [];

    const task = cron.schedule(sched, async () => {
        await new Promise<void>((r) => setTimeout(r, Math.floor(Math.random() * 30000)));
        bot.processDailyMigration();
    }, { timezone: (settings.timezone as string) || config.TIMEZONE } as object);
    bot.migrationTasks.push(task as unknown as { stop(): void });
    bot.log("info", `Migration scheduled: ${sched}`);
}

async function readSourceNames(doc: any): Promise<string[]> {
    if (!doc?.files?.source_groups) return [];
    return doc.files.source_groups.split("\n").filter((l: string) => l.trim());
}

async function loadConfig(bot: BotLike): Promise<MigrationConfig | null> {
    const settings = await bot.getSettings();
    const botDoc = await Bot.findOne({ platformId: bot.id });
    if (!botDoc) return null;
    const targetName = botDoc.files.target_group.split("\n")[0]?.trim();
    if (!targetName) {
        bot.log("warn", "Migration skipped: Target group not configured in editor.");
        return null;
    }
    return {
        settings: settings as Record<string, any>,
        botDoc,
        targetName,
        isEnabled: (settings.enable_member_migration as boolean) ?? config.ENABLE_MEMBER_MIGRATION,
        maxDaily: (settings.max_daily_additions as number) || config.MAX_DAILY_ADDITIONS,
        ignoreFirstN: parseInt(String(settings.ignore_first_n || "0"), 10) || 0,
        maxPerRun: (settings.max_per_run as number) || 5,
        sched: (settings.migration_schedule as string) || config.MIGRATION_SCHEDULE,
        trackHistory: settings.track_migration_history !== false,
        autoExcludeFailed: !!settings.auto_exclude_failed,
    };
}

async function loadExclusions(bot: BotLike): Promise<{ excludedNumbers: Set<string>; excludedKeywords: Set<string> }> {
    const [excludedDocs, keywordDocs] = await Promise.all([
        ExcludedMember.find({ botId: bot._mongoId }),
        ExclusionKeyword.find({ botId: bot._mongoId }),
    ]);
    return {
        excludedNumbers: new Set(excludedDocs.map((e) => e.number)),
        excludedKeywords: new Set(keywordDocs.map((k) => k.keyword.toLowerCase())),
    };
}

async function resolveTargetGroup(bot: BotLike, addingBot: BotLike, addingChats: any[], targetName: string): Promise<any> {
    let target = addingChats.find((c) => c.isGroup && c.name === targetName);
    if (!target) {
        bot.log("error", `Migration: Target group "${targetName}" not found on adding bot (${addingBot.name}).`);
        return null;
    }
    bot.log("info", `Migration: Found target group "${targetName}" (ID: ${target.id._serialized}) on bot "${addingBot.name}"`);
    if (!target.participants || target.participants.length === 0) {
        try {
            bot.log("info", "Migration: Refreshing target participants...");
            target = await addingBot.client!.getChatById(target.id._serialized);
        } catch (e) {
            bot.log("warn", `Migration: Could not fetch target participants: ${(e as Error).message}`);
        }
    }
    return target;
}

export async function processDailyMigration(bot: BotLike): Promise<void> {
    try {
        bot.log("info", "🚀 Starting scheduled migration process...");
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
        let sourceNamesReading: string[] = [];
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

        const remainingRuns = getRemainingRunsToday(cfg.sched);
        const computed = Math.max(1, Math.floor((cfg.maxDaily - state.dailyCount) / remainingRuns));
        const maxBatchSize = Math.min(computed, cfg.maxDaily - state.dailyCount, cfg.maxPerRun);

        const { excludedNumbers, excludedKeywords } = await loadExclusions(bot);

        const addingChats = (await addingBot.getChatsSafe()) as any[];
        const readingChats = addingBot.id === readingBot.id ? addingChats : ((await readingBot.getChatsSafe()) as any[]);
        const targetGroup = await resolveTargetGroup(bot, addingBot, addingChats, cfg.targetName);
        if (!targetGroup) return;
        bot.log("info", `Migration: Found ${addingChats.length} chats on Adding Bot, ${readingChats.length} chats on Reading Bot`);

        const sourceInfo = new Map<string, { botName: string; groupName: string }>();
        const existing = new Set<string>();
        const candidatesFromSelf = await gatherFrom(bot, addingBot, addingChats, sourceNamesSelf, cfg.ignoreFirstN, sourceInfo, existing);
        const candidatesFromReading = readingBot.id !== addingBot.id
            ? await gatherFrom(bot, readingBot, readingChats, sourceNamesReading, cfg.ignoreFirstN, sourceInfo, existing)
            : [];

        const targetMemberIds = new Set<string>((targetGroup.participants || []).map((p: any) => p.id._serialized));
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
        bot.log("error", "Migration Error: " + (e as Error).message);
    }
}

module.exports = { setupMigrationCron, processDailyMigration };
