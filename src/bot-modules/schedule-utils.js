// Normalize stored schedule rows into a flat list of `{ group, cron[], message, enabled }`
// entries. Handles both the current schema (single `group`) and the legacy
// schema where one row could fan out to multiple `groups`.
function normalizeScheduleEntries(schedules, botDoc) {
    const fallbackMessage = botDoc?.files?.message || "";
    const out = [];
    for (const s of schedules) {
        const cronList = Array.isArray(s.cron) ? s.cron.filter(Boolean) : [];
        const message = s.message || fallbackMessage;
        const enabled = s.enabled !== false;
        if (s.group) {
            out.push({ _id: s._id, name: s.name || "", group: s.group, cron: cronList, message, enabled });
            continue;
        }
        const legacy = Array.isArray(s.groups) ? s.groups.filter(Boolean) : [];
        for (const group of legacy) {
            out.push({ _id: s._id, name: s.name || group, group, cron: cronList, message, enabled });
        }
    }
    return out;
}

module.exports = { normalizeScheduleEntries };
