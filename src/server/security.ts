import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";

const isProd = process.env.NODE_ENV === "production";

export function buildHelmet(): RequestHandler {
    return helmet({
        contentSecurityPolicy: {
            useDefaults: true,
            directives: {
                "default-src": ["'self'"],
                "img-src": ["'self'", "data:", "blob:"],
                "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                "style-src": ["'self'", "'unsafe-inline'"],
                "connect-src": ["'self'", "ws:", "wss:"],
                "frame-ancestors": ["'self'"],
            },
        },
        crossOriginEmbedderPolicy: false,
        crossOriginResourcePolicy: { policy: "same-site" },
    });
}

export const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts. Try again later." },
    skipSuccessfulRequests: true,
});

export const apiRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Slow down." },
});

export const cookieDefaults = {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: isProd,
};

export { isProd };

module.exports = { buildHelmet, loginRateLimit, apiRateLimit, cookieDefaults, isProd };
