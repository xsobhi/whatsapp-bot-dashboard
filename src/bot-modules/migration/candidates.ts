import type { BotLike } from "../../types/bot";

interface Participant {
    isAdmin: boolean;
    isSuperAdmin: boolean;
    id: { _serialized: string };
}
interface Chat {
    isGroup: boolean;
    name: string;
    id: { _serialized: string };
    participants?: Participant[];
}

export async function gatherFrom(
    bot: BotLike,
    peerBot: BotLike,
    chats: Chat[],
    sourceNames: string[],
    ignoreFirstN: number,
    sourceInfo: Map<string, { botName: string; groupName: string }>,
    existing: Set<string>,
): Promise<string[]> {
    const collected: string[] = [];
    for (const name of sourceNames) {
        let group = chats.find((c) => c.isGroup && c.name === name);
        if (!group) {
            bot.log("info", `Migration: Source group "${name}" not on ${peerBot.name}.`);
            continue;
        }
        bot.log("info", `Migration: Source group "${name}" FOUND on ${peerBot.name}`);
        if (!group.participants || group.participants.length === 0) {
            try { group = await peerBot.client!.getChatById(group.id._serialized) as Chat; } catch { /* ignore */ }
        }
        if (!group?.participants || group.participants.length === 0) continue;

        const participants = group.participants.slice(ignoreFirstN);
        let count = 0;
        for (const p of participants) {
            if (p.isAdmin || p.isSuperAdmin) continue;
            const id = p.id._serialized;
            if (existing.has(id) || sourceInfo.has(id)) continue;
            collected.push(id);
            sourceInfo.set(id, { botName: peerBot.name, groupName: name });
            count++;
        }
        bot.log("info", `Migration: Gathered ${count} potential candidates from "${name}" (${peerBot.name})`);
    }
    return collected;
}

module.exports = { gatherFrom };
