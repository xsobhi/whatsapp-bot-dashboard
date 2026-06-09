const MigrationState = require("../../models/MigrationState");

// Load or create the MigrationState row for a (bot, targetGroup) pair.
// Returns null if creation fails irrecoverably.
async function loadOrCreate(bot, targetGroup) {
    let state = await MigrationState.findOne({ botId: bot._mongoId, targetGroup });
    if (state) return state;
    try {
        return await MigrationState.findOneAndUpdate(
            { botId: bot._mongoId, targetGroup },
            { botId: bot._mongoId, targetGroup, dailyCount: 0, processedIds: [] },
            { upsert: true, new: true }
        );
    } catch (e) {
        if (e.code === 11000) {
            const retry = await MigrationState.findOne({ botId: bot._mongoId, targetGroup });
            if (retry) return retry;
        }
        bot.log("error", `Migration: Unable to create or retrieve MigrationState: ${e.message}`);
        return null;
    }
}

function resetIfNewDay(state) {
    const today = new Date().toISOString().split("T")[0];
    if (state.lastRun !== today) {
        state.dailyCount = 0;
        state.lastRun = today;
    }
}

module.exports = { loadOrCreate, resetIfNewDay };
