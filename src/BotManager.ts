import fs from "fs";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcrypt";
import type { Server as SocketServer } from "socket.io";
import type { Types } from "mongoose";

import BotInstance from "./BotInstance";
import logger from "./logger";
import Bot from "./models/Bot";
import User from "./models/User";
import Schedule from "./models/Schedule";
import ExcludedMember from "./models/ExcludedMember";
import MigrationState from "./models/MigrationState";

interface BotSummary {
    id: string;
    name: string;
    status: string;
    platform: string;
    userId?: Types.ObjectId;
}

export class BotManager {
    io: SocketServer | null;
    bots: Map<string, BotInstance>;

    constructor(io: SocketServer | null) {
        this.io = io;
        this.bots = new Map();
    }

    async init(): Promise<void> {
        try {
            let admin = await User.findOne({ username: "admin" });
            if (!admin) {
                const envPassword = process.env.ADMIN_PASSWORD;
                const plain = envPassword || crypto.randomBytes(12).toString("base64url");
                const hashedPassword = await bcrypt.hash(plain, 10);
                admin = await User.create({ username: "admin", password: hashedPassword, role: "SUPER_ADMIN" });
                if (envPassword) {
                    logger.info("Manager", "Created admin user (password from ADMIN_PASSWORD env).");
                } else {
                    const credFile = path.join(process.cwd(), "admin_password.txt");
                    try { fs.writeFileSync(credFile, plain + "\n", { mode: 0o600 }); } catch { /* ignore */ }
                    logger.warn("Manager", `Created admin user. Initial password: ${plain} (also saved to ${credFile}). Change it after first login.`);
                }
            }

            const bots = await Bot.find({});
            if (bots.length === 0) {
                const botsDir = path.join(process.cwd(), "bots");
                if (fs.existsSync(botsDir)) {
                    logger.info("Manager", "No bots in DB. Creating Default Bot for admin...");
                    await this.createBot("Default Bot", "whatsapp", "default_bot", admin._id);
                }
            } else {
                for (const botData of bots) {
                    if (!botData.userId) {
                        botData.userId = admin._id;
                        await botData.save();
                    }
                    this.loadBot(botData);
                    await new Promise<void>((r) => setTimeout(r, 3000));
                }
            }
        } catch (e) {
            logger.error("Manager", "Failed to init manager: " + (e as Error).message);
        }
    }

    getInstanceClass(platform = "whatsapp"): typeof BotInstance | null {
        if (platform === "telegram") return null;
        return BotInstance;
    }

    loadBot(botData: any): void {
        const platform = botData.platform || "whatsapp";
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

    async createBot(name: string, platform = "whatsapp", platformId: string | null = null, userId: Types.ObjectId): Promise<BotInstance | undefined> {
        if (!platformId) platformId = `${platform}_bot_${Date.now()}`;
        if (this.bots.has(platformId)) throw new Error("Bot ID already exists");
        if (!userId) throw new Error("User ID required to create bot");

        const newBot = new Bot({
            name,
            platform,
            platformId,
            userId,
            status: "disconnected",
        });
        await newBot.save();

        this.loadBot(newBot);
        return this.bots.get(platformId);
    }

    getBot(id: string): BotInstance | undefined {
        return this.bots.get(id);
    }

    getBotByName(name: string): BotInstance | undefined {
        return Array.from(this.bots.values()).find((b) => b.name === name);
    }

    getUserBots(userId: string | Types.ObjectId): BotSummary[] {
        const uid = userId.toString();
        return Array.from(this.bots.values())
            .filter((b) => b.userId && b.userId.toString() === uid)
            .map((b) => ({
                id: b.id,
                name: b.name,
                status: b.status,
                platform: b.platform || "whatsapp",
            }));
    }

    getAllBots(): BotSummary[] {
        return Array.from(this.bots.values()).map((b) => ({
            id: b.id,
            name: b.name,
            status: b.status,
            platform: b.platform || "whatsapp",
            userId: b.userId,
        }));
    }

    getUserDefaultBot(userId: string | Types.ObjectId): BotInstance | null {
        const userBots = this.getUserBots(userId);
        return userBots.length > 0 ? (this.getBot(userBots[0].id) || null) : null;
    }

    async deleteBot(botId: string): Promise<boolean> {
        const bot = this.bots.get(botId);
        if (bot) {
            logger.info("Manager", `Stopping bot ${bot.name} for deletion...`);
            try {
                if (bot.client) await bot.client.destroy();
            } catch (e) {
                logger.error("Manager", `Error stopping client: ${(e as Error).message}`);
            }
            this.bots.delete(botId);
        }

        const botDoc = await Bot.findOne({ platformId: botId });
        if (botDoc) {
            await Schedule.deleteMany({ botId: botDoc._id });
            await ExcludedMember.deleteMany({ botId: botDoc._id });
            await MigrationState.deleteMany({ botId: botDoc._id });

            await Bot.deleteOne({ _id: botDoc._id });
            logger.info("Manager", `Bot ${botId} deleted from DB.`);

            if ((botDoc.platform || "whatsapp") === "whatsapp") {
                const authPath = path.join(process.cwd(), "bots_auth_baileys", botId);
                if (fs.existsSync(authPath)) {
                    try {
                        fs.rmSync(authPath, { recursive: true, force: true });
                        logger.info("Manager", `Removed auth folder: ${authPath}`);
                    } catch (e) {
                        logger.error("Manager", `Failed to remove auth folder: ${(e as Error).message}`);
                    }
                }
            }
        }
        return true;
    }
}

export default BotManager;
module.exports = BotManager;
module.exports.default = BotManager;
