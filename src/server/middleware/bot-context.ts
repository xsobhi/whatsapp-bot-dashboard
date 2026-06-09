import type { Application, Request, Response, NextFunction } from "express";

interface BotLike {
    id: string;
    userId?: { toString(): string };
    status: string;
}

interface ManagerLike {
    getBot: (id: string) => BotLike | undefined;
    getUserDefaultBot: (userId: string) => BotLike | null;
    getUserBots: (userId: string) => unknown[];
}

export default function botContext(app: Application, { manager }: { manager: ManagerLike }): void {
    app.use(async (req: Request, res: Response, next: NextFunction) => {
        let botId = req.headers["x-bot-id"] as string | undefined;
        if (!botId && req.cookies && req.cookies["bot_id"]) botId = req.cookies["bot_id"];
        if (req.query.botId) botId = req.query.botId as string;

        let bot: BotLike | null = null;
        if (botId) {
            const candidate = manager.getBot(botId);
            const isTrigger = req.path === "/api/trigger-migration";
            const isOwner = req.user && candidate?.userId
                && candidate.userId.toString() === req.user.userId;
            if (candidate && (isTrigger || isOwner)) bot = candidate;
        }
        if (!bot && req.user) bot = manager.getUserDefaultBot(req.user.userId);

        req.bot = (bot ?? undefined) as any;
        res.locals.currentBot = bot;
        res.locals.allBots = req.user ? manager.getUserBots(req.user.userId) : [];
        res.locals.user = req.user;

        if (bot && (!req.cookies["bot_id"] || req.cookies["bot_id"] !== bot.id)) {
            res.cookie("bot_id", bot.id, { maxAge: 900000000 });
        }
        next();
    });
}

module.exports = botContext;
module.exports.default = botContext;
