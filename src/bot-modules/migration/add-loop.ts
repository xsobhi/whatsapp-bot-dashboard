import { delay } from "../../utils";
import config from "../../config";
import ExcludedMember from "../../models/ExcludedMember";
import MigrationHistory from "../../models/MigrationHistory";
import type { BotLike } from "../../types/bot";

const ADMIN_RIGHTS_ERROR = "no admin rights";

interface BatchCtx {
    bot: BotLike;
    addingBot: BotLike;
    targetGroup: any;
    targetName: string;
    batch: string[];
    sourceInfo: Map<string, { botName: string; groupName: string }>;
    state: any;
    opts: {
        excludedKeywords: Set<string>;
        autoExcludeFailed: boolean;
        trackHistory: boolean;
    };
}

function hasExcludedKeyword(name: string, excludedKeywords: Set<string>): boolean {
    const nameLower = (name || "").toLowerCase();
    for (const keyword of excludedKeywords) if (nameLower.includes(keyword)) return true;
    return false;
}

async function autoExclude(bot: BotLike, id: string, name: string, targetName: string): Promise<void> {
    await ExcludedMember.create({
        botId: bot._mongoId,
        number: id.replace("@c.us", ""),
        name,
        groups: [targetName],
    }).catch(() => undefined);
}

async function recordHistory(bot: BotLike, id: string, name: string): Promise<void> {
    await MigrationHistory.create({
        botId: bot._mongoId,
        number: id.replace("@c.us", ""),
        name,
        timestamp: new Date(),
    }).catch(() => undefined);
}

async function freshTarget(bot: BotLike, addingBot: BotLike, targetGroup: any): Promise<any> {
    try {
        return await addingBot.client!.getChatById(targetGroup.id._serialized);
    } catch (e) {
        bot.log("warn", `Failed to refresh target group: ${(e as Error).message}. Using cached.`);
        return targetGroup;
    }
}

export async function addBatch(ctx: BatchCtx): Promise<number> {
    const { bot, addingBot, targetGroup, targetName, batch, sourceInfo, state, opts } = ctx;
    const { excludedKeywords, autoExcludeFailed, trackHistory } = opts;
    let added = 0;

    for (const id of batch) {
        try {
            const source = sourceInfo.get(id)!;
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

            const r = await handleResult({ bot, addResult, id, name, targetName, state, autoExcludeFailed, trackHistory });
            if (r === "ADMIN_BREAK") break;
            if (r === "SUCCESS") added++;

            await delay(config.DELAY_MIN_MS);
        } catch (e) {
            const msg = (e as Error).message || "";
            if (msg.includes(ADMIN_RIGHTS_ERROR)) {
                bot.log("error", `⚠️ ADMIN RIGHTS REQUIRED: ${msg}`);
                bot.log("error", `Adding bot must be an ADMIN in group "${targetName}" to add members!`);
                break;
            }
            bot.log("error", `Failed to add ${id}: ${msg}`);
            state.processedIds.push(id);
            if (opts.autoExcludeFailed) {
                await autoExclude(bot, id, await bot.getContactSafe(id), targetName);
            }
            await state.save();
        }
    }
    return added;
}

interface HandleResultArgs {
    bot: BotLike;
    addResult: any;
    id: string;
    name: string;
    targetName: string;
    state: any;
    autoExcludeFailed: boolean;
    trackHistory: boolean;
}

async function handleResult({ bot, addResult, id, name, targetName, state, autoExcludeFailed, trackHistory }: HandleResultArgs): Promise<"ADMIN_BREAK" | "SUCCESS" | "FAIL"> {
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
