const User = require("../../models/User");
const Bot = require("../../models/Bot");
const { validateBody, schemas } = require("../validate");

module.exports = (app, { manager }) => {
    app.get("/api/bots", (req, res) => {
        res.json(manager.getUserBots(req.user.userId));
    });

    app.post("/api/bots", validateBody(schemas.createBot), async (req, res) => {
        try {
            const { name, platform } = req.body;
            const user = await User.findById(req.user.userId);
            // Count ALL bots in DB (including disabled platforms). Counting only
            // in-memory ones let disabled-platform bots slip past the limit.
            const dbCount = await Bot.countDocuments({ userId: req.user.userId });
            const limit = user.maxBots ?? 3;
            if (dbCount >= limit) {
                return res.status(403).json({ error: `Bot limit reached (${limit} max). Contact admin.` });
            }
            const newBot = await manager.createBot(name, platform || "whatsapp", null, req.user.userId);
            res.json({ success: true, bot: { id: newBot.id, name: newBot.name, platform: newBot.platform || "whatsapp" } });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.post("/api/bots/:id/switch", (req, res) => {
        const bot = manager.getBot(req.params.id);
        if (!bot || (bot.userId && bot.userId.toString() !== req.user.userId)) {
            return res.status(404).json({ error: "Bot not found or access denied" });
        }
        res.cookie("bot_id", bot.id, { maxAge: 900000000 });
        res.json({ success: true });
    });

    app.delete("/api/bots/:id", async (req, res) => {
        try {
            const botId = req.params.id;
            const bot = manager.getBot(botId);
            if (bot) {
                if (bot.userId && bot.userId.toString() !== req.user.userId) {
                    return res.status(403).json({ error: "Access denied" });
                }
            } else {
                const botDoc = await Bot.findOne({ platformId: botId });
                if (!botDoc) return res.status(404).json({ error: "Bot not found" });
                if (botDoc.userId.toString() !== req.user.userId) {
                    return res.status(403).json({ error: "Access denied" });
                }
            }
            await manager.deleteBot(botId);
            if (req.cookies["bot_id"] === botId) res.clearCookie("bot_id");
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });
};
