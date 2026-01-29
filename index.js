require("dotenv").config(); // Load environment variables
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const cron = require("node-cron");
const fs = require("fs");

// --- CONFIGURATION ---
// Feature Flags
const ENABLE_MEMBER_MIGRATION = false; // "adding from groups to target groups"
// Debug Flags (User Request: "make a debug variables ... defaulted false")
const DEBUG_MIGRATION = false;
const DEBUG_BROADCAST = false;
const IS_HEADLESS = false; // Set to false to see Chrome window

// 1. BROADCAST CONFIG
const ENABLE_BROADCASTS = true;       // "sending in groups"

// 1. BROADCAST CONFIG
// PROD: Run specific hours
// 1. BROADCAST CONFIG
const SPECIAL_GROUP_NAME = "سوق خان يونس التجاري";

// Special Group: 9:30 AM, 5:30 PM
const SPECIAL_BROADCAST_TIMES = ["30 9 * * *", "30 17 * * *"];

// Other Groups: 7, 9:30, 12, 2:30, 5, 7:30
const GENERAL_BROADCAST_TIMES = [
  "0 7 * * *",
  "30 9 * * *",
  "0 12 * * *",
  "30 14 * * *",
  "0 17 * * *",
  "30 19 * * *"
];

// 2. MIGRATION CONFIG
// Run every 6 hours to check for slots
const MIGRATION_SCHEDULE = "0 */6 * * *"; 
const MIGRATION_STATE_FILE = "migration_state.json";

// Migration Limits
const MAX_DAILY_ADDITIONS = 25; // Max 20-25
const BATCH_MIN = 5;
const BATCH_MAX = 10;
const DELAY_MIN_MS = 60000; // 1 minute
const DELAY_MAX_MS = 120000; // 2 minutes

// Files for dynamic group names
const SOURCE_GROUPS_FILE = "source_groups.txt";
const TARGET_GROUP_FILE = "target_group.txt";

// Check DEBUG mode from .env file
const IS_DEBUG = process.env.DEBUG === "true";

if (IS_DEBUG) {
  console.log("--- DEBUG MODE ACTIVE ---");
  // In debug, you might want to override these, but for now we keep strict schedules
  // or you can add test schedules here.
}

const client = new Client({
  authStrategy: new LocalAuth({ clientId: "client-v2" }),
  // webVersionCache: {
  //   type: "remote",
  //   remotePath:
  //     "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2410.1.html",
  // },
  puppeteer: {
    headless: IS_HEADLESS, // Force headless mode
    // args: [
    //   "--no-sandbox",
    //   "--disable-setuid-sandbox",
    //   "--disable-extensions",
    //   "--disable-dev-shm-usage", // <--- ADD THIS LINE (Fixes the crash)
    //   "--disable-accelerated-2d-canvas",
    //   "--no-first-run",
    //   "--no-zygote",
    // ],
  },
});

client.on("qr", (qr) => {
  console.log("Scan this QR code with your WhatsApp app:");
  qrcode.generate(qr, { small: true });
});

client.on("loading_screen", (percent, message) => {
    console.log("LOADING SCREEN", percent, message);
});

client.on("authenticated", () => {
    console.log("AUTHENTICATED");
});

