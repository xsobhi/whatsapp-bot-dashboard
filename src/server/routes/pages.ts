import type { Application, Request, Response } from "express";
import Schedule from "../../models/Schedule";
import ExcludedMember from "../../models/ExcludedMember";
import ExclusionKeyword from "../../models/ExclusionKeyword";
import MigrationHistory from "../../models/MigrationHistory";
import logger from "../../logger";

export default function register(app: Application): void {
    app.get("/", async (req: Request, res: Response) => {
        if (!req.bot) return res.render("no-bot", { title: "No Bot Selected", page: "dashboard" });
        const botMongoId = (req.bot as any)._mongoId;
        const botState = { status: (req.bot as any).status, qr: (req.bot as any).lastQrCode };
        const logs = (logger as any).getLogs().filter((l: any) => l.message.includes(`[${(req.bot as any).name}]`));
        const stats: Record<string, number> = {
            schedules: await Schedule.countDocuments({ botId: botMongoId }),
            groups: 0,
            excluded: await ExcludedMember.countDocuments({ botId: botMongoId }),
            keywords: await ExclusionKeyword.countDocuments({ botId: botMongoId }),
        };
        const scheduleDocs = await Schedule.find({ botId: botMongoId });
        stats.groups = new Set(
            scheduleDocs
                .map((s: any) => s.group || (Array.isArray(s.groups) ? s.groups[0] : ""))
                .filter(Boolean),
        ).size;
        res.render("dashboard", { page: "dashboard", title: "Dashboard", state: botState, logs, stats });
    });

    app.get("/migration-history", (_req: Request, res: Response) => {
        res.render("pages/migration-history", { title: "Migration History", page: "migration-history" });
    });

    app.get("/refresh-services", (_req: Request, res: Response) => {
        res.render("pages/refresh-services", { title: "Refresh Services", page: "refresh-services" });
    });

    app.get("/api/migration-history", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const page = parseInt(String(req.query.page || "")) || 1;
            const limit = parseInt(String(req.query.limit || "")) || 20;
            const search = String(req.query.search || "");
            const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
            const query: Record<string, unknown> = { botId: (req.bot as any)._mongoId };
            if (search) {
                query.$or = [
                    { name: { $regex: search, $options: "i" } },
                    { number: { $regex: search, $options: "i" } },
                ];
            }
            if (startDate || endDate) {
                const ts: Record<string, Date> = {};
                if (startDate) ts.$gte = new Date(startDate);
                if (endDate) {
                    const end = new Date(endDate);
                    end.setHours(23, 59, 59, 999);
                    ts.$lte = end;
                }
                query.timestamp = ts;
            }
            const skip = (page - 1) * limit;
            const [history, total] = await Promise.all([
                MigrationHistory.find(query).sort({ timestamp: -1 }).skip(skip).limit(limit),
                MigrationHistory.countDocuments(query),
            ]);
            res.json({ history, total, page, totalPages: Math.ceil(total / limit) });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.post("/api/migration-history/clear", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            await MigrationHistory.deleteMany({ botId: (req.bot as any)._mongoId });
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
