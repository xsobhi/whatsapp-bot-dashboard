const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const isProd = process.env.NODE_ENV === "production";

// Helmet with a CSP loose enough for the EJS fallback templates + Socket.IO.
// The Next.js frontend is served by Caddy in front of us so its CSP is
// independent; this protects the API surface and any legacy SSR pages.
function buildHelmet() {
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

// 5 login attempts / 15 minutes / IP.
const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts. Try again later." },
    skipSuccessfulRequests: true,
});

// 200 requests / minute / IP for the rest of the API — generous but
// catches abuse.
const apiRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Slow down." },
});

const cookieDefaults = {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
};

module.exports = { buildHelmet, loginRateLimit, apiRateLimit, cookieDefaults, isProd };
