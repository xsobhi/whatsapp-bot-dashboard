const fs = require("fs");
const path = require("path");
const pino = require("pino");

const MAX_LOGS = 200;
const logBuffer = [];
let io = null;

// Disk transport: rolling files in ./logs/, kept for 14 days, gzipped.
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
        // eslint-disable-next-line no-console
        console.error("Failed to set up disk logger:", e.message);
        return null;
    }
}

const disk = buildDiskLogger();

function setIo(socketIo) {
    io = socketIo;
}

function broadcast(type, args) {
    const message = args
        .map((a) => (typeof a === "object" ? JSON.stringify(a, null, 2) : String(a)))
        .join(" ");
    const logEntry = { time: new Date().toLocaleTimeString(), type, message };

    // Console
    // eslint-disable-next-line no-console
    console.log(`[${type.toUpperCase()}] ${message}`);

    // Disk (mapped to pino levels)
    if (disk) {
        const lvl = type === "success" ? "info" : (type === "warn" ? "warn" : (type === "error" ? "error" : "info"));
        disk[lvl]({ ev: type }, message);
    }

    // In-memory rolling buffer
    logBuffer.push(logEntry);
    if (logBuffer.length > MAX_LOGS) logBuffer.shift();

    // Socket.IO live tail
    if (io) io.emit("log", logEntry);
}

function getLogs() {
    return logBuffer;
}

module.exports = {
    setIo,
    getLogs,
    info: (...args) => broadcast("info", args),
    error: (...args) => broadcast("error", args),
    warn: (...args) => broadcast("warn", args),
    success: (...args) => broadcast("success", args),
};
