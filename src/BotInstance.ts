import path from "path";
import type { Types } from "mongoose";
import type { Server as SocketServer } from "socket.io";

import { WhatsAppClient } from "./whatsapp-client";
import config from "./config";
import logger from "./logger";
import Bot from "./models/Bot";

import * as helpers from "./bot-modules/helpers";
import * as migration from "./bot-modules/migration";
import * as broadcast from "./bot-modules/broadcast";
import * as refresh from "./bot-modules/refresh";
import { setupEvents } from "./bot-modules/events";
import * as backup from "./bot-modules/backup";
import { setupHeartbeatCron } from "./bot-modules/heartbeat";
import * as members from "./bot-modules/members";
import * as exclusions from "./bot-modules/exclusions";
import * as refreshServices from "./bot-modules/refresh-services";
import { notify } from "./alerts";
import type { LogType } from "./types/bot";

const AUTH_ROOT = "bots_auth_baileys";

interface BotData {
    platformId: string;
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    name: string;
    platform?: string;
    restartCount?: number;
    quarantinedAt?: Date | null;
}

export class BotInstance {
    id: string;
    _mongoId: Types.ObjectId;
    userId: Types.ObjectId;
    name: string;
    platform: string;
    io: SocketServer | null;
    client: WhatsAppClient | null;
    lastQrCode: string | null;
    status: string;
    isRestarting: boolean;
    restartCount: number;
    quarantinedAt: Date | null;
    isGettingChats: boolean;
    contactCache: Map<string, string>;
    broadcastTasks: { stop(): void }[];
    migrationTasks: { stop(): void }[];
    backupTasks: { stop(): void }[];
    heartbeatTasks: { stop(): void }[];
    refreshRateLimits?: Map<string, number>;
    _chatsMutex?: { runExclusive: <T>(cb: () => Promise<T>) => Promise<T> };

    constructor(botData: BotData, io: SocketServer | null) {
        this.id = botData.platformId;
        this._mongoId = botData._id;
        this.userId = botData.userId;
        this.name = botData.name;
        this.platform = botData.platform || "whatsapp";
        this.io = io;
        this.client = null;
        this.lastQrCode = null;
        this.status = "disconnected";
        this.isRestarting = false;
        this.restartCount = botData.restartCount || 0;
        this.quarantinedAt = botData.quarantinedAt || null;
        this.isGettingChats = false;
        this.contactCache = new Map();
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
        this.heartbeatTasks = [];
    }

    init(): void {
        this.log("info", "Initializing...");
        if (this.quarantinedAt) {
            this.log("warn", `Bot was quarantined at ${this.quarantinedAt.toISOString()}; staying offline until reset.`);
            this.updateStatus("quarantined");
            return;
        }
        this.initializeClient();
    }

    async initializeClient(): Promise<void> {
        if (this.isRestarting) return;
        try {
            const authDir = this.getSessionDir();
            this.log("info", `Starting Baileys client (auth: ${authDir})...`);
            this.client = new WhatsAppClient({
                authDir,
                browserName: this.name || "WhatsApp Bot",
                sendMinIntervalMs: config.SEND_MIN_INTERVAL_MS,
            });
            setupEvents(this as any);
            await this.client.initialize();
        } catch (err) {
            this.log("error", "Setup Error: " + (err as Error).message);
            setTimeout(() => this.initializeClient(), 5000);
        }
    }

    async restartClient({ wipeAuth = false }: { wipeAuth?: boolean } = {}): Promise<void> {
        if (this.status === "quarantined") {
            this.log("warn", "Restart suppressed: bot is quarantined. Use unquarantine() to reset.");
            return;
        }
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.log("warn", `🔄 Restarting Client${wipeAuth ? " (wiping auth)" : ""}...`);
        this.updateStatus("restarting");

        try {
            if (this.client) {
                if (wipeAuth) await this.client.logout();
                else await this.client.destroy();
            }
        } catch (err) {
            this.log("error", "Destroy Error: " + (err as Error).message);
        }
        this.client = null;
        this.lastQrCode = null;

        this.restartCount = (this.restartCount || 0) + 1;
        Bot.updateOne({ platformId: this.id }, { restartCount: this.restartCount }).exec();
        if (this.restartCount > config.MAX_RESTART_ATTEMPTS) {
            this.log("error", `❌ Restart attempts exceeded ${config.MAX_RESTART_ATTEMPTS}. Quarantining bot.`);
            this.isRestarting = false;
            this.quarantinedAt = new Date();
            Bot.updateOne({ platformId: this.id }, { quarantinedAt: this.quarantinedAt }).exec();
            this.updateStatus("quarantined");
            notify("critical", `Bot quarantined: ${this.name}`, { botId: this.id, restartCount: this.restartCount });
            return;
        }
        const delay = Math.min(10000 * Math.pow(1.5, Math.max(0, this.restartCount - 1)), 120000);
        this.log("info", `Scheduling restart in ${delay}ms (attempt ${this.restartCount}/${config.MAX_RESTART_ATTEMPTS})`);
        setTimeout(() => {
            this.isRestarting = false;
            this.initializeClient();
        }, delay);
    }

