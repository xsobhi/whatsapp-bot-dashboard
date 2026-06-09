import fs from "fs";

require("dotenv").config();

type AnyRecord = Record<string, unknown>;

let settings: AnyRecord = {};
try {
    if (fs.existsSync("settings.json")) {
        settings = JSON.parse(fs.readFileSync("settings.json", "utf8"));
    }
} catch (e) {
    console.error("Failed to load settings.json", e);
}

const pick = <T>(key: string, fallback: T): T => (settings[key] as T | undefined) ?? fallback;

export interface AppConfig {
    ENABLE_MEMBER_MIGRATION: boolean;
    ENABLE_BROADCASTS: boolean;
    IS_DEBUG: boolean;
    DEBUG_MIGRATION: boolean;
    DEBUG_BROADCAST: boolean;
    PORT: number;
    IS_HEADLESS: boolean;
    BROWSER_TYPE: string;
    TIMEZONE: string;
    MIGRATION_SCHEDULE: string;
    MAX_DAILY_ADDITIONS: number;
    BATCH_MIN: number;
    BATCH_MAX: number;
    DELAY_MIN_MS: number;
    DELAY_MAX_MS: number;
    BACKUP_NUMBER: string;
    BACKUP_SCHEDULE: string;
    BACKUP_LOCAL_DIR: string;
    BACKUP_LOCAL_RETENTION: number;
    SMILESIM_BASE_URL: string;
    REFRESH_COOLDOWN_MS: number;
    MAX_RESTART_ATTEMPTS: number;
    HEARTBEAT_CRON: string;
    SEND_MIN_INTERVAL_MS: number;
    ALERT_WEBHOOK_URL: string;
    MONGO_URI?: string;
    FILES: Record<string, string>;
    EDITABLE_FILES: string[];
}

const config: AppConfig = {
    ENABLE_MEMBER_MIGRATION: pick<boolean>("enable_member_migration", false),
    ENABLE_BROADCASTS: pick<boolean>("enable_broadcasts", true),

    IS_DEBUG: process.env.DEBUG === "true",
    DEBUG_MIGRATION: false,
    DEBUG_BROADCAST: false,

    PORT: Number(process.env.PORT || 3021),
    IS_HEADLESS: pick<boolean>("is_headless", true),
    BROWSER_TYPE: pick<string>("browser_type", "chrome"),
    TIMEZONE: pick<string>("timezone", "Asia/Jerusalem"),

    MIGRATION_SCHEDULE: pick<string>("migration_schedule", "0 */6 * * *"),
    MAX_DAILY_ADDITIONS: pick<number>("max_daily_additions", 25),
    BATCH_MIN: 5,
    BATCH_MAX: 10,
    DELAY_MIN_MS: 60000,
    DELAY_MAX_MS: 120000,

    BACKUP_NUMBER: pick<string>("backup_number", ""),
    BACKUP_SCHEDULE: pick<string>("backup_schedule", "0 0 * * *"),
    BACKUP_LOCAL_DIR: pick<string>("backup_local_dir", "backups"),
    BACKUP_LOCAL_RETENTION: pick<number>("backup_local_retention", 10),

    SMILESIM_BASE_URL: process.env.SMILESIM_BASE_URL || pick<string>("smilesim_base_url", "https://rn.smilesim.net/"),
    REFRESH_COOLDOWN_MS: pick<number>("refresh_cooldown_ms", 30000),

    MAX_RESTART_ATTEMPTS: pick<number>("max_restart_attempts", 15),
    HEARTBEAT_CRON: pick<string>("heartbeat_cron", "*/5 * * * *"),
    SEND_MIN_INTERVAL_MS: pick<number>("send_min_interval_ms", 1500),

    ALERT_WEBHOOK_URL: process.env.ALERT_WEBHOOK_URL || pick<string>("alert_webhook_url", ""),

    MONGO_URI: process.env.MONGO_URI,

    FILES: {
        MESSAGE: "message.txt",
        SOURCE_GROUPS: "source_groups.txt",
        TARGET_GROUP: "target_group.txt",
        EXCLUDED_MEMBERS: "excluded_members.json",
        MIGRATION_STATE: "migration_state.json",
        SCHEDULES: "schedules.json",
        REFRESH_GROUPS: "refresh_groups.txt",
    },

    EDITABLE_FILES: [
        "source_groups.txt",
        "target_group.txt",
        "excluded_members.json",
        "exclusion_keywords.json",
        "schedules.json",
        "refresh_groups.txt",
    ],
};

export default config;
module.exports = config;
