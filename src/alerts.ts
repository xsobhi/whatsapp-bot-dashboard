import logger from "./logger";
import config from "./config";

export type AlertLevel = "critical" | "warn" | "info" | "success";

function emoji(level: AlertLevel): string {
    if (level === "critical") return "🚨";
    if (level === "warn") return "⚠️";
    if (level === "info") return "ℹ️";
    if (level === "success") return "✅";
    return "•";
}

export async function notify(level: AlertLevel, title: string, details: Record<string, unknown> = {}): Promise<void> {
    const url = config.ALERT_WEBHOOK_URL;
    if (!url) return;

    const payload = {
        text: `${emoji(level)} ${title}`,
        level,
        title,
        details,
        at: new Date().toISOString(),
        source: "whatsapp-bot",
    };
    try {
        // Node 18+ has global fetch.
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
        });
        if (!res.ok) logger.warn("alerts", `Webhook returned ${res.status}: ${title}`);
    } catch (err) {
        logger.warn("alerts", `Webhook delivery failed: ${(err as Error).message}`);
    }
}

module.exports = { notify };
