import RefreshService from "../models/RefreshService";
import type { BotLike } from "../types/bot";

type ServiceResult = { success: true; service: unknown } | { success: false; error: string };

export async function getRefreshServices(bot: BotLike) {
    return RefreshService.find({ botId: bot._mongoId }).sort({ date: -1 });
}

export async function addRefreshService(
    bot: BotLike,
    name: string,
    prefix: string,
    url: string,
    phoneField?: string,
    method?: string,
    successKeyword?: string,
    headers?: Record<string, string>,
    enabled?: boolean,
): Promise<ServiceResult> {
    try {
        const service = await RefreshService.create({
            botId: bot._mongoId,
            name,
            prefix,
            url,
            phoneField: phoneField || "phone_number",
            method: (method as "POST" | "GET") || "POST",
            successKeyword: successKeyword || '"status":true',
            headers: headers || {},
            enabled: enabled !== false,
        });
        return { success: true, service };
    } catch (err) {
        if ((err as { code?: number }).code === 11000) return { success: false, error: "A service with that prefix already exists for this bot." };
        return { success: false, error: (err as Error).message };
    }
}

export async function updateRefreshService(bot: BotLike, serviceId: string, updates: Record<string, unknown>): Promise<ServiceResult> {
    try {
        const allowed = ["name", "prefix", "url", "phoneField", "method", "successKeyword", "headers", "enabled"];
        const patch: Record<string, unknown> = {};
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
        if ((err as { code?: number }).code === 11000) return { success: false, error: "Another service already uses that prefix." };
        return { success: false, error: (err as Error).message };
    }
}

export async function deleteRefreshService(bot: BotLike, serviceId: string): Promise<{ success: boolean; error?: string }> {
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
