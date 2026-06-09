const logger = require("../../logger");

module.exports = (app) => {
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
            if (!success) return res.status(400).json({ error: "Keyword already exists" });
            res.json({ success: true, keyword: keyword.toLowerCase().trim() });
        } catch (err) {
            logger.error("Add Keyword Error:", err);
            res.status(500).json({ error: err.message });
        }
    });

    app.delete("/api/exclusion-keywords/:keyword", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const success = await req.bot.removeExclusionKeyword(req.params.keyword);
            if (!success) return res.status(404).json({ error: "Keyword not found" });
            res.json({ success: true });
        } catch (err) {
            logger.error("Delete Keyword Error:", err);
            res.status(500).json({ error: err.message });
        }
    });
};
