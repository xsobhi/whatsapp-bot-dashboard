const logger = require("./logger");
const config = require("./config");

// Fire-and-forget alert delivery. Posts a JSON payload to ALERT_WEBHOOK_URL
// if configured. Works for any webhook that accepts `{ text }` (Slack
// "incoming webhook" compatible) plus a richer payload for consumers that
// want structured data.
async function notify(level, title, details = {}) {
    const url = config.ALERT_WEBHOOK_URL;
    if (!url) return; // disabled

    const payload = {
        text: `${emoji(level)} ${title}`,
        level,
        title,
        details,
        at: new Date().toISOString(),
        source: "whatsapp-bot",
    };
    try {
        const fetchFn = global.fetch || (await import("node-fetch")).default;
        const res = await fetchFn(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            // 5s timeout via AbortController.
            signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
        });
        if (!res.ok) logger.warn("alerts", `Webhook returned ${res.status}: ${title}`);
    } catch (err) {
        logger.warn("alerts", `Webhook delivery failed: ${err.message}`);
    }
}

function emoji(level) {
    if (level === "critical") return "🚨";
    if (level === "warn") return "⚠️";
    if (level === "info") return "ℹ️";
    if (level === "success") return "✅";
    return "•";
}

module.exports = { notify };
