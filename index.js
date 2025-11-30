require("dotenv").config(); // Load environment variables
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const cron = require("node-cron");
const fs = require("fs");

// --- CONFIGURATION ---

// PROD: Run every hour from 8 AM to 11 PM (Skipping 12 AM - 7 AM)
//let CRON_SCHEDULE = "0 8-23 * * *";
let CRON_SCHEDULE = "0 7,12,17,20 * * *";

// Check DEBUG mode from .env file
const IS_DEBUG = process.env.DEBUG === "true";

if (IS_DEBUG) {
  console.log("--- DEBUG MODE ACTIVE: Running every 20 seconds ---");
  CRON_SCHEDULE = "*/20 * * * * *";
}

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    // args: ['--no-sandbox'], // Uncomment if you have issues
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
    setupCronJob();
  }, 5000);
});

// client.on("message_create", async (message) => {
//   console.log(`Message received: ${message.body} from ${message.from}`);
//   if (message.body === "!ping") {
//     await message.reply("pong");
//   }
// });

client.initialize().catch((err) => console.error("Init Error:", err));

// --- FUNCTIONS ---

function getGroupsFromFile() {
  try {
    const data = fs.readFileSync("groups.txt", "utf8");
    // Split by newline, remove whitespace, remove empty lines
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

async function sendStartupMessage() {
  console.log("Attempting to send startup notification...");
  const groups = getGroupsFromFile();
  if (groups.length > 0 && IS_DEBUG) {
    await broadcastToGroups(groups, "🤖 Bot is now Online and Ready!");
  }
}

function setupCronJob() {
  const groups = getGroupsFromFile();
  console.log(
    `Scheduling message to ${groups.length} groups (from groups.txt)...`
  );
  console.log(`Schedule: "${CRON_SCHEDULE}" (Timezone: Asia/Jerusalem)`);

  cron.schedule(
    CRON_SCHEDULE,
    async () => {
      console.log("Cron triggered. Reading files and starting broadcast...");

      // Read files FRESH every time the cron runs
      // This allows you to update the message/groups without restarting the bot
      const currentGroups = getGroupsFromFile();
      const currentMessage = getMessageFromFile();

      if (currentGroups.length > 0 && currentMessage) {
        await broadcastToGroups(currentGroups, currentMessage);
      } else {
        console.error("Skipping broadcast: Missing groups or message content.");
      }
    },
    {
      scheduled: true,
      timezone: "Asia/Jerusalem",
    }
  );
}

// Refactored to handle multiple groups efficiently
async function broadcastToGroups(groupNamesArray, content) {
  try {
    console.log("1. Fetching chats from WhatsApp...");
    const chats = await client.getChats();
    console.log(`2. Fetched ${chats.length} chats.`);

    // Filter for groups only to speed up search
    const allGroups = chats.filter((chat) => chat.isGroup);

    // Loop through the requested group names
    for (const targetName of groupNamesArray) {
      const targetGroup = allGroups.find((chat) => chat.name === targetName);

      if (targetGroup) {
        await targetGroup.sendMessage(content);
        console.log(`✅ Sent to: "${targetName}"`);
      } else {
        console.error(`❌ Failed to find group: "${targetName}"`);
      }
    }
    console.log("--- Broadcast Complete ---");
  } catch (error) {
    console.error("FATAL ERROR during broadcast:", error);
  }
}
