import type { Server as SocketServer, Socket } from "socket.io";
import logger from "../logger";

interface ManagerLike {
    getBot: (id: string) => { status: string; lastQrCode: string | null } | undefined;
}

export default function setupSocket(io: SocketServer, manager: ManagerLike): void {
    io.on("connection", (socket: Socket) => {
        socket.on("join-bot", (botId: string) => {
            socket.join(`bot_${botId}`);
            const bot = manager.getBot(botId);
            if (bot) socket.emit("status", { botId, status: bot.status, qr: bot.lastQrCode });
        });
        socket.emit("init", { logs: (logger as unknown as { getLogs: () => unknown[] }).getLogs() });
    });
}

module.exports = setupSocket;
module.exports.default = setupSocket;
