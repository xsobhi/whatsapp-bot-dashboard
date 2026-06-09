const utils = require("../../utils");
const config = require("../../config");
const ExcludedMember = require("../../models/ExcludedMember");
const MigrationHistory = require("../../models/MigrationHistory");

const ADMIN_RIGHTS_ERROR = "no admin rights";

function hasExcludedKeyword(name, excludedKeywords) {
    const nameLower = (name || "").toLowerCase();
    for (const keyword of excludedKeywords) if (nameLower.includes(keyword)) return true;
    return false;
}

async function autoExclude(bot, id, name, targetName) {
    await ExcludedMember.create({
        botId: bot._mongoId,
        number: id.replace("@c.us", ""),
        name,
        groups: [targetName],
    }).catch(() => {});
}

async function recordHistory(bot, id, name) {
    await MigrationHistory.create({
        botId: bot._mongoId,
        number: id.replace("@c.us", ""),
        name,
        timestamp: new Date(),
    }).catch(() => {});
}

async function freshTarget(bot, addingBot, targetGroup) {
    try {
        return await addingBot.client.getChatById(targetGroup.id._serialized);
    } catch (e) {
        bot.log("warn", `Failed to refresh target group: ${e.message}. Using cached.`);
        return targetGroup;
    }
}

// Adds the batch of candidate JIDs to the target group, one by one, with a
// delay between each. Mutates `state` (processedIds, dailyCount). Returns
// the number successfully added. Breaks out on admin-rights failure.
async function addBatch(ctx) {
    const { bot, addingBot, targetGroup, targetName, batch, sourceInfo, state, opts } = ctx;
    const { excludedKeywords, autoExcludeFailed, trackHistory } = opts;
    let added = 0;

    for (const id of batch) {
        try {
            const source = sourceInfo.get(id);
            const name = await bot.getContactSafe(id);

            if (hasExcludedKeyword(name, excludedKeywords)) {
                bot.log("info", `⏭️ Skipped: ${name} (contains excluded keyword)`);
                state.processedIds.push(id);
                continue;
            }

            bot.log("info", `[Source] From "${source.botName}" group "${source.groupName}"`);
            bot.log("info", `Adding: ${name} (${id.split("@")[0]})`);
            bot.log("info", `[Action] Bot "${addingBot.name}" is sending the ADD command to WhatsApp...`);

            const fresh = await freshTarget(bot, addingBot, targetGroup);
            const addResult = await fresh.addParticipants([id]);

            const adminBreak = await handleResult({
                bot, addResult, id, name, targetName, state, autoExcludeFailed, trackHistory,
            });
            if (adminBreak === "ADMIN_BREAK") break;
            if (adminBreak === "SUCCESS") added++;

            await utils.delay(config.DELAY_MIN_MS);
        } catch (e) {
            if (e.message && e.message.includes(ADMIN_RIGHTS_ERROR)) {
                bot.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${e.message}`);
                bot.log("error", `Adding bot must be an ADMIN in group "${targetName}" to add members!`);
                break;
            }
            bot.log("error", `Failed to add ${id}: ${e.message}`);
            state.processedIds.push(id);
            if (opts.autoExcludeFailed) {
                await autoExclude(bot, id, await bot.getContactSafe(id), targetName);
            }
            await state.save();
        }
    }
    return added;
}

async function handleResult({ bot, addResult, id, name, targetName, state, autoExcludeFailed, trackHistory }) {
    if (typeof addResult === "string") {
        if (addResult.includes(ADMIN_RIGHTS_ERROR)) {
            bot.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${addResult}`);
            bot.log("error", `Adding bot must be an ADMIN in group "${targetName}" to add members!`);
            return "ADMIN_BREAK";
        }
        bot.log("error", `Unexpected error for ${id}: ${addResult}`);
        state.processedIds.push(id);
        if (autoExcludeFailed) await autoExclude(bot, id, name, targetName);
        await state.save();
        return "FAIL";
    }
    const result = addResult && typeof addResult === "object" ? addResult[id] : null;
    if (!result) {
        bot.log("warn", `No result returned for ${id}. Full result: ${JSON.stringify(addResult)}`);
        state.processedIds.push(id);
        await state.save();
        return "FAIL";
    }
    const { code, message } = result;
    if (code === 200) {
        state.processedIds.push(id);
        state.dailyCount++;
        bot.log("success", `Successfully added ${name} (${id.split("@")[0]}) to ${targetName}`);
        await state.save();
        if (trackHistory) await recordHistory(bot, id, name);
        return "SUCCESS";
    }
    bot.log("warn", `Unable to add ${name} (${id.split("@")[0]}): ${code} - ${message}`);
    state.processedIds.push(id);
    if (autoExcludeFailed) await autoExclude(bot, id, name, targetName);
    await state.save();
    return "FAIL";
}

module.exports = { addBatch };
