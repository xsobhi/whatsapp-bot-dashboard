import MigrationState from "../../models/MigrationState";
import type { IMigrationState } from "../../models/MigrationState";
import type { BotLike } from "../../types/bot";

export async function loadOrCreate(bot: BotLike, targetGroup: string): Promise<IMigrationState | null> {
    const found = await MigrationState.findOne({ botId: bot._mongoId, targetGroup });
    if (found) return found;
    try {
        return await MigrationState.findOneAndUpdate(
            { botId: bot._mongoId, targetGroup },
            { botId: bot._mongoId, targetGroup, dailyCount: 0, processedIds: [] },
            { upsert: true, new: true },
        );
    } catch (e) {
        if ((e as { code?: number }).code === 11000) {
            const retry = await MigrationState.findOne({ botId: bot._mongoId, targetGroup });
            if (retry) return retry;
        }
        bot.log("error", `Migration: Unable to create or retrieve MigrationState: ${(e as Error).message}`);
        return null;
    }
}

export function resetIfNewDay(state: IMigrationState): void {
    const today = new Date().toISOString().split("T")[0];
    if (state.lastRun !== today) {
        state.dailyCount = 0;
        state.lastRun = today;
    }
}

module.exports = { loadOrCreate, resetIfNewDay };
