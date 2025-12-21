require("dotenv").config(); // Load environment variables
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const cron = require("node-cron");
const fs = require("fs");

// --- CONFIGURATION ---

// 1. BROADCAST CONFIG
// PROD: Run specific hours
let BROADCAST_SCHEDULE = "0 7,17 * * *";

// 2. MIGRATION CONFIG (Moving members)
// Run once every day at 10:00 AM
const MIGRATION_SCHEDULE = "0 03 * * *";
const MEMBERS_TO_ADD_DAILY = 100;
const MIGRATION_STATE_FILE = "migration_state.json";

// Files for dynamic group names
const SOURCE_GROUPS_FILE = "source_groups.txt";
const TARGET_GROUP_FILE = "target_group.txt";

// Check DEBUG mode from .env file
const IS_DEBUG = process.env.DEBUG === "true";

if (IS_DEBUG) {
  console.log("--- DEBUG MODE ACTIVE: Fast Schedules ---");
  BROADCAST_SCHEDULE = "*/30 * * * * *"; // Every 30 seconds
}

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true, // Force headless mode
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-extensions",
      "--disable-dev-shm-usage", // <--- ADD THIS LINE (Fixes the crash)
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
    ],
  },
});

client.on("qr", (qr) => {
  console.log("Scan this QR code with your WhatsApp app:");
  qrcode.generate(qr, { small: true });
});

client.on("ready", () => {
  console.log("Client is ready!");

  // Wait 5 seconds before trying to fetch chats to let WhatsApp sync
  setTimeout(() => {
    if (IS_DEBUG) {
      sendStartupMessage();
    }

    // processDailyMigration(); // Setup the existing Broadcast Cron
    setupBroadcastCron();

    // Setup the new Member Migration Cron
    setupMigrationCron();

    // OPTIONAL: Run migration immediately on startup for testing (Uncomment to use)
    // processDailyMigration();
  }, 5000);
});

client.initialize().catch((err) => console.error("Init Error:", err));

// --- FUNCTIONS: FILE HANDLING ---

