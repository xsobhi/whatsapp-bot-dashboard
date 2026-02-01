const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const config = require("./config");
const logger = require("./logger");
const utils = require("./utils");
const bot = require("./bot");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "../public")));
app.use(express.json());
app.use(express.text()); // For raw text bodies

// --- ROUTES ---

// 1. Logs API (Initial fetch)
app.get("/api/logs", (req, res) => {
    res.json(logger.getLogs());
});

// 2. Files API
app.get("/api/files", (req, res) => {
    res.json(config.EDITABLE_FILES);
});

app.get("/api/files/:filename", (req, res) => {
    const filename = req.params.filename;
    if (!config.EDITABLE_FILES.includes(filename)) {
        return res.status(403).json({ error: "Access denied or file not found" });
    }
    const content = utils.getFileContent(filename);
    res.json({ content });
});

app.post("/api/files/:filename", (req, res) => {
    const filename = req.params.filename;
    const { content } = req.body;
    
    if (!config.EDITABLE_FILES.includes(filename)) {
        return res.status(403).json({ error: "Access denied" });
    }
    
    // Safety check: ensure we are writing text
    if (filename.endsWith(".json")) {
        try {
            JSON.parse(content);
        } catch (e) {
            return res.status(400).json({ error: "Invalid JSON: " + e.message });
        }
    }

    const success = utils.saveFileContent(filename, content);
    if (success) {
        logger.info(`📝 File updated via Web UI: ${filename}`);
        res.json({ success: true });
    } else {
        res.status(500).json({ error: "Failed to save file" });
    }
});

// 3. WhatsApp Data API
app.get("/api/whatsapp-groups", async (req, res) => {
    const groups = await bot.getGroups();
    res.json(groups);
});

// --- SOCKET.IO ---
io.on("connection", (socket) => {
    // Send initial logs
    socket.emit("init", { logs: logger.getLogs() });

    // Send current status/QR
    try {
        const state = bot.getState();
        if (state.status === 'authenticated' || state.status === 'ready') {
            socket.emit('status', state.status);
        } else if (state.qr) {
            socket.emit('qr', state.qr);
        }
    } catch (e) {
        logger.error("Error sending initial state:", e);
    }
});

// --- STARTUP ---
function start() {
    // 1. Initialize Bot with IO
    bot.init(io);

    // 2. Start Web Server
    server.listen(config.PORT, () => {
        logger.info(`🚀 Web Interface running on http://localhost:${config.PORT}`);
    });
}

module.exports = { start };
