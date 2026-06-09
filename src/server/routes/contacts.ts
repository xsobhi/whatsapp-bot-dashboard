import type { Application, Request, Response } from "express";

export default function register(app: Application): void {
    app.get("/api/contacts", async (req: Request, res: Response) => {
        if (!req.bot) return res.json({ contacts: [] });
        try {
            const members = await (req.bot as any).getAllGroupMembers();
            const seen = new Map<string, { number: string; name: string }>();
            for (const m of members) {
                if (!m.number) continue;
                if (!seen.has(m.number)) seen.set(m.number, { number: m.number, name: m.name || m.number });
            }
            const contacts = Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
            res.json({ contacts });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