// Helper to read a list of lines (for broadcast groups & source migration groups)
function getListFromFile(filename) {
  try {
    if (!fs.existsSync(filename)) return [];
    const data = fs.readFileSync(filename, "utf8");
    return data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch (error) {
    console.error(`Error reading ${filename}:`, error.message);
    return [];
  }
}

// Helper to read a single line (for target migration group)
function getSingleLineFromFile(filename) {
  try {
    if (!fs.existsSync(filename)) return null;
    const data = fs.readFileSync(filename, "utf8");
    const lines = data
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    return lines.length > 0 ? lines[0] : null;
  } catch (error) {
    console.error(`Error reading ${filename}:`, error.message);
    return null;
  }
}

function getMessageFromFile() {
  try {
    return fs.readFileSync("message.txt", "utf8");
  } catch (error) {
    console.error("Error reading message.txt:", error.message);
    return null;
  }
}

// --- FUNCTIONS: BROADCAST SYSTEM ---

async function sendStartupMessage() {
  console.log("Attempting to send startup notification...");
  const groups = getListFromFile("groups.txt");
  if (groups.length > 0 && IS_DEBUG) {
    await broadcastToGroups(groups, "🤖 Bot is now Online and Ready!");
  }
}

function setupBroadcastCron() {
  console.log(`📅 Broadcast Schedule: "${BROADCAST_SCHEDULE}"`);

  cron.schedule(
    BROADCAST_SCHEDULE,
    async () => {
      console.log("📢 Broadcast Cron triggered...");
      const currentGroups = getListFromFile("groups.txt");
      const currentMessage = getMessageFromFile();

      if (currentGroups.length > 0 && currentMessage) {
        await broadcastToGroups(currentGroups, currentMessage);
      } else {
        console.error("Skipping broadcast: Missing groups or message content.");
      }
    },
    { scheduled: true, timezone: "Asia/Jerusalem" }
  );
}

async function broadcastToGroups(groupNamesArray, content) {
  try {
    const chats = await getChatsSafe();
    const allGroups = chats.filter((chat) => chat.isGroup);

    for (const targetName of groupNamesArray) {
      const targetGroup = allGroups.find((chat) => chat.name === targetName);
      if (targetGroup) {
        await targetGroup.sendMessage(content);
        console.log(`✅ Message sent to: "${targetName}"`);
      } else {
        console.error(`❌ Failed to find group: "${targetName}"`);
      }
    }
  } catch (error) {
    console.error("FATAL ERROR during broadcast:", error);
  }
}

// --- FUNCTIONS: MIGRATION SYSTEM (UPDATED) ---
function setupMigrationCron() {
  console.log(
    `📅 Migration Schedule: "${MIGRATION_SCHEDULE}" (Target: ${MEMBERS_TO_ADD_DAILY} members/day)`
  );

  cron.schedule(
    MIGRATION_SCHEDULE,
    async () => {
      console.log("🚀 Starting Daily Member Migration...");
      await processDailyMigration();
    },
    { scheduled: true, timezone: "Asia/Jerusalem" }
  );
}

// Helper: Load/Save Migration State
function getMigrationState() {
  try {
    if (!fs.existsSync(MIGRATION_STATE_FILE)) {
      return { processedIds: [], lastRun: null };
    }
    return JSON.parse(fs.readFileSync(MIGRATION_STATE_FILE, "utf8"));
  } catch (err) {
    console.error("Error reading migration state:", err);
    return { processedIds: [], lastRun: null };
  }
}

function saveMigrationState(state) {
  fs.writeFileSync(MIGRATION_STATE_FILE, JSON.stringify(state, null, 2));
}

// Helper: Delay function for safety
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function processDailyMigration() {
  try {
    // 1. Load Files & State
    let state = getMigrationState();
    const today = new Date().toISOString().split("T")[0]; // "YYYY-MM-DD"

    const sourceGroupNames = getListFromFile(SOURCE_GROUPS_FILE);
    const targetGroupName = getSingleLineFromFile(TARGET_GROUP_FILE);

    if (sourceGroupNames.length === 0) {
      console.error(`❌ No source groups found in ${SOURCE_GROUPS_FILE}`);
      return;
    }
    if (!targetGroupName) {
      console.error(`❌ No target group found in ${TARGET_GROUP_FILE}`);
      return;
    }

    // Check if already ran today
    if (state.lastRun === today && !IS_DEBUG) {
      console.log("⚠️ Migration already ran today. Skipping.");
      return;
    }

    console.log(`🔍 Target Group: "${targetGroupName}"`);
    console.log(`🔍 Source Groups: ${JSON.stringify(sourceGroupNames)}`);

    // 2. Fetch WhatsApp Chats (SAFE MODE)
    console.log("⏳ Fetching chats from WhatsApp...");
    // FIXED: Using getChatsSafe() instead of client.getChats()
    const chats = await getChatsSafe();
    console.log(`✅ Fetched ${chats.length} chats.`);

    const allGroups = chats.filter((c) => c.isGroup);
    const targetGroup = allGroups.find((c) => c.name === targetGroupName);

    if (!targetGroup) {
      console.error(
        `❌ Could not find Target Group in WhatsApp: "${targetGroupName}"`
      );
      return;
    }

    // 3. Harvest Members
    let aggregatedCandidates = new Set();

    for (const sourceName of sourceGroupNames) {
      const sourceGroup = allGroups.find((c) => c.name === sourceName);
      if (sourceGroup) {
        console.log(`   -> Harvesting members from "${sourceName}"...`);
        sourceGroup.participants.forEach((p) =>
          aggregatedCandidates.add(p.id._serialized)
        );
      } else {
        console.warn(`   ⚠️ Warning: Source group "${sourceName}" not found.`);
      }
    }

    // 4. Filter Candidates
    const targetMemberIds = targetGroup.participants.map(
      (p) => p.id._serialized
    );
    const myId = client.info.wid._serialized;

    const finalCandidates = Array.from(aggregatedCandidates).filter((id) => {
      const alreadyProcessed = state.processedIds.includes(id);
      const alreadyInTarget = targetMemberIds.includes(id);
      const isMe = id === myId;
      return !alreadyProcessed && !alreadyInTarget && !isMe;
    });

    console.log(`📊 Total unique candidates to add: ${finalCandidates.length}`);

    if (finalCandidates.length === 0) {
      console.log("✅ Migration complete! No new members to add.");
      // Update lastRun so we don't keep checking today
      state.lastRun = today;
      saveMigrationState(state);
      return;
    }

    // 5. Slice the daily limit
    const batchToAdd = finalCandidates.slice(0, MEMBERS_TO_ADD_DAILY);
    console.log(`🚀 Adding ${batchToAdd.length} members today...`);

    // 6. Add in small chunks
    const chunkSize = 2;
    for (let i = 0; i < batchToAdd.length; i += chunkSize) {
      const chunk = batchToAdd.slice(i, i + chunkSize);

      try {
        console.log(
          `   -> Adding batch ${i / chunkSize + 1} (${chunk.length} users)...`
        );
        await targetGroup.addParticipants(chunk);

        state.processedIds.push(...chunk);
        saveMigrationState(state);

        const waitTime = Math.floor(Math.random() * 10000) + 30000;
        console.log(`   ⏳ Waiting ${waitTime / 1000}s...`);
        await delay(waitTime);
      } catch (err) {
        console.error(`   ❌ Error adding batch:`, err.message);
      }
    }

    // 7. Final Save
    state.lastRun = today;
    saveMigrationState(state);
    console.log("✅ Daily migration finished.");
  } catch (error) {
    console.error("FATAL ERROR in migration:", error);
  }
}
// Helper: Safe wrapper for getting chats with retries
async function getChatsSafe() {
  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (!client.pupPage) {
        throw new Error("Puppeteer page is not initialized yet.");
      }
      return await client.getChats();
    } catch (err) {
      console.warn(`⚠️ getChats attempt ${attempt} failed: ${err.message}`);
      if (attempt === maxRetries) throw err;
      // Wait 2 seconds before retrying
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
