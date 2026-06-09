const logger = require("../../logger");

module.exports = (app) => {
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
            if (!name?.trim()) return res.status(400).json({ error: "Name is required" });
            if (!prefix?.trim()) return res.status(400).json({ error: "Prefix is required" });
            if (!url?.trim()) return res.status(400).json({ error: "URL is required" });

            const result = await req.bot.addRefreshService(
                name, prefix, url, phoneField, method, successKeyword, headers, enabled !== false
            );
            if (!result.success) return res.status(400).json({ error: result.error });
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
            const result = await req.bot.updateRefreshService(req.params.serviceId, req.body);
            if (!result.success) return res.status(400).json({ error: result.error });
            req.bot.log("info", `✅ Updated refresh service: ${req.body.name || "Unknown"}`);
            res.json({ success: true, service: result.service });
        } catch (err) {
            logger.error("Update Refresh Service Error:", err);
            res.status(500).json({ error: err.message });
        }
    });

    app.delete("/api/refresh-services/:serviceId", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const result = await req.bot.deleteRefreshService(req.params.serviceId);
            if (!result.success) return res.status(400).json({ error: result.error });
            req.bot.log("info", `✅ Deleted refresh service`);
            res.json({ success: true });
        } catch (err) {
            logger.error("Delete Refresh Service Error:", err);
            res.status(500).json({ error: err.message });
        }
    });

    app.post("/api/refresh-number/:prefix", async (req, res) => {
        try {
            if (!req.bot) return res.status(400).json({ error: "No bot selected" });
            const { phoneNumber } = req.body;
            if (!phoneNumber?.trim()) return res.status(400).json({ error: "Phone number is required" });
            const result = await req.bot.refreshNumberWithService(phoneNumber, req.params.prefix);
            res.json({ success: result !== false, result });
        } catch (err) {
            logger.error("Refresh Number Error:", err);
            res.status(500).json({ error: err.message });
        }
    });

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
};
