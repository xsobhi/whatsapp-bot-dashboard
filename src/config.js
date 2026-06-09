require("dotenv").config();
const path = require("path");
const fs = require("fs");

// Load Mutable Settings
let settings = {};
try {
  if (fs.existsSync("settings.json")) {
    settings = JSON.parse(fs.readFileSync("settings.json", "utf8"));
  }
} catch (e) {
  console.error("Failed to load settings.json", e);
}

module.exports = {
  // Feature Flags (Mutable)
  ENABLE_MEMBER_MIGRATION: settings.enable_member_migration ?? false,
  ENABLE_BROADCASTS: settings.enable_broadcasts ?? true,
  
  // Debug Flags
  IS_DEBUG: process.env.DEBUG === "true",
  DEBUG_MIGRATION: false,
  DEBUG_BROADCAST: false,
  
  // App Config
  PORT: Number(process.env.PORT || 3021),
  IS_HEADLESS: settings.is_headless ?? true,
  BROWSER_TYPE: settings.browser_type || "chrome", 
  TIMEZONE: settings.timezone || "Asia/Jerusalem",
  
  // Migration Config (Mutable)
  MIGRATION_SCHEDULE: settings.migration_schedule || "0 */6 * * *",
  MAX_DAILY_ADDITIONS: settings.max_daily_additions || 25,
  BATCH_MIN: 5,
  BATCH_MAX: 10,
  DELAY_MIN_MS: 60000,
  DELAY_MAX_MS: 120000,

  // Backup Config
  BACKUP_NUMBER: settings.backup_number || "",
  BACKUP_SCHEDULE: settings.backup_schedule || "0 0 * * *",
  BACKUP_LOCAL_DIR: settings.backup_local_dir || "backups",
  BACKUP_LOCAL_RETENTION: settings.backup_local_retention ?? 10,

  // Refresh service defaults
  SMILESIM_BASE_URL: process.env.SMILESIM_BASE_URL || settings.smilesim_base_url || "https://rn.smilesim.net/",
  REFRESH_COOLDOWN_MS: settings.refresh_cooldown_ms ?? 30000,

  // Stability / health
  MAX_RESTART_ATTEMPTS: settings.max_restart_attempts ?? 15,
  HEARTBEAT_CRON: settings.heartbeat_cron || "*/5 * * * *",
  SEND_MIN_INTERVAL_MS: settings.send_min_interval_ms ?? 1500,

  // Alerting webhook (Slack/Discord/generic — generic JSON body sent).
  ALERT_WEBHOOK_URL: process.env.ALERT_WEBHOOK_URL || settings.alert_webhook_url || "",
  
  // File Paths
  FILES: {
    MESSAGE: "message.txt",
    SOURCE_GROUPS: "source_groups.txt",
    TARGET_GROUP: "target_group.txt",
    EXCLUDED_MEMBERS: "excluded_members.json",
    MIGRATION_STATE: "migration_state.json",
    SCHEDULES: "schedules.json",
    REFRESH_GROUPS: "refresh_groups.txt"
  },

  // Editables List (for UI)
  EDITABLE_FILES: [
    "source_groups.txt",
    "target_group.txt",
    "excluded_members.json",
    "exclusion_keywords.json",
    "schedules.json",
    "refresh_groups.txt"
  ]
};
