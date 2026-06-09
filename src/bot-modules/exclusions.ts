import ExcludedMember from "../models/ExcludedMember";
import ExclusionKeyword from "../models/ExclusionKeyword";
import type { BotLike } from "../types/bot";

export async function addExcludedMember(bot: BotLike, rawNumber: string, name = "Imported"): Promise<boolean> {
    const number = String(rawNumber).replace(/[^0-9]/g, "");
    if (!number) return false;
    try {
        await ExcludedMember.create({
            botId: bot._mongoId,
            number,
            name: name || "Imported",
            groups: [],
        });
        return true;
    } catch (err) {
        if ((err as { code?: number }).code === 11000) return false;
        bot.log("warn", `addExcludedMember error: ${(err as Error).message}`);
        return false;
    }
}

export async function getExclusionKeywords(bot: BotLike): Promise<{ keyword: string; date: Date }[]> {
    const docs = await ExclusionKeyword.find({ botId: bot._mongoId }).sort({ date: -1 });
    return docs.map((k) => ({ keyword: k.keyword, date: k.date }));
}

export async function addExclusionKeyword(bot: BotLike, keyword: string): Promise<boolean> {
    const normalized = (keyword || "").toLowerCase().trim();
    if (!normalized) return false;
    try {
        await ExclusionKeyword.create({ botId: bot._mongoId, keyword: normalized });
        return true;
    } catch (err) {
        if ((err as { code?: number }).code === 11000) return false;
        bot.log("warn", `addExclusionKeyword error: ${(err as Error).message}`);
        return false;
    }
}

export async function removeExclusionKeyword(bot: BotLike, keyword: string): Promise<boolean> {
    const normalized = (keyword || "").toLowerCase().trim();
    if (!normalized) return false;
    const result = await ExclusionKeyword.deleteOne({ botId: bot._mongoId, keyword: normalized });
    return result.deletedCount > 0;
}

module.exports = {
    addExcludedMember,
    getExclusionKeywords,
    addExclusionKeyword,
    removeExclusionKeyword,
};
