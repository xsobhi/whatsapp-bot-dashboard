// Resolves the active bot for the request (header > cookie > query, with
// ownership check) and stashes it on `req.bot`. Also populates locals used
// by SSR templates (currentBot, allBots, user).
module.exports = (app, { manager }) => {
    app.use(async (req, res, next) => {
        let botId = req.headers["x-bot-id"];
        if (!botId && req.cookies && req.cookies["bot_id"]) botId = req.cookies["bot_id"];
        if (req.query.botId) botId = req.query.botId;

        let bot = null;
        if (botId) {
            const candidate = manager.getBot(botId);
            const isTrigger = req.path === "/api/trigger-migration";
            const isOwner = req.user && candidate?.userId
                && candidate.userId.toString() === req.user.userId;
            if (candidate && (isTrigger || isOwner)) bot = candidate;
        }
        if (!bot && req.user) bot = manager.getUserDefaultBot(req.user.userId);

        req.bot = bot;
        res.locals.currentBot = bot;
        res.locals.allBots = req.user ? manager.getUserBots(req.user.userId) : [];
        res.locals.user = req.user;

        if (bot && (!req.cookies["bot_id"] || req.cookies["bot_id"] !== bot.id)) {
            res.cookie("bot_id", bot.id, { maxAge: 900000000 });
        }
        next();
    });
};
