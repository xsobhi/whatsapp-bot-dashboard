const mongoose = require("mongoose");

// Lightweight liveness — the process answers.
// Auth-bypassed by the public route list in server/index.js.
module.exports = (app, { manager }) => {
    app.get("/healthz", (req, res) => {
        res.json({ ok: true, ts: new Date().toISOString() });
    });

    // Readiness — Mongo connected, manager populated.
    app.get("/readyz", (req, res) => {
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

    // Prometheus-style plaintext metrics. Per-bot status as a gauge so any
    // scraper can alert on bots that have drifted out of `ready`.
    app.get("/metrics", (req, res) => {
        const bots = manager.getAllBots();
        const lines = [];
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
            const depth = inst?.client?._sendQueue?.size?.() ?? 0;
            lines.push(`whatsapp_bot_send_queue_depth{bot="${escapeLabel(inst?.name || id)}"} ${depth}`);
        }
        lines.push("# HELP whatsapp_bot_send_queue_dropped_total Total send messages dropped from full queue");
        lines.push("# TYPE whatsapp_bot_send_queue_dropped_total counter");
        for (const id of manager.bots.keys()) {
            const inst = manager.getBot(id);
            const dropped = inst?.client?._sendQueue?.stats?.()?.dropped ?? 0;
            lines.push(`whatsapp_bot_send_queue_dropped_total{bot="${escapeLabel(inst?.name || id)}"} ${dropped}`);
        }
        lines.push(`process_uptime_seconds ${Math.round(process.uptime())}`);
        lines.push(`process_resident_memory_bytes ${process.memoryUsage().rss}`);
        res.set("Content-Type", "text/plain; version=0.0.4");
        res.send(lines.join("\n") + "\n");
    });
};

function escapeLabel(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}
