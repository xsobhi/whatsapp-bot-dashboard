import type { BotLike } from "../types/bot";

interface Chat {
    isGroup: boolean;
    name: string;
    id: { _serialized: string };
    participants: { id: { _serialized: string }; isAdmin: boolean; isSuperAdmin: boolean }[];
}

export async function getGroups(bot: BotLike): Promise<{ name: string; id: string }[]> {
    try {
        const chats = (await bot.getChatsSafe()) as Chat[];
        return chats.filter((c) => c.isGroup).map((c) => ({ name: c.name, id: c.id._serialized }));
    } catch {
        return [];
    }
}

export async function getMemberInfo(bot: BotLike, number: string): Promise<{ name: string; groups: string[] }> {
    try {
        const id = number.includes("@") ? number : `${number}@c.us`;
        const name = await bot.getContactSafe(id);
        const chats = (await bot.getChatsSafe()) as Chat[];
        const groups = chats
            .filter((c) => c.isGroup && c.participants.some((p) => p.id._serialized === id))
            .map((c) => c.name);
        return { name, groups };
    } catch {
        return { name: "", groups: [] };
    }
}

export async function getAllGroupMembers(bot: BotLike): Promise<{ name: string; number: string; group: string; isAdmin: string }[]> {
    try {
        const chats = (await bot.getChatsSafe()) as Chat[];
        const groups = chats.filter((c) => c.isGroup);
        const members: { name: string; number: string; group: string; isAdmin: string }[] = [];
        bot.log("info", `📦 Exporting members from ${groups.length} groups...`);

        for (const chat of groups) {
            for (const p of chat.participants) {
                const id = p.id._serialized;
                const cachedName = bot.contactCache.get(id);
                members.push({
                    name: cachedName || id.split("@")[0],
                    number: id.replace("@c.us", ""),
                    group: chat.name,
                    isAdmin: p.isAdmin || p.isSuperAdmin ? "Yes" : "No",
                });
            }
        }
        return members;
    } catch (err) {
        bot.log("error", `Export members error: ${(err as Error).message}`);
        return [];
    }
}

module.exports = { getAllGroupMembers, getGroups, getMemberInfo };
