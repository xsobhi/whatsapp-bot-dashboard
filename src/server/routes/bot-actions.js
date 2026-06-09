const fs = require("fs");
const ExcelJS = require("exceljs");
const logger = require("../../logger");

module.exports = (app, { manager, upload }) => {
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

    app.post("/api/unquarantine", (req, res) => {
        if (!req.bot) return res.status(400).json({ error: "No bot selected" });
        const ok = req.bot.unquarantine();
        if (!ok) return res.status(409).json({ error: `Bot is not quarantined (status: ${req.bot.status})` });
        res.json({ success: true, message: "Quarantine cleared; reconnecting." });
    });

    // Wipe the Baileys auth state so the bot disconnects from the currently
    // paired WhatsApp account. A fresh QR is generated for the next pairing.
    app.post("/api/logout-bot", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            await req.bot.restartClient({ wipeAuth: true });
            res.json({ success: true, message: "WhatsApp session wiped; new QR will appear shortly." });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    app.post("/api/trigger-migration", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            req.bot.log("info", "Manual migration trigger requested via API");
            req.bot.processDailyMigration();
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
            res.json({ message: "Backup written to disk" });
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
            logger.error("Export Error:", err);
            res.status(500).send("Export failed");
        }
    });

    app.post("/api/import-excluded", upload.single("file"), async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            if (!req.file) return res.status(400).json({ error: "No file uploaded" });

            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.readFile(req.file.path);
            const sheet = workbook.worksheets[0];
            if (!sheet) return res.status(400).json({ error: "Empty workbook" });

            // First row is the header. Find the column index for each name we
            // accept (number/Number/Phone/Mobile, name/Name).
            const headers = {};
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
                    const ok = await req.bot.addExcludedMember(String(number), String(name || "Imported"));
                    if (ok) addedCount++;
                }
            }
            fs.unlinkSync(req.file.path);
            res.json({ success: true, count: addedCount });
        } catch (err) {
            logger.error("Import Error:", err);
            try { if (req.file?.path) fs.unlinkSync(req.file.path); } catch (e) {}
            res.status(500).json({ error: err.message });
        }
    });
};
