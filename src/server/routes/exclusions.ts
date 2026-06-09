import type { Application, Request, Response } from "express";
import logger from "../../logger";

export default function register(app: Application): void {
    app.get("/api/exclusion-keywords", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const keywords = await (req.bot as any).getExclusionKeywords();
            res.json({ success: true, keywords });
        } catch (err) {
            logger.error("Get Keywords Error:", err as Error);
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.post("/api/exclusion-keywords", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const { keyword } = req.body as { keyword?: string };
            if (!keyword || keyword.trim().length === 0) {
                return res.status(400).json({ error: "Keyword cannot be empty" });
            }
            const success = await (req.bot as any).addExclusionKeyword(keyword);
            if (!success) return res.status(400).json({ error: "Keyword already exists" });
            res.json({ success: true, keyword: keyword.toLowerCase().trim() });
        } catch (err) {
            logger.error("Add Keyword Error:", err as Error);
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.delete("/api/exclusion-keywords/:keyword", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const success = await (req.bot as any).removeExclusionKeyword(req.params.keyword);
            if (!success) return res.status(404).json({ error: "Keyword not found" });
            res.json({ success: true });
        } catch (err) {
            logger.error("Delete Keyword Error:", err as Error);
            res.status(500).json({ error: (err as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
