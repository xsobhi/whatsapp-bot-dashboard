const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const { Server } = require("socket.io");

const config = require("../config");
const logger = require("../logger");
const BotManager = require("../BotManager");
const i18n = require("../i18n");
const { authMiddleware } = require("../middleware/auth");
const { buildHelmet, apiRateLimit } = require("./security");
const { connectMongo } = require("../db");

const PUBLIC_BOT_ROUTES = new Set(["/api/trigger-migration", "/api/debug-bots"]);
const PUBLIC_PATHS = new Set(["/healthz", "/readyz", "/metrics", "/version"]);

function makeApp({ manager, upload }) {
    const app = express();

    // Trust the reverse-proxy (Caddy) so secure cookies + rate limits work
    // off the original client IP, not 127.0.0.1.
    app.set("trust proxy", 1);

    app.set("view engine", "ejs");
    app.set("views", path.join(__dirname, "../../views"));
    app.use(buildHelmet());
    app.use(express.static(path.join(__dirname, "../../public")));
    app.use(express.json({ limit: "1mb" }));
    app.use(express.text({ limit: "1mb" }));
    app.use(cookieParser());

    // Generous rate limit on every /api/* call. /api/login has its own
    // tighter limit applied in routes/auth.js.
    app.use("/api/", apiRateLimit);

    app.get("/version", (req, res) => {
        res.set("Cache-Control", "public, max-age=60");
        res.json({ timestamp: "2026-04-02", node_env: process.env.NODE_ENV, cwd: process.cwd() });
    });

    // Public health/metrics (no auth required) — wired before i18n + auth.
    require("./routes/health")(app, { manager });

    app.use(i18n.middleware);

    // Public auth routes (no auth required)
    require("./routes/auth")(app);

    // Authentication gate (with explicit bypass list)
    app.use((req, res, next) => {
        if (PUBLIC_BOT_ROUTES.has(req.path) || PUBLIC_PATHS.has(req.path)) return next();
        authMiddleware(req, res, next);
    });

    // Bot context resolution (depends on req.user from auth)
    require("./middleware/bot-context")(app, { manager });

    // Protected routes
    require("./routes/admin")(app);
    require("./routes/settings")(app, { manager });
    require("./routes/profile")(app);
    require("./routes/bots")(app, { manager });
    require("./routes/bot-actions")(app, { manager, upload });
    require("./routes/exclusions")(app);
    require("./routes/refresh-services")(app);
    require("./routes/pages")(app);
    require("./routes/editor")(app);
    require("./routes/whatsapp")(app);
    require("./routes/stats")(app);
    require("./routes/editor-api")(app);
    require("./routes/contacts")(app);

    return app;
}

function start() {
    connectMongo(config.MONGO_URI);

    const tmpDir = path.join(__dirname, "../../.gemini/tmp");
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const upload = multer({ dest: tmpDir });

    const ioServer = { current: null };
    const manager = new BotManager(null);
    global.botManager = manager;

    const app = makeApp({ manager, upload });
    const server = http.createServer(app);
    const io = new Server(server);
    ioServer.current = io;
    manager.io = io;

    require("./socket")(io, manager);

    manager.init();
    server.listen(config.PORT, () => {
        logger.info("system", `🚀 Web Interface running on http://localhost:${config.PORT}`);
    });
}

process.on("uncaughtException", (err) => console.error("UNCAUGHT EXCEPTION:", err));
process.on("unhandledRejection", (reason) => console.error("UNHANDLED REJECTION:", reason));

if (require.main === module) start();

module.exports = { start };
