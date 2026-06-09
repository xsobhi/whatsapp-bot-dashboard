interface RawSchedule {
    _id?: unknown;
    name?: string;
    group?: string;
    groups?: string[];
    message?: string;
    cron?: string[];
    enabled?: boolean;
}

interface BotDocLike {
    files?: { message?: string };
}

export interface NormalizedSchedule {
    _id: unknown;
    name: string;
    group: string;
    cron: string[];
    message: string;
    enabled: boolean;
}

// Normalize stored schedule rows into a flat list. Handles both the current
// schema (single `group`) and the legacy schema (`groups[]` fan-out).
export function normalizeScheduleEntries(schedules: RawSchedule[], botDoc?: BotDocLike): NormalizedSchedule[] {
    const fallbackMessage = botDoc?.files?.message || "";
    const out: NormalizedSchedule[] = [];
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