client.on("auth_failure", (msg) => {
    console.error("AUTHENTICATION FAILURE", msg);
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
  console.log("📅 Setting up Broadcast Schedules...");

  // Helper to split groups
  const getGroups = () => {
    const all = getListFromFile("groups.txt");
    const special = all.filter((g) => g === SPECIAL_GROUP_NAME);
    const others = all.filter((g) => g !== SPECIAL_GROUP_NAME);
    return { special, others };
  };

  // DEBUG OVERRIDE
  if (DEBUG_BROADCAST) {
    console.log("⚠️ DEBUG_BROADCAST ACTIVE: Sending every 3 seconds...");
    setInterval(async () => {
       const all = getListFromFile("groups.txt");
       const msg = getMessageFromFile();
       if (all.length > 0 && msg) {
         console.log("📢 Debug Broadcast Trigger...");
         await broadcastToGroups(all, msg);
       }
    }, 15000);
    return; // Skip standard schedules
  }

  // 1. Special Group Schedule

  // 1. Special Group Schedule
  SPECIAL_BROADCAST_TIMES.forEach((time) => {
    cron.schedule(
      time,
      async () => {
        console.log(`📢 Special Broadcast Trigger (${time})...`);
        
        if (!ENABLE_BROADCASTS) {
            console.log("🚫 Broadcasting is disabled via ENABLE_BROADCASTS.");
            return;
        }

        const { special } = getGroups();
        const msg = getMessageFromFile();
        if (special.length > 0 && msg) {
          await broadcastToGroups(special, msg);
        } else {
            console.log("Skipping special broadcast (no group or message).");
        }
      },
      { scheduled: true, timezone: "Asia/Jerusalem" }
    );
  });

  // 2. General Groups Schedule
  GENERAL_BROADCAST_TIMES.forEach((time) => {
    cron.schedule(
      time,
      async () => {
        console.log(`📢 General Broadcast Trigger (${time})...`);
        
        if (!ENABLE_BROADCASTS) {
            console.log("🚫 Broadcasting is disabled via ENABLE_BROADCASTS.");
            return;
        }

        const { others } = getGroups();
        const msg = getMessageFromFile();
        if (others.length > 0 && msg) {
          await broadcastToGroups(others, msg);
        } else {
            console.log("Skipping general broadcast (no groups or message).");
        }
      },
      { scheduled: true, timezone: "Asia/Jerusalem" }
    );
  });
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
  if (DEBUG_MIGRATION) {
      console.log("⚠️ DEBUG_MIGRATION ACTIVE: Running frequent checks...");
      // In debug, we trigger the check often. The logic inside handles the 3s delay between adds.
      // We'll trigger every 10 seconds to keep it moving faster than the batch duration if batch is small,
      // or essentially just keep it trying.
      setInterval(async () => {
          console.log("🚀 Debug Migration Trigger...");
          await processDailyMigration();
      }, 10000); // Check every 10s
      return; 
  }

  console.log(
    `📅 Migration Schedule: "${MIGRATION_SCHEDULE}" (Checking 4 times/day)`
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
      return { processedIds: [], lastRun: null, dailyCount: 0 };
    }
    const data = JSON.parse(fs.readFileSync(MIGRATION_STATE_FILE, "utf8"));
    if (!data.dailyCount) data.dailyCount = 0; // Backwards compatibility
    return data;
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
    if (!ENABLE_MEMBER_MIGRATION) {
        console.log("🚫 Member migration is disabled via ENABLE_MEMBER_MIGRATION.");
        return;
    }

    // 1. Load Files & State
    let state = getMigrationState();
    const today = new Date().toISOString().split("T")[0]; // "YYYY-MM-DD"

    // Reset daily count if it's a new day
    if (state.lastRun !== today) {
        state.dailyCount = 0;
        state.lastRun = today;
        saveMigrationState(state);
    }



    // DEBUG: Bypass limit
    if (!DEBUG_MIGRATION && state.dailyCount >= MAX_DAILY_ADDITIONS) {
        console.log(`⚠️ Daily limit reached (${state.dailyCount}/${MAX_DAILY_ADDITIONS}). Skipping.`);
        return;
    }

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

    // 2. Fetch WhatsApp Chats (SAFE MODE)
    // FIXED: Using getChatsSafe() instead of client.getChats()
    const chats = await getChatsSafe();
    
    // Find Target Group
    const allGroups = chats.filter((c) => c.isGroup);
    const targetGroup = allGroups.find((c) => c.name === targetGroupName);

    if (!targetGroup) {
      console.error(
        `❌ Could not find Target Group: "${targetGroupName}"`
      );
      return;
    }

    // 3. Harvest Members
    let aggregatedCandidates = new Set();
    for (const sourceName of sourceGroupNames) {
      const sourceGroup = allGroups.find((c) => c.name === sourceName);
      if (sourceGroup) {
        sourceGroup.participants.forEach((p) =>
          aggregatedCandidates.add(p.id._serialized)
        );
      }
    }

    // 4. Filter Candidates
    const targetMemberIds = targetGroup.participants.map((p) => p.id._serialized);
    const myId = client.info.wid._serialized;

    const finalCandidates = Array.from(aggregatedCandidates).filter((id) => {
      const alreadyProcessed = state.processedIds.includes(id);
      const alreadyInTarget = targetMemberIds.includes(id);
      const isMe = id === myId;
      return !alreadyProcessed && !alreadyInTarget && !isMe;
    });

    console.log(`📊 Total candidates available: ${finalCandidates.length}`);

    if (finalCandidates.length === 0) {
      console.log("✅ No new members to add.");
      return;
    }

    // 5. Determine Batch Size
    // Aim for 5-10, but don't exceed daily limit
    const remainingSlots = MAX_DAILY_ADDITIONS - state.dailyCount;
    // Calculate random batch size between BATCH_MIN (5) and BATCH_MAX (10)
    let batchSize = Math.floor(Math.random() * (BATCH_MAX - BATCH_MIN + 1)) + BATCH_MIN;
    
    // Cap batch size by remaining slots
    if (batchSize > remainingSlots) {
        batchSize = remainingSlots;
    }

    if (batchSize <= 0) {
        console.log("⚠️ No daily quota left (checked late).");
        return;
    }

    const batchToAdd = finalCandidates.slice(0, batchSize);
    console.log(`🚀 Starting batch add of ${batchToAdd.length} members (Daily count: ${state.dailyCount}/${MAX_DAILY_ADDITIONS})...`);

    // 6. Add Members individually with delays
    for (const participantId of batchToAdd) {
        try {
            console.log(`   -> Adding member: ${participantId}`);
            
            // Add single participant
            await targetGroup.addParticipants([participantId]);
            
            // Update state
            state.processedIds.push(participantId);
            state.dailyCount = (state.dailyCount || 0) + 1;
            saveMigrationState(state);



            // Wait 1-2 minutes (OR 3s if DEBUG)
            let waitTime;
            if (DEBUG_MIGRATION) {
                waitTime = 3000;
            } else {
                waitTime = Math.floor(Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS + 1)) + DELAY_MIN_MS;
            }
            
            console.log(`   ⏳ Waiting ${Math.round(waitTime / 1000)} seconds...`);
            await delay(waitTime);

        } catch (err) {
            console.error(`   ❌ Error adding ${participantId}:`, err.message);
            // Optionally wait a bit on error too to be safe
            await delay(10000); 
        }
    }

    console.log("✅ Batch completed.");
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
