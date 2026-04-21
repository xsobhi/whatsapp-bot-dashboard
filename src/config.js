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
  BROWSER_TYPE: settings.browser_type || "chromium", // "chromium" or "firefox"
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
