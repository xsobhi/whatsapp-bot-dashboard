import type { Application, Request, Response } from "express";
import Schedule from "../../models/Schedule";
import ExcludedMember from "../../models/ExcludedMember";
import ExclusionKeyword from "../../models/ExclusionKeyword";

const STATS_TTL_MS = 30_000;
const cache = new Map<string, { ts: number; data: unknown }>();

export default function register(app: Application): void {
    app.get("/api/me", (req: Request, res: Response) => {
        if (!req.user) return res.status(401).json({ error: "Not authenticated" });
        res.json({ userId: req.user.userId, username: req.user.username, role: req.user.role });
    });

    app.get("/api/stats", async (req: Request, res: Response) => {
        if (!req.bot) return res.json({ schedules: 0, groups: 0, excluded: 0, keywords: 0 });
        try {
            const key = String((req.bot as any)._mongoId);
            const hit = cache.get(key);
            if (hit && Date.now() - hit.ts < STATS_TTL_MS) {
                res.set("Cache-Control", `private, max-age=${Math.round(STATS_TTL_MS / 1000)}`);
                return res.json(hit.data);
            }
            const botMongoId = (req.bot as any)._mongoId;
            const [schedules, excluded, keywords, scheduleDocs] = await Promise.all([
                Schedule.countDocuments({ botId: botMongoId }),
                ExcludedMember.countDocuments({ botId: botMongoId }),
                ExclusionKeyword.countDocuments({ botId: botMongoId }),
                Schedule.find({ botId: botMongoId } as any, { group: 1, groups: 1 } as any).lean(),
            ]);
            const groups = new Set(
                scheduleDocs
                    .map((s: any) => s.group || (Array.isArray(s.groups) ? s.groups[0] : ""))
                    .filter(Boolean),
            ).size;
            const data = { schedules, groups, excluded, keywords };
            cache.set(key, { ts: Date.now(), data });
            res.set("Cache-Control", `private, max-age=${Math.round(STATS_TTL_MS / 1000)}`);
            res.json(data);
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
