const Schedule = require("../../models/Schedule");
const ExcludedMember = require("../../models/ExcludedMember");
const ExclusionKeyword = require("../../models/ExclusionKeyword");

// Cache stats per bot for 30s — the dashboard polls every 30s anyway, so
// this collapses concurrent loads into one round-trip to Mongo.
const STATS_TTL_MS = 30_000;
const cache = new Map(); // botMongoId -> { ts, data }

module.exports = (app) => {
    app.get("/api/me", (req, res) => {
        if (!req.user) return res.status(401).json({ error: "Not authenticated" });
        res.json({ userId: req.user.userId, username: req.user.username, role: req.user.role });
    });

    app.get("/api/stats", async (req, res) => {
        if (!req.bot) return res.json({ schedules: 0, groups: 0, excluded: 0, keywords: 0 });
        try {
            const key = String(req.bot._mongoId);
            const hit = cache.get(key);
            if (hit && Date.now() - hit.ts < STATS_TTL_MS) {
                res.set("Cache-Control", `private, max-age=${Math.round(STATS_TTL_MS / 1000)}`);
                return res.json(hit.data);
            }
            const [schedules, excluded, keywords, scheduleDocs] = await Promise.all([
                Schedule.countDocuments({ botId: req.bot._mongoId }),
                ExcludedMember.countDocuments({ botId: req.bot._mongoId }),
                ExclusionKeyword.countDocuments({ botId: req.bot._mongoId }),
                Schedule.find({ botId: req.bot._mongoId }, { group: 1, groups: 1 }).lean(),
            ]);
            const groups = new Set(
                scheduleDocs
                    .map((s) => s.group || (Array.isArray(s.groups) ? s.groups[0] : ""))
                    .filter(Boolean),
            ).size;
            const data = { schedules, groups, excluded, keywords };
            cache.set(key, { ts: Date.now(), data });
            res.set("Cache-Control", `private, max-age=${Math.round(STATS_TTL_MS / 1000)}`);
            res.json(data);
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });
};
