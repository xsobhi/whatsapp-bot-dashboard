const config = require("../../config");
const logger = require("../../logger");
const Bot = require("../../models/Bot");
const Schedule = require("../../models/Schedule");
const ExcludedMember = require("../../models/ExcludedMember");
const ExclusionKeyword = require("../../models/ExclusionKeyword");

async function renderEditor(req, res) {
    const filename = req.params.filename;
    if (!config.EDITABLE_FILES.includes(filename) || !req.bot) {
        return res.status(404).render("error", { message: "File not found or access denied.", page: "error", title: "Error" });
    }
    const botDoc = await Bot.findOne({ platformId: req.bot.id });
    if (filename === "schedules.json") return renderSchedules(res, filename, botDoc);
    if (filename === "excluded_members.json") return renderExcluded(res, filename, botDoc);
    if (filename === "exclusion_keywords.json") return renderKeywords(res, filename, botDoc);
    if (filename === "groups.txt" || filename === "message.txt") return res.redirect("/editor/schedules.json");
    if (filename === "source_groups.txt") return renderList(res, filename, botDoc.files.source_groups, "Source Groups");
    if (filename === "refresh_groups.txt") return renderList(res, filename, botDoc.files.refresh_groups, "Refresh Allowed Groups", "Refresh Groups");
    if (filename === "target_group.txt") return renderSingle(res, filename, botDoc.files.target_group);
    res.render("editor-edit", { page: "editor", filename, title: filename, content: "", isJson: filename.endsWith(".json") });
}

async function renderSchedules(res, filename, botDoc) {
    const schedules = await Schedule.find({ botId: botDoc._id });
    const data = schedules.map((s) => ({
        _id: s._id,
        name: s.name || "",
        group: s.group || (Array.isArray(s.groups) ? s.groups[0] || "" : ""),
        message: s.message || botDoc.files.message || "",
        cron: s.cron,
        enabled: s.enabled,
    }));
    res.render("pages/schedules", { page: "editor", filename, title: filename, data });
}

async function renderExcluded(res, filename, botDoc) {
    const excluded = await ExcludedMember.find({ botId: botDoc._id }).sort({ date: -1 }).limit(100);
    const data = excluded.map((e) => ({ number: e.number, name: e.name, date: e.date }));
    res.render("pages/excluded", { page: "editor", filename, title: filename, data });
}

async function renderKeywords(res, filename, botDoc) {
    const keywords = await ExclusionKeyword.find({ botId: botDoc._id }).sort({ date: -1 });
    const data = keywords.map((k) => ({ keyword: k.keyword, date: k.date }));
    res.render("pages/keywords", { page: "editor", filename, title: filename, data });
}

function renderList(res, filename, raw, listType, title) {
    const data = (raw || "").split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
    res.render("pages/list", { page: "editor", filename, title: title || filename, data, listType });
}

function renderSingle(res, filename, raw) {
    const lines = (raw || "").split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
    res.render("pages/single", { page: "editor", filename, title: filename, currentValue: lines[0] || "" });
}

module.exports = (app) => {
    app.get("/editor", (req, res) => {
        res.render("editor-list", { page: "editor", title: "File Editor", files: config.EDITABLE_FILES });
    });
    app.get("/editor/:filename", renderEditor);

    app.get("/api/logs", (req, res) => {
        const target = req.bot ? `[${req.bot.name}]` : "";
        const logs = logger.getLogs().filter((l) => l.message.includes(target) || l.type === "system");
        res.json(logs);
    });

    app.get("/api/files", (req, res) => res.json(config.EDITABLE_FILES));

    app.post("/api/files/:filename", saveFile);
};

async function saveFile(req, res) {
    if (!req.bot) return res.status(403).json({ error: "Access denied" });
    const filename = req.params.filename;
    const { content } = req.body;
    try {
        const botDoc = await Bot.findOne({ platformId: req.bot.id });
        if (filename === "groups.txt" || filename === "message.txt") {
            return res.status(410).json({ error: "This editor was removed. Manage per-group message content and timing from schedules instead." });
        }
        if (filename === "source_groups.txt") { botDoc.files.source_groups = content; await botDoc.save(); }
        else if (filename === "target_group.txt") { botDoc.files.target_group = content; await botDoc.save(); }
        else if (filename === "refresh_groups.txt") { botDoc.files.refresh_groups = content; await botDoc.save(); }
        else if (filename === "schedules.json") await saveSchedules(content, botDoc, req.bot);
        else if (filename === "excluded_members.json") await saveExcluded(content, botDoc);
        else if (filename === "exclusion_keywords.json") await saveKeywords(content, botDoc);
        else return res.status(400).json({ error: "Unknown file type" });

        req.bot.log("info", `📝 Data updated via Web UI: ${filename}`);
        res.json({ success: true });
    } catch (e) {
        logger.error("API Save Error", e);
        res.status(500).json({ error: e.message });
    }
}

async function saveSchedules(content, botDoc, bot) {
    const scheds = JSON.parse(content);
    await Schedule.deleteMany({ botId: botDoc._id });
    const docs = scheds
        .map((s) => ({
            botId: botDoc._id,
            name: (s.name || "").trim(),
            group: (s.group || "").trim(),
            message: s.message || "",
            cron: Array.isArray(s.cron) ? s.cron.filter(Boolean) : [],
            enabled: s.enabled !== false,
            groups: (s.group || "").trim() ? [(s.group || "").trim()] : [],
        }))
        .filter((s) => s.name || s.group || s.message || s.cron.length > 0);
    if (docs.length > 0) await Schedule.insertMany(docs);
    bot.setupBroadcastCron();
}

async function saveExcluded(content, botDoc) {
    const members = JSON.parse(content);
    await ExcludedMember.deleteMany({ botId: botDoc._id });
    const docs = members.map((m) => ({ botId: botDoc._id, number: m.number, name: m.name, date: m.date }));
    if (docs.length > 0) await ExcludedMember.insertMany(docs);
}

async function saveKeywords(content, botDoc) {
    const keywords = JSON.parse(content);
    await ExclusionKeyword.deleteMany({ botId: botDoc._id });
    const docs = keywords
        .map((k) => ({ botId: botDoc._id, keyword: (k.keyword || "").toLowerCase().trim(), date: k.date }))
        .filter((k) => k.keyword.length > 0);
    if (docs.length > 0) await ExclusionKeyword.insertMany(docs);
}
