import fs from "fs";
import path from "path";
import pino from "pino";
import type { Server as SocketServer } from "socket.io";

export type LogType = "info" | "error" | "warn" | "success";
export type LogEntry = { time: string; type: LogType; message: string };

const MAX_LOGS = 200;
const logBuffer: LogEntry[] = [];
let io: SocketServer | null = null;

function buildDiskLogger() {
    try {
        const dir = path.join(process.cwd(), "logs");
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const transport = pino.transport({
            target: "pino-roll",
            options: {
                file: path.join(dir, "app"),
                frequency: "daily",
                size: "20m",
                mkdir: true,
                limit: { count: 14 },
                extension: ".log",
            },
        });
        return pino({ level: process.env.LOG_LEVEL || "info" }, transport);
    } catch (e) {
        console.error("Failed to set up disk logger:", (e as Error).message);
        return null;
    }
}

const disk = buildDiskLogger();

export function setIo(socketIo: SocketServer): void {
    io = socketIo;
}

function broadcast(type: LogType, args: unknown[]): void {
    const message = args
        .map((a) => (typeof a === "object" ? JSON.stringify(a, null, 2) : String(a)))
        .join(" ");
    const logEntry: LogEntry = { time: new Date().toLocaleTimeString(), type, message };

    console.log(`[${type.toUpperCase()}] ${message}`);

    if (disk) {
        const lvl = type === "success" ? "info" : type === "warn" ? "warn" : type === "error" ? "error" : "info";
        (disk as pino.Logger)[lvl]({ ev: type }, message);
    }

    logBuffer.push(logEntry);
    if (logBuffer.length > MAX_LOGS) logBuffer.shift();

    if (io) io.emit("log", logEntry);
}

export function getLogs(): LogEntry[] {
    return logBuffer;
}

export const info = (...args: unknown[]) => broadcast("info", args);
export const error = (...args: unknown[]) => broadcast("error", args);
export const warn = (...args: unknown[]) => broadcast("warn", args);
export const success = (...args: unknown[]) => broadcast("success", args);

const logger = { setIo, getLogs, info, error, warn, success };
export default logger;
module.exports = logger;
module.exports.default = logger;
