// Augment Express Request with the per-request properties our middleware
// stack populates (user from JWT, bot from bot-context middleware).
declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                username: string;
                role: string;
                maxBots?: number;
            };
            // `bot` is loosely typed as any here because it's a BotInstance |
            // BotLike at runtime and the route handlers access many methods
            // we don't want to enumerate at the type level.
            bot?: any;
            lang?: "en" | "ar";
        }
    }
}

export {};
