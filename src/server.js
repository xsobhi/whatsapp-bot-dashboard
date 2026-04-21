const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const config = require("./config");
const logger = require("./logger");
const utils = require("./utils");
const BotManager = require("./BotManager");
const i18n = require("./i18n");
const multer = require("multer");
const xlsx = require("xlsx");
const fs = require("fs");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// Models
const Bot = require("./models/Bot");
const Schedule = require("./models/Schedule");
const ExcludedMember = require("./models/ExcludedMember");
const ExclusionKeyword = require("./models/ExclusionKeyword");
const RefreshService = require("./models/RefreshService");
const User = require("./models/User");
const MigrationHistory = require("./models/MigrationHistory");

// Middleware
const { authMiddleware, JWT_SECRET } = require("./middleware/auth");

const upload = multer({ dest: path.join(__dirname, "../.gemini/tmp") });

// Connect to MongoDB
const MONGO_URI = config.MONGO_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/whatsapp-bot';

mongoose.connect(MONGO_URI)
    .then(() => logger.info("system", "✅ Connected to MongoDB"))
    .catch(err => logger.error("system", "❌ MongoDB Connection Error: " + err));

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// View Engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../views"));

app.use(express.static(path.join(__dirname, "../public")));
app.use(express.json());
app.use(express.text());
app.use(cookieParser());

// Debug version
app.get("/version", (req, res) => {
    res.json({ 
        timestamp: "2026-04-02",
        node_env: process.env.NODE_ENV,
        cwd: process.cwd()
    });
});

// Bot Manager Singleton
const manager = new BotManager(io);
global.botManager = manager;

// Middleware: I18n
app.use(i18n.middleware);

// --- AUTH ROUTES (Public) ---

app.get("/login", (req, res) => {
    if (req.cookies['auth_token']) return res.redirect('/');
    res.render("login", { title: "Login", page: "login" });
});

app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });
        if (!user) return res.status(401).json({ error: "Invalid credentials" });

        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ error: "Invalid credentials" });

        const token = jwt.sign({ userId: user._id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
        res.cookie('auth_token', token, { httpOnly: true, maxAge: 604800000 }); // 7 days
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get("/logout", (req, res) => {
    res.clearCookie('auth_token');
    res.clearCookie('bot_id');
    res.redirect('/login');
});

// --- PROTECTED ROUTES ---

// Middleware: Verify Auth
app.use((req, res, next) => {
    if (req.path === '/api/trigger-migration' || req.path === '/api/debug-bots') return next();
    authMiddleware(req, res, next);
});

// Middleware: Resolve Bot Context (User Scoped)
app.use(async (req, res, next) => {
    // 1. Try Header (API)
    let botId = req.headers['x-bot-id'];
    
    // 2. Try Cookie (Browser)
    if (!botId && req.cookies && req.cookies['bot_id']) {
        botId = req.cookies['bot_id'];
    }

    // 3. Try Query (Optional override)
    if (req.query.botId) botId = req.query.botId;

    let bot = null;
    if (botId) {
        const candidateBot = manager.getBot(botId);
        // Security: Ensure bot belongs to user (or user is admin?)
        // For now strict ownership, unless it's the trigger-migration bypass
        if (candidateBot && (req.path === '/api/trigger-migration' || (req.user && candidateBot.userId && candidateBot.userId.toString() === req.user.userId))) {
            bot = candidateBot;
        }
    }
    
    // Default fallback: First bot of THIS user
    if (!bot && req.user) {
        bot = manager.getUserDefaultBot(req.user.userId);
    }

    req.bot = bot;
    res.locals.currentBot = bot;
    // Only show user's bots
    res.locals.allBots = req.user ? manager.getUserBots(req.user.userId) : [];
    res.locals.user = req.user;
    
    // If we have a bot, ensure cookie is set/synced for browser continuity
    if (bot && (!req.cookies['bot_id'] || req.cookies['bot_id'] !== bot.id)) {
        res.cookie('bot_id', bot.id, { maxAge: 900000000 });
    }

    next();
});

// --- NEW BOT MANAGEMENT ROUTES ---

// --- ADMIN ROUTES ---

// --- ADMIN ROUTES ---

app.get("/admin/users", async (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).send("Super Admin Access Only");
    const users = await User.find({}, '-password'); 
    res.render("admin-users", { title: "Manage Users", page: "admin-users", users });
});

app.get("/admin/create-user", (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).send("Super Admin Access Only");
    res.render("register", { title: "Create User", page: "create-user" });
});

