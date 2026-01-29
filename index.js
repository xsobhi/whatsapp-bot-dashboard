require("dotenv").config();
const server = require("./src/server");

// Main Entry Point
// Launches the Web Server, which in turn launches the WhatsApp Bot.

console.log("--- STARTING WHATSAPP BOT SYSTEM ---");
server.start();
