const Schedule = require("../../models/Schedule");
const ExcludedMember = require("../../models/ExcludedMember");
const ExclusionKeyword = require("../../models/ExclusionKeyword");
const MigrationHistory = require("../../models/MigrationHistory");
const logger = require("../../logger");

module.exports = (app) => {
    app.get("/", async (req, res) => {
        if (!req.bot) return res.render("no-bot", { title: "No Bot Selected", page: "dashboard" });
        const botState = { status: req.bot.status, qr: req.bot.lastQrCode };
        const logs = logger.getLogs().filter((l) => l.message.includes(`[${req.bot.name}]`));
        const stats = {
            schedules: await Schedule.countDocuments({ botId: req.bot._mongoId }),
            groups: 0,
            excluded: await ExcludedMember.countDocuments({ botId: req.bot._mongoId }),
            keywords: await ExclusionKeyword.countDocuments({ botId: req.bot._mongoId }),
        };
        const scheduleDocs = await Schedule.find({ botId: req.bot._mongoId });
        stats.groups = new Set(
            scheduleDocs
                .map((s) => s.group || (Array.isArray(s.groups) ? s.groups[0] : ""))
                .filter(Boolean)
        ).size;
        res.render("dashboard", { page: "dashboard", title: "Dashboard", state: botState, logs, stats });
    });

    app.get("/migration-history", (req, res) => {
        res.render("pages/migration-history", { title: "Migration History", page: "migration-history" });
    });

    app.get("/refresh-services", (req, res) => {
        res.render("pages/refresh-services", { title: "Refresh Services", page: "refresh-services" });
    });

    app.get("/api/migration-history", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 20;
            const search = req.query.search || "";
            const { startDate, endDate } = req.query;
            const query = { botId: req.bot._mongoId };
            if (search) {
                query.$or = [
                    { name: { $regex: search, $options: "i" } },
                    { number: { $regex: search, $options: "i" } },
                ];
            }
            if (startDate || endDate) {
                query.timestamp = {};
                if (startDate) query.timestamp.$gte = new Date(startDate);
                if (endDate) {
                    const end = new Date(endDate);
                    end.setHours(23, 59, 59, 999);
                    query.timestamp.$lte = end;
                }
            }
            const skip = (page - 1) * limit;
            const [history, total] = await Promise.all([
                MigrationHistory.find(query).sort({ timestamp: -1 }).skip(skip).limit(limit),
                MigrationHistory.countDocuments(query),
            ]);
            res.json({ history, total, page, totalPages: Math.ceil(total / limit) });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    app.post("/api/migration-history/clear", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            await MigrationHistory.deleteMany({ botId: req.bot._mongoId });
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
};
