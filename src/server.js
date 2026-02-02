const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const config = require("./config");
const logger = require("./logger");
const utils = require("./utils");
const bot = require("./bot");
const i18n = require("./i18n");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// View Engine Setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../views"));

app.use(express.static(path.join(__dirname, "../public")));
app.use(express.json());
app.use(express.text()); // For raw text bodies

// Middleware
app.use(i18n.middleware);

// --- SSR ROUTES ---

// 1. Dashboard (Home)
app.get("/", (req, res) => {
    const state = bot.getState();
    const logs = logger.getLogs();
    
    // Gather Stats
    let stats = {
        schedules: 0,
        groups: 0,
        excluded: 0
    };
    try {
        const sched = JSON.parse(utils.getFileContent(config.FILES.SCHEDULES) || "[]");
        stats.schedules = sched.length;
        
        const groups = utils.getFileContent(config.FILES.GROUPS).split('\n').filter(l => l.trim()).length;
        stats.groups = groups;
        
        const excl = JSON.parse(utils.getFileContent(config.FILES.EXCLUDED_MEMBERS) || "[]");
        stats.excluded = excl.length;
    } catch(e) {}

    res.render("dashboard", { 
        page: "dashboard",
        title: "Dashboard",
        state,
        logs,
        stats
    });
});

// 2. Editor List
app.get("/editor", (req, res) => {
    const files = config.EDITABLE_FILES;
    res.render("editor-list", {
        page: "editor",
        title: "File Editor",
        files
    });
});

// 3. Editor Edit File (Specialized)
app.get("/editor/:filename", (req, res) => {
    const filename = req.params.filename;
    if (!config.EDITABLE_FILES.includes(filename)) {
        return res.status(404).render("error", { message: "File not found or access denied." });
    }
    
    const content = utils.getFileContent(filename);
    let viewData = {
        page: "editor",
        filename,
        title: filename
    };

    // Route to specialized views
    if (filename === 'schedules.json') {
        try {
            viewData.data = JSON.parse(content || "[]");
            return res.render("pages/schedules", viewData);
        } catch(e) { viewData.data = []; }
        
    } else if (filename === 'excluded_members.json') {
        try {
            viewData.data = JSON.parse(content || "[]");
            return res.render("pages/excluded", viewData);
        } catch(e) { viewData.data = []; }

    } else if (filename === 'groups.txt' || filename === 'source_groups.txt') {
        viewData.data = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        viewData.listType = filename === 'groups.txt' ? 'Target Groups' : 'Source Groups';
        return res.render("pages/list", viewData);

    } else if (filename === 'target_group.txt') {
        const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        viewData.currentValue = lines.length > 0 ? lines[0] : "";
        return res.render("pages/single", viewData);

    } else if (filename === 'message.txt') {
        viewData.content = content;
        return res.render("pages/message", viewData);
    }

    // Fallback to generic editor
    viewData.content = content;
    viewData.isJson = filename.endsWith(".json");
    res.render("editor-edit", viewData);
});

// 4. Settings Page
app.get("/settings", (req, res) => {
    const fs = require('fs');
    let settings = {};
    try {
        if (fs.existsSync("settings.json")) {
            settings = JSON.parse(fs.readFileSync("settings.json", "utf8"));
        }
    } catch (e) {}
    
    res.render("settings", {
        page: "settings",
        title: "Settings",
        settings
    });
});


// --- API ROUTES (For Client-Side Interaction) ---

// 0. Settings API
app.get("/api/settings", (req, res) => {
    const fs = require('fs');
    try {
        const s = fs.existsSync("settings.json") ? JSON.parse(fs.readFileSync("settings.json", "utf8")) : {};
        res.json(s);
    } catch (e) {
        res.status(500).json({ error: "Failed to read settings" });
    }
});

app.post("/api/settings", (req, res) => {
    const fs = require('fs');
    const newSettings = req.body;
    
    try {
        fs.writeFileSync("settings.json", JSON.stringify(newSettings, null, 2));
        
        // Hot-update in-memory config for immediate effect where possible
        config.ENABLE_MEMBER_MIGRATION = newSettings.enable_member_migration;
        config.ENABLE_BROADCASTS = newSettings.enable_broadcasts;
        config.MIGRATION_SCHEDULE = newSettings.migration_schedule;
        config.MAX_DAILY_ADDITIONS = newSettings.max_daily_additions;
        config.IS_HEADLESS = newSettings.is_headless;
        config.TIMEZONE = newSettings.timezone || "Asia/Jerusalem";

        logger.info("⚙️ Settings updated via Web UI");
        res.json({ success: true });
    } catch (e) {
        logger.error("Failed to save settings", e);
        res.status(500).json({ error: "Failed to save settings" });
    }
});

// 1. Logs API (Initial fetch - still useful for polling or manual refresh if needed)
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

app.get("/api/member-info/:number", async (req, res) => {
    const number = req.params.number;
    const info = await bot.getMemberInfo(number);
    res.json(info);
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
