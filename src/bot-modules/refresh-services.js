const RefreshService = require("../models/RefreshService");

async function getRefreshServices(bot) {
    return RefreshService.find({ botId: bot._mongoId }).sort({ date: -1 });
}

async function addRefreshService(bot, name, prefix, url, phoneField, method, successKeyword, headers, enabled) {
    try {
        const service = await RefreshService.create({
            botId: bot._mongoId,
            name,
            prefix,
            url,
            phoneField: phoneField || "phone_number",
            method: method || "POST",
            successKeyword: successKeyword || '"status":true',
            headers: headers || {},
            enabled: enabled !== false,
        });
        return { success: true, service };
    } catch (err) {
        if (err.code === 11000) return { success: false, error: "A service with that prefix already exists for this bot." };
        return { success: false, error: err.message };
    }
}

async function updateRefreshService(bot, serviceId, updates) {
    try {
        const allowed = ["name", "prefix", "url", "phoneField", "method", "successKeyword", "headers", "enabled"];
        const patch = {};
        for (const key of allowed) {
            if (updates[key] !== undefined) patch[key] = updates[key];
        }
        patch.updatedAt = new Date();
        const service = await RefreshService.findOneAndUpdate(
            { _id: serviceId, botId: bot._mongoId },
            patch,
            { new: true },
        );
        if (!service) return { success: false, error: "Service not found" };
        return { success: true, service };
    } catch (err) {
        if (err.code === 11000) return { success: false, error: "Another service already uses that prefix." };
        return { success: false, error: err.message };
    }
}

async function deleteRefreshService(bot, serviceId) {
    const result = await RefreshService.deleteOne({ _id: serviceId, botId: bot._mongoId });
    if (result.deletedCount === 0) return { success: false, error: "Service not found" };
    return { success: true };
}

module.exports = {
    getRefreshServices,
    addRefreshService,
    updateRefreshService,
    deleteRefreshService,
};
