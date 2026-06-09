import type { Application, Request, Response } from "express";

export default function register(app: Application): void {
    app.get("/api/whatsapp-groups", async (req: Request, res: Response) => {
        if (!req.bot) return res.json([]);
        const groups = await (req.bot as any).getGroups();
        res.json(groups);
    });

    app.get("/api/member-info/:number", async (req: Request, res: Response) => {
        if (!req.bot) return res.json({ name: "", groups: [] });
        const info = await (req.bot as any).getMemberInfo(req.params.number);
        res.json(info);
    });
}

module.exports = register;
module.exports.default = register;
