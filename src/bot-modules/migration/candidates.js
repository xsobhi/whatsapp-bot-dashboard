// Gather non-admin participant JIDs from a set of source group names, using
// chats already fetched from `peerBot`. Each new candidate is recorded in
// `sourceInfo` so the add loop can log where it came from.
async function gatherFrom(bot, peerBot, chats, sourceNames, ignoreFirstN, sourceInfo, existing) {
    const collected = [];
    for (const name of sourceNames) {
        let group = chats.find((c) => c.isGroup && c.name === name);
        if (!group) {
            bot.log("info", `Migration: Source group "${name}" not on ${peerBot.name}.`);
            continue;
        }
        bot.log("info", `Migration: Source group "${name}" FOUND on ${peerBot.name}`);
        if (!group.participants || group.participants.length === 0) {
            try { group = await peerBot.client.getChatById(group.id._serialized); } catch (e) {}
        }
        if (!group.participants || group.participants.length === 0) continue;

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