app.post("/api/register", async (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ error: "Super Admin access required" });

    try {
        const { username, password, role, maxBots } = req.body;
        if (!username || !password) return res.status(400).json({ error: "Missing fields" });

        const existing = await User.findOne({ username });
        if (existing) return res.status(400).json({ error: "Username taken" });

        const hashedPassword = await bcrypt.hash(password, 10);
        const validRole = ['user', 'admin'].includes(role) ? role : 'user';
        const limit = maxBots ? parseInt(maxBots) : 3;

        await User.create({ username, password: hashedPassword, role: validRole, maxBots: limit });

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.put("/api/users/:id", async (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ error: "Super Admin access required" });
    try {
        const { username, password, role, maxBots } = req.body;
        const updateData = {};
        
        if (username) {
            const existing = await User.findOne({ username, _id: { $ne: req.params.id } });
            if (existing) return res.status(400).json({ error: "Username taken" });
            updateData.username = username;
        }

        if (password) {
            updateData.password = await bcrypt.hash(password, 10);
        }

        if (role) {
            updateData.role = ['user', 'admin', 'SUPER_ADMIN'].includes(role) ? role : 'user';
        }

        if (maxBots !== undefined) {
             updateData.maxBots = parseInt(maxBots);
        }

        await User.findByIdAndUpdate(req.params.id, updateData);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.delete("/api/users/:id", async (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ error: "Super Admin access required" });
    try {
        if (req.params.id === req.user.userId) return res.status(400).json({ error: "Cannot delete yourself" });
        await User.findByIdAndDelete(req.params.id);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post("/api/restart-system", async (req, res) => {
    if (req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ error: "Super Admin only" });

    try {
        logger.info("system", "System restart requested via Web UI");
        res.json({ success: true, message: "System restarting..." });
        setTimeout(() => process.exit(1), 1000);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- SETTINGS ROUTES (User Scoped) ---

app.get("/settings", async (req, res) => {
    try {
        const user = await User.findById(req.user.userId);
        let settings = user.settings || {};
        
        if (req.bot) {
            const botSettings = await req.bot.getSettings();
            settings = { ...settings, ...botSettings, botId: req.bot.id };
        }
        
        res.render("settings", { page: "settings", title: "Settings", settings });
    } catch (e) {
        res.status(500).send("Error loading settings");
    }
});

app.get("/api/settings", async (req, res) => {
    try {
        const user = await User.findById(req.user.userId);
        res.json(user.settings || {});
    } catch(e) { res.status(500).json({}); }
});

app.post("/api/settings", async (req, res) => {
    try {
        const botId = req.headers['x-bot-id'] || req.cookies['bot_id'];
        
        // If botId is provided and belongs to the user, we can save bot-specific settings
        if (botId) {
            const bot = manager.getBot(botId);
            if (bot && bot.userId.toString() === req.user.userId) {
                const Bot = require("./models/Bot");
                const botDoc = await Bot.findOne({ platformId: botId });
                if (botDoc) {
                    // Update bot-specific config
                    // We only save fields that should be bot-specific
                    const botSpecificFields = ['enable_broadcasts', 'enable_member_migration', 'enable_dm_refresh', 'browser_type'];
                    if (!botDoc.config) botDoc.config = new Map();
                    
                    for (const field of botSpecificFields) {
                        if (req.body[field] !== undefined) {
                            botDoc.config.set(field, String(req.body[field]));
                        }
                    }
                    await botDoc.save();
                }
            }
        }

        // Always update user-wide settings for fields that aren't bot-specific
        await User.findByIdAndUpdate(req.user.userId, { settings: req.body });
        
        // Refresh all bots for this user to pick up new settings
        const userBots = manager.getUserBots(req.user.userId);
        for (const botInfo of userBots) {
            const bot = manager.getBot(botInfo.id);
            if (bot && bot.status === 'ready') {
                bot.setupBroadcastCron();
                bot.setupMigrationCron();
            }
        }
        
        res.json({ success: true });
    } catch(e) { 
        console.error("Settings Update Error:", e);
        res.status(500).json({ error: e.message }); 
    }
});

// --- PROFILE ROUTES ---

app.get("/profile", (req, res) => {
    res.render("profile", { title: "My Profile", page: "profile" });
});

app.put("/api/profile", async (req, res) => {
    try {
        const { username, password } = req.body;
        const updateData = {};
        
        if (username) {
            const existing = await User.findOne({ username, _id: { $ne: req.user.userId } });
            if (existing) return res.status(400).json({ error: "Username taken" });
            updateData.username = username;
        }

        if (password) {
            updateData.password = await bcrypt.hash(password, 10);
        }

        await User.findByIdAndUpdate(req.user.userId, updateData);
        
        // Update cookie if username changed (optional but good practice)
        if (username) {
             const token = jwt.sign({ userId: req.user.userId, username: username, role: req.user.role }, JWT_SECRET, { expiresIn: '7d' });
             res.cookie('auth_token', token, { httpOnly: true, maxAge: 604800000 });
        }

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});


app.get("/api/bots", (req, res) => {
    // Return only user bots
    res.json(manager.getUserBots(req.user.userId));
});

app.post("/api/bots", async (req, res) => {
    try {
        const { name, platform } = req.body;
        if (!name) return res.status(400).json({ error: "Name required" });
        if (platform && !['whatsapp', 'telegram'].includes(platform)) {
            return res.status(400).json({ error: "Invalid platform" });
        }

        // Check Max Bots Limit
        const user = await User.findById(req.user.userId);
        const currentCount = manager.getUserBots(req.user.userId).length;
        if (currentCount >= (user.maxBots || 3)) {
            return res.status(403).json({ error: `Bot limit reached (${user.maxBots || 3} max). Contact admin.` });
        }

        const newBot = await manager.createBot(name, platform || 'whatsapp', null, req.user.userId);
        res.json({ success: true, bot: { id: newBot.id, name: newBot.name, platform: newBot.platform || 'whatsapp' } });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post("/api/bots/:id/switch", (req, res) => {
    const bot = manager.getBot(req.params.id);
    if (!bot || (bot.userId && bot.userId.toString() !== req.user.userId)) {
        return res.status(404).json({ error: "Bot not found or access denied" });
    }
    res.cookie('bot_id', bot.id, { maxAge: 900000000 });
    res.json({ success: true });
});

app.delete("/api/bots/:id", async (req, res) => {
    try {
        const botId = req.params.id;
        const bot = manager.getBot(botId);
        
        // Ownership Check
        // If bot is loaded in memory
        if (bot) {
            if (bot.userId && bot.userId.toString() !== req.user.userId) {
                return res.status(403).json({ error: "Access denied" });
            }
        } else {
             // If not in memory (e.g. crash loop), check DB
             const botDoc = await Bot.findOne({ platformId: botId });
             if (!botDoc) return res.status(404).json({ error: "Bot not found" });
             if (botDoc.userId.toString() !== req.user.userId) {
                 return res.status(403).json({ error: "Access denied" });
             }
        }

        await manager.deleteBot(botId);
        
        // Clear cookie if deleted bot was active
        if (req.cookies['bot_id'] === botId) {
            res.clearCookie('bot_id');
        }
        
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// --- BOT ACTION ROUTES ---

app.get("/api/debug-bots", (req, res) => {
    res.json(manager.getAllBots());
});

app.post("/api/restart", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        await req.bot.restartClient();
        res.json({ success: true, message: "Restart initiated" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/trigger-migration", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        req.bot.log("info", "Manual migration trigger requested via API");
        req.bot.processDailyMigration(); // Run async
        res.json({ success: true, message: "Migration triggered" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/backup", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const result = await req.bot.performBackup();
        if (result.error) return res.status(400).json({ error: result.error });
        res.json({ message: "Backup sent successfully to WhatsApp" });
    } catch (err) {
        logger.error("Backup Route Error:", err);
        res.status(500).json({ error: "Backup process failed" });
    }
});

app.get("/api/export-members", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).send("No bot selected");
        const members = await req.bot.getAllGroupMembers();
        if (!members.length) return res.status(404).send("No members found or bot not ready.");

        const ws = xlsx.utils.json_to_sheet(members);
        const wb = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(wb, ws, "Members");
        const buf = xlsx.write(wb, { type: "buffer", bookType: "xlsx" });

        res.setHeader("Content-Disposition", "attachment; filename=GroupMembers.xlsx");
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.send(buf);

    } catch (err) {
        logger.error("Export Error:", err);
        res.status(500).send("Export failed");
    }
});

app.post("/api/import-excluded", upload.single("file"), async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        if (!req.file) return res.status(400).json({ error: "No file uploaded" });

        const workbook = xlsx.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = xlsx.utils.sheet_to_json(sheet);

        let addedCount = 0;
        for (const row of rows) {
            const number = row.number || row.Number || row.Phone || row["Mobile"];
            const name = row.name || row.Name || "Imported";
            
            if (number) {
                const success = await req.bot.addExcludedMember(String(number), name);
                if (success) addedCount++;
            }
        }

        fs.unlinkSync(req.file.path);
        res.json({ success: true, count: addedCount });

    } catch (err) {
        logger.error("Import Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Exclusion Keywords Management APIs
app.get("/api/exclusion-keywords", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const keywords = await req.bot.getExclusionKeywords();
        res.json({ success: true, keywords });
    } catch (err) {
        logger.error("Get Keywords Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/exclusion-keywords", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { keyword } = req.body;
        
        if (!keyword || keyword.trim().length === 0) {
            return res.status(400).json({ error: "Keyword cannot be empty" });
        }
        
        const success = await req.bot.addExclusionKeyword(keyword);
        if (!success) {
            return res.status(400).json({ error: "Keyword already exists" });
        }
        
        res.json({ success: true, keyword: keyword.toLowerCase().trim() });
    } catch (err) {
        logger.error("Add Keyword Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.delete("/api/exclusion-keywords/:keyword", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { keyword } = req.params;
        
        const success = await req.bot.removeExclusionKeyword(keyword);
        if (!success) {
            return res.status(404).json({ error: "Keyword not found" });
        }
        
        res.json({ success: true });
    } catch (err) {
        logger.error("Delete Keyword Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Refresh Service Management APIs
app.get("/api/refresh-services", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const services = await req.bot.getRefreshServices();
        res.json({ success: true, services });
    } catch (err) {
        logger.error("Get Refresh Services Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/refresh-services", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { name, prefix, url, phoneField, method, successKeyword, headers, enabled } = req.body;
        
        if (!name || name.trim().length === 0) return res.status(400).json({ error: "Name is required" });
        if (!prefix || prefix.trim().length === 0) return res.status(400).json({ error: "Prefix is required" });
        if (!url || url.trim().length === 0) return res.status(400).json({ error: "URL is required" });

        const result = await req.bot.addRefreshService(name, prefix, url, phoneField, method, successKeyword, headers, enabled !== false);
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        req.bot.log("info", `✅ Added refresh service: ${name} (${prefix})`);
        res.json({ success: true, service: result.service });
    } catch (err) {
        logger.error("Add Refresh Service Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.put("/api/refresh-services/:serviceId", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { serviceId } = req.params;
        const updates = req.body;

        const result = await req.bot.updateRefreshService(serviceId, updates);
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        req.bot.log("info", `✅ Updated refresh service: ${updates.name || 'Unknown'}`);
        res.json({ success: true, service: result.service });
    } catch (err) {
        logger.error("Update Refresh Service Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.delete("/api/refresh-services/:serviceId", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { serviceId } = req.params;

        const result = await req.bot.deleteRefreshService(serviceId);
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        req.bot.log("info", `✅ Deleted refresh service`);
        res.json({ success: true });
    } catch (err) {
        logger.error("Delete Refresh Service Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Trigger refresh with prefix
app.post("/api/refresh-number/:prefix", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const { prefix } = req.params;
        const { phoneNumber } = req.body;
        
        if (!phoneNumber || phoneNumber.trim().length === 0) {
            return res.status(400).json({ error: "Phone number is required" });
        }

        const result = await req.bot.refreshNumberWithService(phoneNumber, prefix);
        
        res.json({ success: result !== false, result });
    } catch (err) {
        logger.error("Refresh Number Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Initialize default refresh services
app.post("/api/refresh-services/init-defaults", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        await req.bot.initializeDefaultRefreshServices();
        res.json({ success: true, message: "Default services initialized" });
    } catch (err) {
        logger.error("Init Defaults Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// --- SSR ROUTES ---

app.get("/", async (req, res) => {
    if (!req.bot) return res.render("no-bot", { title: "No Bot Selected", page: "dashboard" });

    const botState = { status: req.bot.status, qr: req.bot.lastQrCode };
    const logs = logger.getLogs().filter(l => l.message.includes(`[${req.bot.name}]`)); 
    
    // Stats from DB
    let stats = {
        schedules: await Schedule.countDocuments({ botId: req.bot._mongoId }),
        groups: 0,
        excluded: await ExcludedMember.countDocuments({ botId: req.bot._mongoId }),
        keywords: await ExclusionKeyword.countDocuments({ botId: req.bot._mongoId })
    };
    
    const scheduleDocs = await Schedule.find({ botId: req.bot._mongoId });
    stats.groups = new Set(
        scheduleDocs
            .map((schedule) => schedule.group || (Array.isArray(schedule.groups) ? schedule.groups[0] : ""))
            .filter(Boolean)
    ).size;

    res.render("dashboard", { 
        page: "dashboard",
        title: "Dashboard",
        state: botState,
        logs,
        stats
    });
});

app.get("/migration-history", (req, res) => {
    res.render("pages/migration-history", { title: "Migration History", page: "migration-history" });
});

app.get("/refresh-services", (req, res) => {
    res.render("pages/refresh-services", { title: "Refresh Services", page: "refresh-services" });
});

app.get("/api/migration-history", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const search = req.query.search || "";
        const startDate = req.query.startDate;
        const endDate = req.query.endDate;
        
        const query = { botId: req.bot._mongoId };

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: "i" } },
                { number: { $regex: search, $options: "i" } }
            ];
        }

        if (startDate || endDate) {
            query.timestamp = {};
            if (startDate) query.timestamp.$gte = new Date(startDate);
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.timestamp.$lte = end;
            }
        }

        const skip = (page - 1) * limit;

        const history = await MigrationHistory.find(query)
            .sort({ timestamp: -1 })
            .skip(skip)
            .limit(limit);

        const total = await MigrationHistory.countDocuments(query);

        res.json({
            history,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/migration-history/clear", async (req, res) => {
    try {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        await MigrationHistory.deleteMany({ botId: req.bot._mongoId });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/editor", (req, res) => {
    const files = config.EDITABLE_FILES;
    res.render("editor-list", {
        page: "editor",
        title: "File Editor",
        files
    });
});

app.get("/editor/:filename", async (req, res) => {
    const filename = req.params.filename;
    if (!config.EDITABLE_FILES.includes(filename) || !req.bot) {
        return res.status(404).render("error", { message: "File not found or access denied.", page: "error", title: "Error" });
    }
    
    // Map filename to DB field or collection
    let content = "";
    let data = [];
    let isJson = filename.endsWith(".json");
    
    const botDoc = await Bot.findOne({ platformId: req.bot.id });

    if (filename === 'schedules.json') {
        const schedules = await Schedule.find({ botId: botDoc._id });
        data = schedules.map(s => ({
            _id: s._id,
            name: s.name || "",
            group: s.group || (Array.isArray(s.groups) ? s.groups[0] || "" : ""),
            message: s.message || botDoc.files.message || "",
            cron: s.cron,
            enabled: s.enabled
        }));
        return res.render("pages/schedules", { page: "editor", filename, title: filename, data });

    } else if (filename === 'excluded_members.json') {
        const excluded = await ExcludedMember.find({ botId: botDoc._id }).sort({ date: -1 }).limit(100); // Limit for performance?
        data = excluded.map(e => ({ number: e.number, name: e.name, date: e.date }));
        return res.render("pages/excluded", { page: "editor", filename, title: filename, data });

    } else if (filename === 'exclusion_keywords.json') {
        const keywords = await ExclusionKeyword.find({ botId: botDoc._id }).sort({ date: -1 });
        data = keywords.map(k => ({ keyword: k.keyword, date: k.date }));
        return res.render("pages/keywords", { page: "editor", filename, title: filename, data });

    } else if (filename === 'groups.txt' || filename === 'message.txt') {
        return res.redirect("/editor/schedules.json");

    } else if (filename === 'source_groups.txt') {
        content = botDoc.files.source_groups;
        data = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        return res.render("pages/list", { page: "editor", filename, title: filename, data, listType: 'Source Groups' });

    } else if (filename === 'refresh_groups.txt') {
        content = botDoc.files.refresh_groups;
        data = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        return res.render("pages/list", { page: "editor", filename, title: "Refresh Groups", data, listType: 'Refresh Allowed Groups' });

    } else if (filename === 'target_group.txt') {
        content = botDoc.files.target_group;
        const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        return res.render("pages/single", { page: "editor", filename, title: filename, currentValue: lines[0] || "" });
    }

    res.render("editor-edit", { page: "editor", filename, title: filename, content, isJson });
});

// 1. Logs API
app.get("/api/logs", (req, res) => {
    const target = req.bot ? `[${req.bot.name}]` : "";
    const logs = logger.getLogs().filter(l => l.message.includes(target) || l.type === 'system');
    res.json(logs);
});

// 2. Data API (Replaces Files API)
app.get("/api/files", (req, res) => {
    res.json(config.EDITABLE_FILES);
});

// Generic GET for content is tricky because some are arrays in DB, some are strings in DB.
// The Editor UI expects raw content or JSON.
// We'll stick to specialized routes above for rendering, but API calls (save) need handling.

app.post("/api/files/:filename", async (req, res) => {
    if (!req.bot) return res.status(403).json({ error: "Access denied" });
    const filename = req.params.filename;
    const { content } = req.body; // For text files: string. For JSON files: JSON string?

    try {
        const botDoc = await Bot.findOne({ platformId: req.bot.id });
        
        if (filename === 'groups.txt' || filename === 'message.txt') {
            return res.status(410).json({ error: "This editor was removed. Manage per-group message content and timing from schedules instead." });
        } else if (filename === 'source_groups.txt') {
            botDoc.files.source_groups = content;
            await botDoc.save();
        } else if (filename === 'target_group.txt') {
            botDoc.files.target_group = content;
            await botDoc.save();
        } else if (filename === 'refresh_groups.txt') {
            botDoc.files.refresh_groups = content;
            await botDoc.save();
        } else if (filename === 'schedules.json') {
            const scheds = JSON.parse(content);
            await Schedule.deleteMany({ botId: botDoc._id });
            const docs = scheds
                .map(s => ({
                    botId: botDoc._id,
                    name: (s.name || "").trim(),
                    group: (s.group || "").trim(),
                    message: s.message || "",
                    cron: Array.isArray(s.cron) ? s.cron.filter(Boolean) : [],
                    enabled: s.enabled !== false,
                    groups: (s.group || "").trim() ? [(s.group || "").trim()] : []
                }))
                .filter(s => s.name || s.group || s.message || s.cron.length > 0);

            if (docs.length > 0) {
                await Schedule.insertMany(docs);
            }

            req.bot.setupBroadcastCron();
            
        } else if (filename === 'excluded_members.json') {
             // Re-upload logic? Or just append?
             // Usually editor sends FULL content.
             // If full content, we replace.
             const members = JSON.parse(content);
             await ExcludedMember.deleteMany({ botId: botDoc._id });
             const docs = members.map(m => ({
                 botId: botDoc._id,
                 number: m.number,
                 name: m.name,
                 date: m.date
             }));
             await ExcludedMember.insertMany(docs);

        } else if (filename === 'exclusion_keywords.json') {
             const keywords = JSON.parse(content);
             await ExclusionKeyword.deleteMany({ botId: botDoc._id });
             const docs = keywords.map(k => ({
                 botId: botDoc._id,
                 keyword: (k.keyword || "").toLowerCase().trim(),
                 date: k.date
             })).filter(k => k.keyword.length > 0);
             if (docs.length > 0) {
                 await ExclusionKeyword.insertMany(docs);
             }

        } else {
             return res.status(400).json({ error: "Unknown file type" });
        }
        
        req.bot.log(`info`, `📝 Data updated via Web UI: ${filename}`);
        res.json({ success: true });

    } catch (e) {
        logger.error("API Save Error", e);
        res.status(500).json({ error: e.message });
    }
});


// 3. WhatsApp Data API
app.get("/api/whatsapp-groups", async (req, res) => {
    if (!req.bot) return res.json([]);
    const groups = await req.bot.getGroups();
    res.json(groups);
});

app.get("/api/member-info/:number", async (req, res) => {
    if (!req.bot) return res.json({ name: "", groups: [] });
    const number = req.params.number;
    const info = await req.bot.getMemberInfo(number);
    res.json(info);
});

// --- SOCKET.IO ---
io.on("connection", (socket) => {
    socket.on('join-bot', (botId) => {
        socket.join(`bot_${botId}`);
        const bot = manager.getBot(botId);
        if (bot) {
             socket.emit('status', { botId, status: bot.status, qr: bot.lastQrCode });
        }
    });
    socket.emit("init", { logs: logger.getLogs() });
});

// --- STARTUP ---
function start() {
    // 1. Initialize Bot Manager
    manager.init();

    // 2. Start Web Server
    try {
        server.listen(config.PORT, () => {
             logger.info("system", `🚀 Web Interface running on http://localhost:${config.PORT}`);
        });
    } catch (e) {
        console.error("Server Start Error:", e);
    }
}

// Global Error Handlers
process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
});
process.on('unhandledRejection', (reason, p) => {
    console.error('UNHANDLED REJECTION:', reason);
});

if (require.main === module) {
    start();
}

module.exports = { start };
