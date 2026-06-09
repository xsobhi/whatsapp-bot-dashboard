import type { Application, Request, Response } from "express";
import User from "../../models/User";
import Bot from "../../models/Bot";
import { validateBody, schemas } from "../validate";
import type { BotManager } from "../../BotManager";

export default function register(app: Application, { manager }: { manager: BotManager }): void {
    app.get("/api/bots", (req: Request, res: Response) => {
        res.json(manager.getUserBots(req.user!.userId));
    });

    app.post("/api/bots", validateBody(schemas.createBot), async (req: Request, res: Response) => {
        try {
            const { name, platform } = req.body as { name: string; platform?: string };
            const user = await User.findById(req.user!.userId);
            const dbCount = await Bot.countDocuments({ userId: req.user!.userId });
            const limit = (user?.maxBots as number | undefined) ?? 3;
            if (dbCount >= limit) {
                return res.status(403).json({ error: `Bot limit reached (${limit} max). Contact admin.` });
            }
            const newBot = await manager.createBot(name, platform || "whatsapp", null, req.user!.userId as any);
            if (!newBot) return res.status(500).json({ error: "Failed to create bot" });
            res.json({ success: true, bot: { id: newBot.id, name: newBot.name, platform: newBot.platform || "whatsapp" } });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.post("/api/bots/:id/switch", (req: Request, res: Response) => {
        const bot = manager.getBot(String(req.params.id));
        if (!bot || (bot.userId && bot.userId.toString() !== req.user!.userId)) {
            return res.status(404).json({ error: "Bot not found or access denied" });
        }
        res.cookie("bot_id", bot.id, { maxAge: 900000000 });
        res.json({ success: true });
    });

    app.delete("/api/bots/:id", async (req: Request, res: Response) => {
        try {
            const botId: string = String(req.params.id);
            const bot = manager.getBot(botId);
            if (bot) {
                if (bot.userId && bot.userId.toString() !== req.user!.userId) {
                    return res.status(403).json({ error: "Access denied" });
                }
            } else {
                const botDoc = await Bot.findOne({ platformId: botId });
                if (!botDoc) return res.status(404).json({ error: "Bot not found" });
                if (botDoc.userId.toString() !== req.user!.userId) {
                    return res.status(403).json({ error: "Access denied" });
                }
            }
            await manager.deleteBot(botId);
            if (req.cookies["bot_id"] === botId) res.clearCookie("bot_id");
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
