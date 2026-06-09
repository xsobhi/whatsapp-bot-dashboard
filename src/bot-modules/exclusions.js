const ExcludedMember = require("../models/ExcludedMember");
const ExclusionKeyword = require("../models/ExclusionKeyword");

// --- Excluded members ---

async function addExcludedMember(bot, rawNumber, name = "Imported") {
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
        if (err.code === 11000) return false; // duplicate
        bot.log("warn", `addExcludedMember error: ${err.message}`);
        return false;
    }
}

// --- Exclusion keywords ---

async function getExclusionKeywords(bot) {
    const docs = await ExclusionKeyword.find({ botId: bot._mongoId }).sort({ date: -1 });
    return docs.map((k) => ({ keyword: k.keyword, date: k.date }));
}

async function addExclusionKeyword(bot, keyword) {
    const normalized = (keyword || "").toLowerCase().trim();
    if (!normalized) return false;
    try {
        await ExclusionKeyword.create({ botId: bot._mongoId, keyword: normalized });
        return true;
    } catch (err) {
        if (err.code === 11000) return false; // duplicate
        bot.log("warn", `addExclusionKeyword error: ${err.message}`);
        return false;
    }
}

async function removeExclusionKeyword(bot, keyword) {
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
