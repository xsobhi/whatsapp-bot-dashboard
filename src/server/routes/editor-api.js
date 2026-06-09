const Bot = require("../../models/Bot");
const Schedule = require("../../models/Schedule");
const ExcludedMember = require("../../models/ExcludedMember");
const ExclusionKeyword = require("../../models/ExclusionKeyword");
const logger = require("../../logger");

const SLUGS = {
    "source-groups": { kind: "text-list", field: "source_groups" },
    "target-group": { kind: "single", field: "target_group" },
    "refresh-groups": { kind: "text-list", field: "refresh_groups" },
    "schedules": { kind: "schedules" },
    "excluded": { kind: "excluded" },
    "keywords": { kind: "keywords" },
};

async function loadSlug(bot, slug) {
    const spec = SLUGS[slug];
    if (!spec) return { error: "Unknown editor slug", status: 404 };
    const botDoc = await Bot.findOne({ platformId: bot.id });
    if (!botDoc) return { error: "Bot not found", status: 404 };

    if (spec.kind === "text-list" || spec.kind === "single") {
        const raw = botDoc.files[spec.field] || "";
        const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
        return spec.kind === "single" ? { value: lines[0] || "" } : { items: lines };
    }
    if (spec.kind === "schedules") {
        const docs = await Schedule.find({ botId: botDoc._id }).sort({ _id: 1 });
        const items = docs.map((s) => ({
            _id: String(s._id),
            name: s.name || "",
            group: s.group || (Array.isArray(s.groups) ? s.groups[0] || "" : ""),
            message: s.message || botDoc.files.message || "",
            cron: Array.isArray(s.cron) ? s.cron : [],
            enabled: s.enabled !== false,
        }));
        return { items };
    }
    if (spec.kind === "excluded") {
        const docs = await ExcludedMember.find({ botId: botDoc._id }).sort({ date: -1 });
        const items = docs.map((e) => ({ _id: String(e._id), number: e.number, name: e.name, date: e.date }));
        return { items };
    }
    if (spec.kind === "keywords") {
        const docs = await ExclusionKeyword.find({ botId: botDoc._id }).sort({ date: -1 });
        const items = docs.map((k) => ({ _id: String(k._id), keyword: k.keyword, date: k.date }));
        return { items };
    }
    return { error: "Unhandled kind", status: 500 };
}

async function saveSlug(bot, slug, body) {
    const spec = SLUGS[slug];
    if (!spec) return { error: "Unknown editor slug", status: 404 };
    const botDoc = await Bot.findOne({ platformId: bot.id });
    if (!botDoc) return { error: "Bot not found", status: 404 };

    if (spec.kind === "text-list") {
        const items = Array.isArray(body.items) ? body.items : [];
        botDoc.files[spec.field] = items.map((s) => String(s).trim()).filter(Boolean).join("\n");
        await botDoc.save();
        return { ok: true };
    }
    if (spec.kind === "single") {
        const value = String(body.value || "").trim();
        botDoc.files[spec.field] = value;
        await botDoc.save();
        return { ok: true };
    }
    if (spec.kind === "schedules") {
        const items = Array.isArray(body.items) ? body.items : [];
        await Schedule.deleteMany({ botId: botDoc._id });
        const docs = items
            .map((s) => ({
                botId: botDoc._id,
                name: String(s.name || "").trim(),
                group: String(s.group || "").trim(),
                message: String(s.message || ""),
                cron: Array.isArray(s.cron) ? s.cron.filter(Boolean) : [],
                enabled: s.enabled !== false,
                groups: String(s.group || "").trim() ? [String(s.group).trim()] : [],
            }))
            .filter((s) => s.name || s.group || s.message || s.cron.length > 0);
        if (docs.length > 0) await Schedule.insertMany(docs);
        bot.setupBroadcastCron();
        return { ok: true };
    }
    if (spec.kind === "excluded") {
        const items = Array.isArray(body.items) ? body.items : [];
        await ExcludedMember.deleteMany({ botId: botDoc._id });
        const docs = items
            .map((m) => ({
                botId: botDoc._id,
                number: String(m.number || "").replace(/[^0-9]/g, ""),
                name: m.name || "",
                date: m.date || new Date(),
            }))
            .filter((m) => m.number);
        if (docs.length > 0) await ExcludedMember.insertMany(docs);
        return { ok: true };
    }
    if (spec.kind === "keywords") {
        const items = Array.isArray(body.items) ? body.items : [];
        await ExclusionKeyword.deleteMany({ botId: botDoc._id });
        const docs = items
            .map((k) => ({
                botId: botDoc._id,
                keyword: String(k.keyword || "").toLowerCase().trim(),
                date: k.date || new Date(),
            }))
            .filter((k) => k.keyword);
        if (docs.length > 0) await ExclusionKeyword.insertMany(docs);
        return { ok: true };
    }
    return { error: "Unhandled kind", status: 500 };
}

module.exports = (app) => {
    app.get("/api/editor/:slug", async (req, res) => {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        try {
            const result = await loadSlug(req.bot, req.params.slug);
            if (result.error) return res.status(result.status || 500).json({ error: result.error });
            res.json(result);
        } catch (err) {
            logger.error("editor GET error:", err);
            res.status(500).json({ error: err.message });
        }
    });

    app.post("/api/editor/:slug", async (req, res) => {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        try {
            const result = await saveSlug(req.bot, req.params.slug, req.body || {});
            if (result.error) return res.status(result.status || 500).json({ error: result.error });
            req.bot.log("info", `📝 Updated via editor: ${req.params.slug}`);
            res.json(result);
        } catch (err) {
            logger.error("editor POST error:", err);
            res.status(500).json({ error: err.message });
        }
    });
};
