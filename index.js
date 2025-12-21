require("dotenv").config(); // Load environment variables
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const cron = require("node-cron");
const fs = require("fs");

// --- CONFIGURATION ---

// 1. BROADCAST CONFIG
// PROD: Run specific hours
let BROADCAST_SCHEDULE = "0 7,12,17,20 * * *";

// 2. MIGRATION CONFIG (Moving members)
// Run once every day at 10:00 AM
const MIGRATION_SCHEDULE = "0 10 * * *";
const SOURCE_GROUP_NAME = "Old Group Name"; // <--- CHANGE THIS
const TARGET_GROUP_NAME = "New Group Name"; // <--- CHANGE THIS
const MEMBERS_TO_ADD_DAILY = 100;
const MIGRATION_STATE_FILE = "migration_state.json";

// Check DEBUG mode from .env file
const IS_DEBUG = process.env.DEBUG === "true";

if (IS_DEBUG) {
  console.log("--- DEBUG MODE ACTIVE: Fast Schedules ---");
  BROADCAST_SCHEDULE = "*/30 * * * * *"; // Every 30 seconds
}

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-extensions"],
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

    // Setup the existing Broadcast Cron
    setupBroadcastCron();

    // Setup the new Member Migration Cron
    setupMigrationCron();

    // OPTIONAL: Run migration immediately on startup for testing (Uncomment to use)
    // processDailyMigration();
  }, 5000);
});

client.initialize().catch((err) => console.error("Init Error:", err));

// --- FUNCTIONS: FILE HANDLING ---

function getGroupsFromFile() {
  try {
    const data = fs.readFileSync("groups.txt", "utf8");
    return data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch (error) {
    console.error("Error reading groups.txt:", error.message);
    return [];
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
  const groups = getGroupsFromFile();
  if (groups.length > 0 && IS_DEBUG) {
    await broadcastToGroups(groups, "🤖 Bot is now Online and Ready!");
  }
}

function setupBroadcastCron() {
  const groups = getGroupsFromFile();
  console.log(`📅 Broadcast Schedule: "${BROADCAST_SCHEDULE}"`);

  cron.schedule(
    BROADCAST_SCHEDULE,
    async () => {
      console.log("📢 Broadcast Cron triggered...");
      const currentGroups = getGroupsFromFile();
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
    const chats = await client.getChats();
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

// --- FUNCTIONS: MIGRATION SYSTEM (NEW) ---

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
    // 1. Load State
    let state = getMigrationState();
    const today = new Date().toISOString().split("T")[0]; // "YYYY-MM-DD"

    // Optional: Prevent running twice in one day (Safety Check)
    // Comment out this if-block if you want to force run it for testing
    if (state.lastRun === today && !IS_DEBUG) {
      console.log("⚠️ Migration already ran today. Skipping.");
      return;
    }

    console.log(
      `🔍 Fetching groups: "${SOURCE_GROUP_NAME}" -> "${TARGET_GROUP_NAME}"`
    );
    const chats = await client.getChats();
    const sourceGroup = chats.find(
      (c) => c.isGroup && c.name === SOURCE_GROUP_NAME
    );
    const targetGroup = chats.find(
      (c) => c.isGroup && c.name === TARGET_GROUP_NAME
    );

    if (!sourceGroup || !targetGroup) {
      console.error("❌ Could not find Source or Target group. Check names.");
      return;
    }

    // 2. Identify Candidates
    // Get all participant IDs from source
    const allSourceMembers = sourceGroup.participants.map(
      (p) => p.id._serialized
    );

    // Filter out:
    // a) People we already processed (from state file)
    // b) People already in the target group (to avoid errors)
    const targetMemberIds = targetGroup.participants.map(
      (p) => p.id._serialized
    );

    const candidates = allSourceMembers.filter((id) => {
      const alreadyProcessed = state.processedIds.includes(id);
      const alreadyInTarget = targetMemberIds.includes(id);
      const isMe = id === client.info.wid._serialized; // Don't add yourself
      return !alreadyProcessed && !alreadyInTarget && !isMe;
    });

    console.log(`📊 Found ${candidates.length} potential members to move.`);

    if (candidates.length === 0) {
      console.log("✅ Migration complete! No new members to add.");
      return;
    }

    // 3. Slice the daily limit (e.g., 100)
    const batchToAdd = candidates.slice(0, MEMBERS_TO_ADD_DAILY);
    console.log(`🚀 Adding ${batchToAdd.length} members today...`);

    // 4. Add in small chunks (Safety: Batch of 10 with delays)
    const chunkSize = 10;
    for (let i = 0; i < batchToAdd.length; i += chunkSize) {
      const chunk = batchToAdd.slice(i, i + chunkSize);

      try {
        console.log(
          `   -> Adding batch ${i / chunkSize + 1} (${chunk.length} users)...`
        );
        await targetGroup.addParticipants(chunk);

        // Mark these as processed immediately so we don't retry if script crashes
        state.processedIds.push(...chunk);
        saveMigrationState(state);

        // Wait 10-20 seconds between chunks to avoid spam detection
        const waitTime = Math.floor(Math.random() * 10000) + 10000;
        console.log(`   ⏳ Waiting ${waitTime / 1000}s...`);
        await delay(waitTime);
      } catch (err) {
        console.error(`   ❌ Error adding batch:`, err.message);
        // Continue to next batch even if one fails
      }
    }

    // 5. Final Save
    state.lastRun = today;
    saveMigrationState(state);
    console.log("✅ Daily migration finished.");
  } catch (error) {
    console.error("FATAL ERROR in migration:", error);
  }
}
