const cron = require("node-cron");
const { Api } = require("telegram");
const config = require("../config");
const utils = require("../utils");
const Bot = require("../models/Bot");
const ExcludedMember = require("../models/ExcludedMember");
const MigrationState = require("../models/MigrationState");
const MigrationHistory = require("../models/MigrationHistory");
const { getDialogsSafe, findTargetDialog, fetchParticipants } = require("./dialogs");

async function setupMigrationCron(tg) {
    const settings = await tg.getSettings();
    const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;
    tg.migrationTasks.forEach((t) => { try { t.stop(); } catch (e) {} });
    tg.migrationTasks = [];
    const task = cron.schedule(sched, () => processDailyMigration(tg), {
        scheduled: true,
        timezone: settings.timezone || config.TIMEZONE,
    });
    tg.migrationTasks.push(task);
    tg.log("info", `Telegram migration scheduled: ${sched}`);
}

async function processDailyMigration(tg) {
    try {
        const settings = await tg.getSettings();
        const isEnabled = settings.enable_member_migration ?? config.ENABLE_MEMBER_MIGRATION;
        const maxDaily = settings.max_daily_additions || config.MAX_DAILY_ADDITIONS;
        const sched = settings.migration_schedule || config.MIGRATION_SCHEDULE;
        if (!isEnabled) return;

        const botDoc = await Bot.findOne({ platformId: tg.id });
        const sourceNames = (botDoc.files.source_groups || "").split("\n").map((l) => l.trim()).filter(Boolean);
        const targetName = (botDoc.files.target_group || "").split("\n")[0]?.trim();
        if (!targetName || sourceNames.length === 0) {
            tg.log("warn", "Telegram migration skipped: Source or target groups not configured.");
            return;
        }

        let state = await MigrationState.findOne({ botId: tg._mongoId, targetGroup: targetName });
        if (!state) state = new MigrationState({ botId: tg._mongoId, targetGroup: targetName, dailyCount: 0, processedIds: [] });
        const today = new Date().toISOString().split("T")[0];
        if (state.lastRun !== today) { state.dailyCount = 0; state.lastRun = today; }
        if (state.dailyCount >= maxDaily) {
            tg.log("warn", `Telegram migration: Daily limit reached (${maxDaily}) for ${targetName}`);
            await state.save();
            return;
        }

        const remainingRuns = utils.getRemainingRunsToday(sched);
        const batchSize = Math.min(
            Math.max(Math.floor((maxDaily - state.dailyCount) / remainingRuns), 1),
            maxDaily - state.dailyCount,
        );

        const dialogs = await getDialogsSafe(tg);
        const targetDialog = await findTargetDialog(tg, targetName, dialogs);
        if (!targetDialog) {
            tg.log("error", `Telegram migration: Target "${targetName}" not found.`);
            return;
        }

        const excludedDocs = await ExcludedMember.find({ botId: tg._mongoId });
        const excludedKeys = new Set(excludedDocs.flatMap((d) => [d.number, ...(d.groups || [])]));
        const targetParticipants = await fetchParticipants(tg, targetDialog);
        const targetIds = new Set(targetParticipants.map((u) => u.id.toString()));
        const candidates = await gatherCandidates(tg, dialogs, sourceNames);

        const eligible = candidates.filter((u) => {
            const phone = u.phone || "";
            const idStr = u.id.toString();
            return !state.processedIds.includes(idStr)
                && !targetIds.has(idStr)
                && !excludedKeys.has(idStr)
                && !excludedKeys.has(phone);
        });

        if (eligible.length === 0) {
            tg.log("info", "Telegram migration: No new eligible members found.");
            return;
        }

        await addBatch(tg, targetDialog, eligible, state, batchSize);
    } catch (error) {
        tg.log("error", `Telegram migration error: ${error.message}`);
    }
}

async function gatherCandidates(tg, dialogs, sourceNames) {
    const map = new Map();
    for (const sourceName of sourceNames) {
        const sourceDialog = await findTargetDialog(tg, sourceName, dialogs);
        if (!sourceDialog) {
            tg.log("warn", `Telegram migration: Source "${sourceName}" not found.`);
            continue;
        }
        const participants = await fetchParticipants(tg, sourceDialog);
        participants.forEach((u) => {
            if (u.bot) return;
            map.set(u.id.toString(), u);
        });
    }
    return Array.from(map.values());
}

async function addBatch(tg, targetDialog, candidates, state, batchSize) {
    let added = 0;
    for (const user of candidates) {
        if (added >= batchSize) break;
        try {
            await addUserToDialog(tg, targetDialog, user);
            state.processedIds.push(user.id.toString());
            state.dailyCount += 1;
            added += 1;
            await state.save();
            await MigrationHistory.create({
                botId: tg._mongoId,
                number: user.phone || user.id.toString(),
                name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.id.toString(),
                timestamp: new Date(),
            });
            tg.log("success", `Telegram migration: Added ${user.username || user.id.toString()}`);
            await utils.delay(3000);
        } catch (error) {
            state.processedIds.push(user.id.toString());
            await state.save();
            tg.log("error", `Telegram migration failed for ${user.id.toString()}: ${error.message}`);
        }
    }
}

async function addUserToDialog(tg, targetDialog, user) {
    const inputUser = await tg.client.getInputEntity(user);
    if (targetDialog.entity.className === "Chat") {
        return tg.client.invoke(new Api.messages.AddChatUser({
            chatId: targetDialog.entity.id,
            userId: inputUser,
            fwdLimit: 10,
        }));
    }
    return tg.client.invoke(new Api.channels.InviteToChannel({
        channel: targetDialog.inputEntity,
        users: [inputUser],
    }));
}

module.exports = { setupMigrationCron, processDailyMigration };
