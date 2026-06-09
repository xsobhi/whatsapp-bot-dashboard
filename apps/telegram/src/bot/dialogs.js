async function getDialogsSafe(tg) {
    if (!tg.client) throw new Error("Telegram client not ready");
    return tg.client.getDialogs({});
}

async function findTargetDialog(tg, name, dialogs = null) {
    const target = (name || "").trim();
    if (!target) return null;
    const list = dialogs || (await getDialogsSafe(tg));
    const normalizedId = target.startsWith("-100") ? target.slice(4) : target;

    return list.find((d) => {
        if (!(d.isGroup || d.isChannel)) return false;
        if ((d.title || "").toLowerCase() === target.toLowerCase()) return true;
        if (d.entity?.username && `@${d.entity.username}`.toLowerCase() === target.toLowerCase()) return true;
        return d.entity?.id?.toString() === normalizedId;
    }) || null;
}

async function fetchParticipants(tg, dialog) {
    const out = [];
    for await (const user of tg.client.iterParticipants(dialog.entity)) {
        out.push(user);
    }
    return out;
}

module.exports = { getDialogsSafe, findTargetDialog, fetchParticipants };
