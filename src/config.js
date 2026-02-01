require("dotenv").config();
const path = require("path");

module.exports = {
  // Feature Flags
  ENABLE_MEMBER_MIGRATION: false,
  ENABLE_BROADCASTS: true,
  
  // Debug Flags
  IS_DEBUG: process.env.DEBUG === "true",
  DEBUG_MIGRATION: false,
  DEBUG_BROADCAST: false,
  
  // App Config
  PORT: 3021,
  IS_HEADLESS: true, // Set to false to see Chrome window
  
  // Broadcast Schedule: Configured in schedules.json
  
  // Migration Config
  MIGRATION_SCHEDULE: "0 */6 * * *",
  MAX_DAILY_ADDITIONS: 25,
  BATCH_MIN: 5,
  BATCH_MAX: 10,
  DELAY_MIN_MS: 60000,
  DELAY_MAX_MS: 120000,
  
  // File Paths
  FILES: {
    GROUPS: "groups.txt",
    MESSAGE: "message.txt",
    SOURCE_GROUPS: "source_groups.txt",
    TARGET_GROUP: "target_group.txt",
    EXCLUDED_MEMBERS: "excluded_members.json",
    MIGRATION_STATE: "migration_state.json",
    SCHEDULES: "schedules.json"
  },

  // Editables List (for UI)
  EDITABLE_FILES: [
    "groups.txt",
    "message.txt",
    "source_groups.txt",
    "target_group.txt",
    "excluded_members.json",
    "schedules.json"
  ]
};
