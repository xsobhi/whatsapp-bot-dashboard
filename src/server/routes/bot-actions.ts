import fs from "fs";
import ExcelJS from "exceljs";
import type { Application, Request, Response } from "express";
import type { Multer } from "multer";
import logger from "../../logger";
import type { BotManager } from "../../BotManager";

export default function register(app: Application, { manager, upload }: { manager: BotManager; upload: Multer }): void {
    app.get("/api/debug-bots", (_req: Request, res: Response) => {
        res.json(manager.getAllBots());
    });

    app.post("/api/restart", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            await (req.bot as any).restartClient();
            res.json({ success: true, message: "Restart initiated" });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.post("/api/unquarantine", (req: Request, res: Response) => {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const ok = (req.bot as any).unquarantine();
        if (!ok) return res.status(409).json({ error: `Bot is not quarantined (status: ${req.bot.status})` });
        res.json({ success: true, message: "Quarantine cleared; reconnecting." });
    });

    app.post("/api/logout-bot", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            await (req.bot as any).restartClient({ wipeAuth: true });
            res.json({ success: true, message: "WhatsApp session wiped; new QR will appear shortly." });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.post("/api/trigger-migration", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            (req.bot as any).log("info", "Manual migration trigger requested via API");
            (req.bot as any).processDailyMigration();
            res.json({ success: true, message: "Migration triggered" });
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });

    app.post("/api/backup", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const result = await (req.bot as any).performBackup();
            if (result.error) return res.status(400).json({ error: result.error });
            res.json({ message: "Backup written to disk" });
        } catch (err) {
            logger.error("Backup Route Error:", err as Error);
            res.status(500).json({ error: "Backup process failed" });
        }
    });

    app.get("/api/export-members", async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).send("No bot selected");
            const members = await (req.bot as any).getAllGroupMembers();
            if (!members.length) return res.status(404).send("No members found or bot not ready.");

            const workbook = new ExcelJS.Workbook();
            const sheet = workbook.addWorksheet("Members");
            sheet.columns = [
                { header: "name", key: "name", width: 28 },
                { header: "number", key: "number", width: 18 },
                { header: "group", key: "group", width: 32 },
                { header: "isAdmin", key: "isAdmin", width: 10 },
            ];
            sheet.addRows(members);
            sheet.getRow(1).font = { bold: true };

            const buf = await workbook.xlsx.writeBuffer();
            res.setHeader("Content-Disposition", "attachment; filename=GroupMembers.xlsx");
            res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            res.send(Buffer.from(buf));
        } catch (err) {
            logger.error("Export Error:", err as Error);
            res.status(500).send("Export failed");
        }
    });

    app.post("/api/import-excluded", upload.single("file"), async (req: Request, res: Response) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            if (!req.file) return res.status(400).json({ error: "No file uploaded" });

            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.readFile(req.file.path);
            const sheet = workbook.worksheets[0];
            if (!sheet) return res.status(400).json({ error: "Empty workbook" });

            const headers: Record<string, number> = {};
            sheet.getRow(1).eachCell((cell, idx) => {
                headers[String(cell.value || "").toLowerCase().trim()] = idx;
            });
            const numIdx = headers.number || headers.phone || headers.mobile;
            const nameIdx = headers.name;
            if (!numIdx) {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({ error: "No 'number' column found." });
            }

            let addedCount = 0;
            for (let i = 2; i <= sheet.rowCount; i++) {
                const row = sheet.getRow(i);
                const number = row.getCell(numIdx).value;
                const name = nameIdx ? row.getCell(nameIdx).value : "Imported";
                if (number) {
                    const ok = await (req.bot as any).addExcludedMember(String(number), String(name || "Imported"));
                    if (ok) addedCount++;
                }
            }
            fs.unlinkSync(req.file.path);
            res.json({ success: true, count: addedCount });
        } catch (err) {
            logger.error("Import Error:", err as Error);
            try { if (req.file?.path) fs.unlinkSync(req.file.path); } catch { /* ignore */ }
            res.status(500).json({ error: (err as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
