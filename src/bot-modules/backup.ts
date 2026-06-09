import fs from "fs";
import path from "path";
// Archiver's types don't expose a default callable export under
// strict mode, but the runtime exports the function directly.
import archiverDefault = require("archiver");
const archiver = archiverDefault as unknown as (format: string, options?: object) => archiverDefault.Archiver;
import cron from "node-cron";

import Bot from "../models/Bot";
import Schedule from "../models/Schedule";
import ExcludedMember from "../models/ExcludedMember";
import MigrationState from "../models/MigrationState";
import config from "../config";
import type { BotLike } from "../types/bot";

async function loadAllForBot(bot: BotLike) {
    return Promise.all([
        Bot.findOne({ platformId: bot.id }),
        Schedule.find({ botId: bot._mongoId }),
        ExcludedMember.find({ botId: bot._mongoId }),
        MigrationState.findOne({ botId: bot._mongoId }),
    ]);
}

function ensureBackupDir(bot: BotLike): string {
    const dir = path.join(process.cwd(), config.BACKUP_LOCAL_DIR, bot.id);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
}

function pruneOldBackups(dir: string, keep: number): void {
    if (!keep || keep <= 0) return;
    try {
        const files = fs.readdirSync(dir)
            .filter((f) => f.endsWith(".zip"))
            .map((f) => ({ f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
            .sort((a, b) => b.mtime - a.mtime);
        for (const { f } of files.slice(keep)) {
            try { fs.unlinkSync(path.join(dir, f)); } catch { /* ignore */ }
        }
    } catch { /* ignore */ }
}

async function writeArchive(backupPath: string, parts: unknown[]): Promise<void> {
    const [botDoc, schedules, excluded, state, settings] = parts;
    const output = fs.createWriteStream(backupPath);
    const archive = archiver("zip", { zlib: { level: 9 } });
    const done = new Promise<void>((resolve, reject) => {
        output.on("close", () => resolve());
        archive.on("error", reject);
    });
    archive.pipe(output);
    archive.append(JSON.stringify(botDoc, null, 2), { name: "bot_info.json" });
    archive.append(JSON.stringify(schedules, null, 2), { name: "schedules.json" });
    archive.append(JSON.stringify(excluded, null, 2), { name: "excluded_members.json" });
    archive.append(JSON.stringify(state, null, 2), { name: "migration_state.json" });
    archive.append(JSON.stringify(settings, null, 2), { name: "user_settings.json" });
    await archive.finalize();
    await done;
}

function verifyZip(filePath: string): void {
    const stat = fs.statSync(filePath);
    if (stat.size < 64) throw new Error(`Backup zip too small (${stat.size} bytes)`);
    const fd = fs.openSync(filePath, "r");
    try {
        const buf = Buffer.alloc(4);
        fs.readSync(fd, buf, 0, 4, 0);
        if (buf[0] !== 0x50 || buf[1] !== 0x4B || buf[2] !== 0x03 || buf[3] !== 0x04) {
            throw new Error("Backup zip magic bytes invalid");
        }
    } finally {
        fs.closeSync(fd);
    }
}

export async function performBackup(bot: BotLike): Promise<{ success?: boolean; error?: string; path?: string }> {
    if (bot.status !== "ready") return { error: "Bot not ready" };
    try {
        const settings = await bot.getSettings();
        bot.log("info", "📦 Generating backup...");

        const dir = ensureBackupDir(bot);
        const filename = `backup_${bot.id}_${new Date().toISOString().replace(/[:.]/g, "-")}.zip`;
        const backupPath = path.join(dir, filename);

        const parts = await loadAllForBot(bot);
        await writeArchive(backupPath, [...parts, settings]);
        verifyZip(backupPath);
        bot.log("success", `✅ Backup written + verified: ${backupPath}`);
        pruneOldBackups(dir, config.BACKUP_LOCAL_RETENTION);

        const backupNumber = (settings.backup_number as string) || config.BACKUP_NUMBER;
        if (backupNumber) {
            try {
                const tid = backupNumber.includes("@") ? backupNumber : `${backupNumber}@c.us`;
                await bot.client!.sendDocument(
                    tid,
                    backupPath,
                    `📦 Backup for ${bot.name}\n📅 ${new Date().toLocaleString()}`,
                );
                bot.log("success", "✅ Backup also sent to WhatsApp.");
            } catch (err) {
                bot.log("warn", `WhatsApp delivery failed (disk copy is safe): ${(err as Error).message}`);
            }
        }

        return { success: true, path: backupPath };
    } catch (err) {
        bot.log("error", "❌ Backup failed: " + (err as Error).message);
        return { error: (err as Error).message };
    }
}

export async function setupBackupCron(bot: BotLike): Promise<void> {
    const settings = await bot.getSettings();
    const sched = (settings.backup_schedule as string) || config.BACKUP_SCHEDULE;
    if (bot.backupTasks) bot.backupTasks.forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
    bot.backupTasks = [];
    if (!sched) return;
    const task = cron.schedule(sched, () => bot.performBackup(), {
        timezone: (settings.timezone as string) || config.TIMEZONE,
    } as object);
    bot.backupTasks.push(task as unknown as { stop(): void });
    bot.log("info", `Backup scheduled: ${sched} (writes to disk; optional WhatsApp copy if number set)`);
}

module.exports = { performBackup, setupBackupCron };
