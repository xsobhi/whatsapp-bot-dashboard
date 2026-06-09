import type { Application, Request, Response } from "express";
import config from "../../config";
import logger from "../../logger";
import Bot from "../../models/Bot";
import Schedule from "../../models/Schedule";
import ExcludedMember from "../../models/ExcludedMember";
import ExclusionKeyword from "../../models/ExclusionKeyword";

async function renderEditor(req: Request, res: Response): Promise<void> {
    const filename = String(req.params.filename);
    if (!config.EDITABLE_FILES.includes(filename) || !req.bot) {
        res.status(404).render("error", { message: "File not found or access denied.", page: "error", title: "Error" });
        return;
    }
    const botDoc = await Bot.findOne({ platformId: req.bot.id });
    if (!botDoc) {
        res.status(404).render("error", { message: "Bot not found.", page: "error", title: "Error" });
        return;
    }
    if (filename === "schedules.json") return renderSchedules(res, filename, botDoc);
    if (filename === "excluded_members.json") return renderExcluded(res, filename, botDoc);
    if (filename === "exclusion_keywords.json") return renderKeywords(res, filename, botDoc);
    if (filename === "groups.txt" || filename === "message.txt") { res.redirect("/editor/schedules.json"); return; }
    if (filename === "source_groups.txt") return renderList(res, filename, botDoc.files.source_groups, "Source Groups");
    if (filename === "refresh_groups.txt") return renderList(res, filename, botDoc.files.refresh_groups, "Refresh Allowed Groups", "Refresh Groups");
    if (filename === "target_group.txt") return renderSingle(res, filename, botDoc.files.target_group);
    res.render("editor-edit", { page: "editor", filename, title: filename, content: "", isJson: filename.endsWith(".json") });
}

async function renderSchedules(res: Response, filename: string, botDoc: any): Promise<void> {
    const schedules = await Schedule.find({ botId: botDoc._id });
    const data = schedules.map((s: any) => ({
        _id: s._id,
        name: s.name || "",
        group: s.group || (Array.isArray(s.groups) ? s.groups[0] || "" : ""),
        message: s.message || botDoc.files.message || "",
        cron: s.cron,
        enabled: s.enabled,
    }));
    res.render("pages/schedules", { page: "editor", filename, title: filename, data });
}

async function renderExcluded(res: Response, filename: string, botDoc: any): Promise<void> {
    const excluded = await ExcludedMember.find({ botId: botDoc._id }).sort({ date: -1 }).limit(100);
    const data = excluded.map((e: any) => ({ number: e.number, name: e.name, date: e.date }));
    res.render("pages/excluded", { page: "editor", filename, title: filename, data });
}

async function renderKeywords(res: Response, filename: string, botDoc: any): Promise<void> {
    const keywords = await ExclusionKeyword.find({ botId: botDoc._id }).sort({ date: -1 });
    const data = keywords.map((k: any) => ({ keyword: k.keyword, date: k.date }));
    res.render("pages/keywords", { page: "editor", filename, title: filename, data });
}

function renderList(res: Response, filename: string, raw: string, listType: string, title?: string): void {
    const data = (raw || "").split("\n").map((l: string) => l.trim()).filter((l: string) => l.length > 0);
    res.render("pages/list", { page: "editor", filename, title: title || filename, data, listType });
}

function renderSingle(res: Response, filename: string, raw: string): void {
    const lines = (raw || "").split("\n").map((l: string) => l.trim()).filter((l: string) => l.length > 0);
    res.render("pages/single", { page: "editor", filename, title: filename, currentValue: lines[0] || "" });
}

async function saveFile(req: Request, res: Response): Promise<void> {
    if (!req.bot) { res.status(403).json({ error: "Access denied" }); return; }
    const filename = String(req.params.filename);
    const { content } = req.body as { content: string };
    try {
        const botDoc = await Bot.findOne({ platformId: req.bot.id });
        if (!botDoc) { res.status(404).json({ error: "Bot not found" }); return; }
        if (filename === "groups.txt" || filename === "message.txt") {
            res.status(410).json({ error: "This editor was removed. Manage per-group message content and timing from schedules instead." });
            return;
        }
        if (filename === "source_groups.txt") { botDoc.files.source_groups = content; await botDoc.save(); }
        else if (filename === "target_group.txt") { botDoc.files.target_group = content; await botDoc.save(); }
        else if (filename === "refresh_groups.txt") { botDoc.files.refresh_groups = content; await botDoc.save(); }
        else if (filename === "schedules.json") await saveSchedules(content, botDoc, req.bot);
        else if (filename === "excluded_members.json") await saveExcluded(content, botDoc);
        else if (filename === "exclusion_keywords.json") await saveKeywords(content, botDoc);
        else { res.status(400).json({ error: "Unknown file type" }); return; }

        (req.bot as any).log("info", `📝 Data updated via Web UI: ${filename}`);
        res.json({ success: true });
    } catch (e) {
        logger.error("API Save Error", e as Error);
        res.status(500).json({ error: (e as Error).message });
    }
}

async function saveSchedules(content: string, botDoc: any, bot: any): Promise<void> {
    const scheds = JSON.parse(content);
    await Schedule.deleteMany({ botId: botDoc._id });
    const docs = scheds
        .map((s: any) => ({
            botId: botDoc._id,
            name: (s.name || "").trim(),
            group: (s.group || "").trim(),
            message: s.message || "",
            cron: Array.isArray(s.cron) ? s.cron.filter(Boolean) : [],
            enabled: s.enabled !== false,
            groups: (s.group || "").trim() ? [(s.group || "").trim()] : [],
        }))
        .filter((s: any) => s.name || s.group || s.message || s.cron.length > 0);
    if (docs.length > 0) await Schedule.insertMany(docs);
    bot.setupBroadcastCron();
}

async function saveExcluded(content: string, botDoc: any): Promise<void> {
    const members = JSON.parse(content);
    await ExcludedMember.deleteMany({ botId: botDoc._id });
    const docs = members.map((m: any) => ({ botId: botDoc._id, number: m.number, name: m.name, date: m.date }));
    if (docs.length > 0) await ExcludedMember.insertMany(docs);
}

async function saveKeywords(content: string, botDoc: any): Promise<void> {
    const keywords = JSON.parse(content);
    await ExclusionKeyword.deleteMany({ botId: botDoc._id });
    const docs = keywords
        .map((k: any) => ({ botId: botDoc._id, keyword: (k.keyword || "").toLowerCase().trim(), date: k.date }))
        .filter((k: any) => k.keyword.length > 0);
    if (docs.length > 0) await ExclusionKeyword.insertMany(docs);
}

export default function register(app: Application): void {
    app.get("/editor", (_req: Request, res: Response) => {
        res.render("editor-list", { page: "editor", title: "File Editor", files: config.EDITABLE_FILES });
    });
    app.get("/editor/:filename", renderEditor);

    app.get("/api/logs", (req: Request, res: Response) => {
        const target = req.bot ? `[${(req.bot as any).name}]` : "";
        const logs = (logger as any).getLogs().filter((l: any) => l.message.includes(target) || l.type === "system");
        res.json(logs);
    });

    app.get("/api/files", (_req: Request, res: Response) => res.json(config.EDITABLE_FILES));

    app.post("/api/files/:filename", saveFile);
}

module.exports = register;
module.exports.default = register;