    unquarantine(): boolean {
        if (this.status !== "quarantined") return false;
        this.log("info", "Un-quarantining and reinitializing...");
        this.restartCount = 0;
        this.quarantinedAt = null;
        this.isRestarting = false;
        Bot.updateOne({ platformId: this.id }, { restartCount: 0, quarantinedAt: null }).exec();
        this.updateStatus("disconnected");
        this.initializeClient();
        return true;
    }

    updateStatus(status: string, qr: string | null = null): void {
        const QUIET = new Set(["loading", "disconnected"]);
        if (this.status !== status && !(QUIET.has(this.status) && QUIET.has(status))) {
            this.log("info", `Status: ${status}${qr ? " (QR ready)" : ""}`);
        }
        this.status = status;
        this.lastQrCode = qr;
        Bot.updateOne({ platformId: this.id }, { status }).exec();
        if (this.io) this.io.to(`bot_${this.id}`).emit("status", { botId: this.id, status: this.status, qr: this.lastQrCode });
    }

    log(type: LogType, message: string): void {
        (logger as Record<LogType, (m: string) => void>)[type](`[${this.name}] ${message}`);
        if (this.io) this.io.to(`bot_${this.id}`).emit("log", { time: new Date().toLocaleTimeString(), type, message: `[${this.name}] ${message}` });
    }

    getSessionDir(): string {
        return path.join(process.cwd(), AUTH_ROOT, this.id);
    }

    stopTasks(): void {
        this.log("info", "Cleaning up all existing tasks...");
        for (const tasks of [this.broadcastTasks, this.migrationTasks, this.backupTasks, this.heartbeatTasks]) {
            if (tasks) tasks.forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
        }
        this.broadcastTasks = [];
        this.migrationTasks = [];
        this.backupTasks = [];
        this.heartbeatTasks = [];
    }

    async getSettings() { return helpers.getSettings(this as any); }
    async getReadingBotInstance() { return helpers.getReadingBotInstance(this as any); }
    async getAddingBotInstance() { return helpers.getAddingBotInstance(this as any); }
    async getChatsSafe() { return helpers.getChatsSafe(this as any); }
    async getContactSafe(id: string) { return helpers.getContactSafe(this as any, id); }
    async setupBroadcastCron() { return broadcast.setupBroadcastCron(this as any); }
    async broadcastToGroups(groupNames: string[], content: unknown) { return broadcast.broadcastToGroups(this as any, groupNames, content); }
    async setupMigrationCron() { return migration.setupMigrationCron(this as any); }
    async processDailyMigration() { return migration.processDailyMigration(this as any); }
    async refreshNumberWithService(phone: string, prefix: string) { return refresh.refreshNumberWithService(this as any, phone, prefix); }
    async initializeDefaultRefreshServices() { return refresh.initializeDefaultRefreshServices(this as any); }
    async performBackup() { return backup.performBackup(this as any); }
    async setupBackupCron() { return backup.setupBackupCron(this as any); }
    setupHeartbeatCron() { return setupHeartbeatCron(this as any); }
    async getGroups() { return members.getGroups(this as any); }
    async getMemberInfo(num: string) { return members.getMemberInfo(this as any, num); }
    async getAllGroupMembers() { return members.getAllGroupMembers(this as any); }
    async addExcludedMember(num: string, name?: string) { return exclusions.addExcludedMember(this as any, num, name); }
    async getExclusionKeywords() { return exclusions.getExclusionKeywords(this as any); }
    async addExclusionKeyword(keyword: string) { return exclusions.addExclusionKeyword(this as any, keyword); }
    async removeExclusionKeyword(keyword: string) { return exclusions.removeExclusionKeyword(this as any, keyword); }
    async getRefreshServices() { return refreshServices.getRefreshServices(this as any); }
    async addRefreshService(name: string, prefix: string, url: string, phoneField?: string, method?: string, successKeyword?: string, headers?: Record<string, string>, enabled?: boolean) {
        return refreshServices.addRefreshService(this as any, name, prefix, url, phoneField, method, successKeyword, headers, enabled);
    }
    async updateRefreshService(serviceId: string, updates: Record<string, unknown>) { return refreshServices.updateRefreshService(this as any, serviceId, updates); }
    async deleteRefreshService(serviceId: string) { return refreshServices.deleteRefreshService(this as any, serviceId); }
}

export default BotInstance;
module.exports = BotInstance;
module.exports.default = BotInstance;
