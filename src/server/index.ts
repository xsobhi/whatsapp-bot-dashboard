import express, { type Application } from "express";
import http from "http";
import path from "path";
import fs from "fs";
import cookieParser from "cookie-parser";
import multer, { type Multer } from "multer";
import { Server as SocketServer } from "socket.io";

import config from "../config";
import logger from "../logger";
import BotManager from "../BotManager";
import * as i18n from "../i18n";
import { authMiddleware } from "../middleware/auth";
import { buildHelmet, apiRateLimit } from "./security";
import { connectMongo } from "../db";

import setupSocket from "./socket";
import healthRoutes from "./routes/health";
import authRoutes from "./routes/auth";
import adminRoutes from "./routes/admin";
import settingsRoutes from "./routes/settings";
import profileRoutes from "./routes/profile";
import botRoutes from "./routes/bots";
import botActionRoutes from "./routes/bot-actions";
import exclusionRoutes from "./routes/exclusions";
import refreshServiceRoutes from "./routes/refresh-services";
import pageRoutes from "./routes/pages";
import editorRoutes from "./routes/editor";
import whatsappRoutes from "./routes/whatsapp";
import statsRoutes from "./routes/stats";
import editorApiRoutes from "./routes/editor-api";
import contactsRoutes from "./routes/contacts";
import botContext from "./middleware/bot-context";

const PUBLIC_BOT_ROUTES = new Set(["/api/trigger-migration", "/api/debug-bots"]);
const PUBLIC_PATHS = new Set(["/healthz", "/readyz", "/metrics", "/version"]);

function makeApp({ manager, upload }: { manager: BotManager; upload: Multer }): Application {
    const app = express();

    app.set("trust proxy", 1);
    app.set("view engine", "ejs");
    app.set("views", path.join(__dirname, "../../views"));
    app.use(buildHelmet());
    app.use(express.static(path.join(__dirname, "../../public")));
    app.use(express.json({ limit: "1mb" }));
    app.use(express.text({ limit: "1mb" }));
    app.use(cookieParser());
    app.use("/api/", apiRateLimit);

    app.get("/version", (_req, res) => {
        res.set("Cache-Control", "public, max-age=60");
        res.json({ timestamp: "2026-04-02", node_env: process.env.NODE_ENV, cwd: process.cwd() });
    });

    healthRoutes(app, { manager });

    app.use(i18n.middleware);

    authRoutes(app);

    app.use((req, res, next) => {
        if (PUBLIC_BOT_ROUTES.has(req.path) || PUBLIC_PATHS.has(req.path)) return next();
        authMiddleware(req, res, next);
    });

    botContext(app, { manager });

    adminRoutes(app);
    settingsRoutes(app, { manager });
    profileRoutes(app);
    botRoutes(app, { manager });
    botActionRoutes(app, { manager, upload });
    exclusionRoutes(app);
    refreshServiceRoutes(app);
    pageRoutes(app);
    editorRoutes(app);
    whatsappRoutes(app);
    statsRoutes(app);
    editorApiRoutes(app);
    contactsRoutes(app);

    return app;
}

export function start(): void {
    connectMongo(config.MONGO_URI);

    const tmpDir = path.join(__dirname, "../../.gemini/tmp");
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const upload = multer({ dest: tmpDir });

    const manager = new BotManager(null);
    (globalThis as any).botManager = manager;

    const app = makeApp({ manager, upload });
    const server = http.createServer(app);
    const io = new SocketServer(server);
    manager.io = io;

    setupSocket(io, manager);

    manager.init();
    server.listen(config.PORT, () => {
        logger.info("system", `🚀 Web Interface running on http://localhost:${config.PORT}`);
    });
}

process.on("uncaughtException", (err) => console.error("UNCAUGHT EXCEPTION:", err));
process.on("unhandledRejection", (reason) => console.error("UNHANDLED REJECTION:", reason));

if (require.main === module) start();

module.exports = { start };
module.exports.default = { start };
