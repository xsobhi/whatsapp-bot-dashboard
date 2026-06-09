const fs = require('fs');
const path = require('path');
const BotInstance = require('./BotInstance');
const logger = require('./logger');
const Bot = require('./models/Bot');
const User = require('./models/User'); // Need User model for default admin check
const Schedule = require('./models/Schedule');
const ExcludedMember = require('./models/ExcludedMember');
const MigrationState = require('./models/MigrationState');
const bcrypt = require('bcrypt');

class BotManager {
    constructor(io) {
        this.io = io;
        this.bots = new Map(); // platformId -> BotInstance
    }

    async init() {
        try {
            // Check for Default Admin User
            let admin = await User.findOne({ username: 'admin' });
            if (!admin) {
                const crypto = require('crypto');
                const fs = require('fs');
                const path = require('path');
                const envPassword = process.env.ADMIN_PASSWORD;
                const plain = envPassword || crypto.randomBytes(12).toString('base64url');
                const hashedPassword = await bcrypt.hash(plain, 10);
                admin = await User.create({ username: 'admin', password: hashedPassword, role: 'SUPER_ADMIN' });
                if (envPassword) {
                    logger.info("Manager", "Created admin user (password from ADMIN_PASSWORD env).");
                } else {
                    const credFile = path.join(process.cwd(), 'admin_password.txt');
                    try { fs.writeFileSync(credFile, plain + '\n', { mode: 0o600 }); } catch (e) {}
                    logger.warn("Manager", `Created admin user. Initial password: ${plain} (also saved to ${credFile}). Change it after first login.`);
                }
            }

            const bots = await Bot.find({});
            if (bots.length === 0) {
                // Check if file based migration is needed or first run
                 const botsDir = path.join(process.cwd(), 'bots');
                 if (fs.existsSync(botsDir)) {
                     // Determine owner? Default to admin.
                     logger.info("Manager", "No bots in DB. Creating Default Bot for admin...");
                     await this.createBot("Default Bot", "whatsapp", "default_bot", admin._id);
                }
            } else {
                for (const botData of bots) {
                    // Assign orphan bots to admin if no user
                    if (!botData.userId) {
                        botData.userId = admin._id;
                        await botData.save();
                    }
                    this.loadBot(botData);
                    // Light stagger to avoid simultaneous WhatsApp WS handshakes.
                    await new Promise(r => setTimeout(r, 3000));
                }
            }
        } catch (e) {
            logger.error("Manager", "Failed to init manager: " + e.message);
        }
    }

    getInstanceClass(platform = 'whatsapp') {
        if (platform === 'telegram') return null;
        return BotInstance;
    }

    loadBot(botData) {
        const platform = botData.platform || 'whatsapp';
        const InstanceClass = this.getInstanceClass(platform);
        if (!InstanceClass) {
            logger.warn("Manager", `Skipping ${platform} bot ${botData.name} (${botData.platformId}): platform disabled`);
            return;
        }
        logger.info("Manager", `Loading ${platform} bot: ${botData.name} (${botData.platformId})`);
        const bot = new InstanceClass(botData, this.io);
        bot.userId = botData.userId;
        this.bots.set(botData.platformId, bot);
        bot.init();
    }

    async createBot(name, platform = 'whatsapp', platformId = null, userId) {
        if (!platformId) {
            platformId = `${platform}_bot_${Date.now()}`;
        }
        
        if (this.bots.has(platformId)) throw new Error("Bot ID already exists");
        if (!userId) throw new Error("User ID required to create bot");

        // Create in DB
        const newBot = new Bot({
            name,
            platform,
            platformId,
            userId,
            status: 'disconnected'
        });
        await newBot.save();

        this.loadBot(newBot);
        return this.bots.get(platformId);
    }

    getBot(id) {
        return this.bots.get(id);
    }

    getBotByName(name) {
        return Array.from(this.bots.values()).find(b => b.name === name);
    }

    // Filter bots by User
    getUserBots(userId) {
        return Array.from(this.bots.values())
            .filter(b => b.userId && b.userId.toString() === userId.toString())
            .map(b => ({
                id: b.id,
                name: b.name,
                status: b.status,
                platform: b.platform || 'whatsapp'
            }));
    }

    getAllBots() {
        return Array.from(this.bots.values()).map(b => ({
            id: b.id,
            name: b.name,
            status: b.status,
            platform: b.platform || 'whatsapp',
            userId: b.userId
        }));
    }

    // Helper to get first bot for a user
    getUserDefaultBot(userId) {
        const userBots = this.getUserBots(userId);
        return userBots.length > 0 ? this.getBot(userBots[0].id) : null;
    }

    async deleteBot(botId) {
        const bot = this.bots.get(botId);
        if (bot) {
            // Stop Client
            logger.info("Manager", `Stopping bot ${bot.name} for deletion...`);
            try {
                if (bot.client) await bot.client.destroy();
            } catch (e) {
                logger.error("Manager", `Error stopping client: ${e.message}`);
            }
            this.bots.delete(botId);
        }

        // Delete from DB
        const botDoc = await Bot.findOne({ platformId: botId });
        if (botDoc) {
            await Schedule.deleteMany({ botId: botDoc._id });
            await ExcludedMember.deleteMany({ botId: botDoc._id });
            // Add MigrationState deletion if exists
            await MigrationState.deleteMany({ botId: botDoc._id });
            
            await Bot.deleteOne({ _id: botDoc._id });
            logger.info("Manager", `Bot ${botId} deleted from DB.`);
            
            if ((botDoc.platform || 'whatsapp') === 'whatsapp') {
                // Baileys auth dir
                const authPath = path.join(process.cwd(), 'bots_auth_baileys', botId);
                if (fs.existsSync(authPath)) {
                    try {
                        fs.rmSync(authPath, { recursive: true, force: true });
                        logger.info("Manager", `Removed auth folder: ${authPath}`);
                    } catch (e) {
                        logger.error("Manager", `Failed to remove auth folder: ${e.message}`);
                    }
                }
            }
        }
        return true;
    }
}

module.exports = BotManager;
