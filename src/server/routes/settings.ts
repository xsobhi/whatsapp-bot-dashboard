import type { Application, Request, Response } from "express";
import User from "../../models/User";
import Bot from "../../models/Bot";
import type { BotManager } from "../../BotManager";

const BOT_SPECIFIC_FIELDS = ["enable_broadcasts", "enable_member_migration", "enable_dm_refresh", "browser_type"];

export default function register(app: Application, { manager }: { manager: BotManager }): void {
    app.get("/settings", async (req: Request, res: Response) => {
        try {
            const user = await User.findById(req.user!.userId);
            let settings: Record<string, unknown> = (user?.settings as Record<string, unknown>) || {};
            if (req.bot) {
                const botSettings = await (req.bot as any).getSettings();
                settings = { ...settings, ...botSettings, botId: req.bot.id };
            }
            res.render("settings", { page: "settings", title: "Settings", settings });
        } catch {
            res.status(500).send("Error loading settings");
        }
    });

    app.get("/api/settings", async (req: Request, res: Response) => {
        try {
            const user = await User.findById(req.user!.userId);
            res.json(user?.settings || {});
        } catch {
            res.status(500).json({});
        }
    });

    app.post("/api/settings", async (req: Request, res: Response) => {
        try {
            const botId = (req.headers["x-bot-id"] as string) || req.cookies["bot_id"];
            if (botId) {
                const bot = manager.getBot(botId);
                if (bot && bot.userId.toString() === req.user!.userId) {
                    const botDoc = await Bot.findOne({ platformId: botId });
                    if (botDoc) {
                        if (!botDoc.config) botDoc.config = new Map();
                        for (const field of BOT_SPECIFIC_FIELDS) {
                            if (req.body[field] !== undefined) botDoc.config.set(field, String(req.body[field]));
                        }
                        await botDoc.save();
                    }
                }
            }

            await User.findByIdAndUpdate(req.user!.userId, { settings: req.body });

            const userBots = manager.getUserBots(req.user!.userId);
            for (const info of userBots) {
                const bot = manager.getBot(info.id);
                if (bot && bot.status === "ready") {
                    bot.setupBroadcastCron();
                    bot.setupMigrationCron();
                }
            }
            res.json({ success: true });
        } catch (e) {
            console.error("Settings Update Error:", e);
            res.status(500).json({ error: (e as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
