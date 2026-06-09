const ExcludedMember = require("../models/ExcludedMember");
const { getDialogsSafe, fetchParticipants } = require("./dialogs");

async function getGroups(tg) {
    const dialogs = await getDialogsSafe(tg);
    return dialogs
        .filter((d) => d.isGroup || d.isChannel)
        .map((d) => ({ name: d.title, id: d.entity.id.toString() }));
}

async function getAllGroupMembers(tg) {
    const dialogs = await getDialogsSafe(tg);
    const targets = dialogs.filter((d) => d.isGroup || d.isChannel);
    const members = [];
    for (const dialog of targets) {
        const participants = await fetchParticipants(tg, dialog);
        participants.forEach((u) => {
            members.push({
                name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || u.id.toString(),
                number: u.phone || u.id.toString(),
                group: dialog.title,
                isAdmin: "Unknown",
            });
        });
    }
    return members;
}

async function getMemberInfo(tg, number) {
    const dialogs = await getDialogsSafe(tg);
    const groups = [];
    let name = "";
    for (const dialog of dialogs.filter((d) => d.isGroup || d.isChannel)) {
        const participants = await fetchParticipants(tg, dialog);
        const match = participants.find((u) => u.id.toString() === number || u.phone === number);
        if (match) {
            name = name || [match.firstName, match.lastName].filter(Boolean).join(" ") || match.username || match.id.toString();
            groups.push(dialog.title);
        }
    }
    return { name, groups };
}

async function addExcludedMember(tg, number, name = "Imported") {
    try {
        const info = await getMemberInfo(tg, number);
        await ExcludedMember.create({
            botId: tg._mongoId,
            number,
            name: name || info.name || "Imported",
            groups: info.groups || [],
        });
        return true;
    } catch (e) {
        return false;
    }
}

module.exports = { getGroups, getAllGroupMembers, getMemberInfo, addExcludedMember };
