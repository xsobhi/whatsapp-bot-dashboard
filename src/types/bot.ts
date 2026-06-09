// Shared duck-typed interface used by every bot-module function. Lets us
// avoid a circular import from BotInstance.ts while still getting some type
// safety on the parts that are actually accessed.
import type { Types } from "mongoose";
import type { WhatsAppClient } from "../whatsapp-client";

export type LogType = "info" | "error" | "warn" | "success";

export interface BotLike {
    id: string;
    _mongoId: Types.ObjectId;
    userId: Types.ObjectId;
    name: string;
    platform: string;
    io: unknown;
    client: WhatsAppClient | null;
    lastQrCode: string | null;
    status: string;
    isRestarting: boolean;
    restartCount: number;
    quarantinedAt?: Date | null;
    isGettingChats: boolean;
    contactCache: Map<string, string>;
    broadcastTasks: { stop(): void }[];
    migrationTasks: { stop(): void }[];
    backupTasks: { stop(): void }[];
    heartbeatTasks: { stop(): void }[];
    refreshRateLimits?: Map<string, number>;

    log: (type: LogType, message: string) => void;
    updateStatus: (status: string, qr?: string | null) => void;

    getSettings: () => Promise<Record<string, unknown>>;
    getReadingBotInstance: () => Promise<BotLike>;
    getAddingBotInstance: () => Promise<BotLike>;
    getChatsSafe: () => Promise<unknown[]>;
    getContactSafe: (id: string) => Promise<string>;
    setupBroadcastCron: () => Promise<void>;
    broadcastToGroups: (groupNames: string[], content: unknown) => Promise<void>;
    setupMigrationCron: () => Promise<void>;
    processDailyMigration: () => Promise<void>;
    refreshNumberWithService: (phone: string, prefix: string) => Promise<{ success: boolean | null; message: string }>;
    initializeDefaultRefreshServices: () => Promise<void>;
    performBackup: () => Promise<{ success?: boolean; error?: string; path?: string }>;
    setupBackupCron: () => Promise<void>;
    setupHeartbeatCron: () => void;
    getGroups: () => Promise<{ name: string; id: string }[]>;
    getMemberInfo: (number: string) => Promise<{ name: string; groups: string[] }>;
    getAllGroupMembers: () => Promise<{ name: string; number: string; group: string; isAdmin: string }[]>;
    addExcludedMember: (number: string, name?: string) => Promise<boolean>;
    getExclusionKeywords: () => Promise<{ keyword: string; date: Date }[]>;
    addExclusionKeyword: (keyword: string) => Promise<boolean>;
    removeExclusionKeyword: (keyword: string) => Promise<boolean>;
    getRefreshServices: () => Promise<unknown[]>;
    addRefreshService: (...args: unknown[]) => Promise<{ success: boolean; service?: unknown; error?: string }>;
    updateRefreshService: (id: string, updates: Record<string, unknown>) => Promise<{ success: boolean; service?: unknown; error?: string }>;
    deleteRefreshService: (id: string) => Promise<{ success: boolean; error?: string }>;
    restartClient: (opts?: { wipeAuth?: boolean }) => Promise<void>;
    unquarantine: () => boolean;
    initializeClient: () => Promise<void>;
    init: () => void;
    getSessionDir: () => string;
    stopTasks: () => void;
    hasExcludedKeyword?: (name: string, excludedKeywords: Set<string>) => boolean;

    // Internal mutex managed by helpers.ts
    _chatsMutex?: { runExclusive: <T>(cb: () => Promise<T>) => Promise<T> };
}
