async function getGroups(bot) {
    try {
        const chats = await bot.getChatsSafe();
        return chats.filter((c) => c.isGroup).map((c) => ({ name: c.name, id: c.id._serialized }));
    } catch (e) {
        return [];
    }
}

async function getMemberInfo(bot, number) {
    try {
        const id = number.includes("@") ? number : `${number}@c.us`;
        const name = await bot.getContactSafe(id);
        const chats = await bot.getChatsSafe();
        const groups = chats
            .filter((c) => c.isGroup && c.participants.some((p) => p.id._serialized === id))
            .map((c) => c.name);
        return { name, groups };
    } catch (e) {
        return { name: "", groups: [] };
    }
}

// Iterate every group the bot is in and flatten participants into a list
// shaped for the Excel export route.
async function getAllGroupMembers(bot) {
    try {
        const chats = await bot.getChatsSafe();
        const groups = chats.filter((c) => c.isGroup);
        const members = [];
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
        bot.log("error", `Export members error: ${err.message}`);
        return [];
    }
}

module.exports = { getAllGroupMembers, getGroups, getMemberInfo };
