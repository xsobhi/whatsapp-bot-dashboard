import mongoose from "mongoose";
import type { Application, Request, Response } from "express";
import type { BotManager } from "../../BotManager";

function escapeLabel(s: unknown): string {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

export default function register(app: Application, { manager }: { manager: BotManager }): void {
    app.get("/healthz", (_req: Request, res: Response) => {
        res.json({ ok: true, ts: new Date().toISOString() });
    });

    app.get("/readyz", (_req: Request, res: Response) => {
        const mongoOk = mongoose.connection.readyState === 1;
        const bots = manager.getAllBots();
        const readyBots = bots.filter((b) => b.status === "ready").length;
        const status = mongoOk ? 200 : 503;
        res.status(status).json({
            ok: mongoOk,
            mongo: mongoose.connection.readyState,
            bots_total: bots.length,
            bots_ready: readyBots,
            uptime_s: Math.round(process.uptime()),
        });
    });

    app.get("/metrics", (_req: Request, res: Response) => {
        const bots = manager.getAllBots();
        const lines: string[] = [];
        lines.push("# HELP whatsapp_bot_status Bot connection status (1=ready, 0=other)");
        lines.push("# TYPE whatsapp_bot_status gauge");
        for (const b of bots) {
            const v = b.status === "ready" ? 1 : 0;
            lines.push(`whatsapp_bot_status{bot="${escapeLabel(b.name)}",status="${b.status}"} ${v}`);
        }
        lines.push("# HELP whatsapp_bot_restart_count Restart attempt counter per bot");
        lines.push("# TYPE whatsapp_bot_restart_count counter");
        for (const id of manager.bots.keys()) {
            const inst = manager.getBot(id);
            if (inst) lines.push(`whatsapp_bot_restart_count{bot="${escapeLabel(inst.name)}"} ${inst.restartCount || 0}`);
        }
        lines.push("# HELP whatsapp_bot_send_queue_depth Outbound send queue depth");
        lines.push("# TYPE whatsapp_bot_send_queue_depth gauge");
        for (const id of manager.bots.keys()) {
            const inst = manager.getBot(id);
            const queue = (inst?.client as any)?._sendQueue;
            const depth = queue?.size?.() ?? 0;
            lines.push(`whatsapp_bot_send_queue_depth{bot="${escapeLabel(inst?.name || id)}"} ${depth}`);
        }
        lines.push("# HELP whatsapp_bot_send_queue_dropped_total Total send messages dropped from full queue");
        lines.push("# TYPE whatsapp_bot_send_queue_dropped_total counter");
        for (const id of manager.bots.keys()) {
            const inst = manager.getBot(id);
            const queue = (inst?.client as any)?._sendQueue;
            const dropped = queue?.stats?.()?.dropped ?? 0;
            lines.push(`whatsapp_bot_send_queue_dropped_total{bot="${escapeLabel(inst?.name || id)}"} ${dropped}`);
        }
        lines.push(`process_uptime_seconds ${Math.round(process.uptime())}`);
        lines.push(`process_resident_memory_bytes ${process.memoryUsage().rss}`);
        res.set("Content-Type", "text/plain; version=0.0.4");
        res.send(lines.join("\n") + "\n");
    });
}

module.exports = register;
module.exports.default = register;
