const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const mongoose = require("mongoose");
require("dotenv").config();

const PORT = process.env.TELEGRAM_PORT || 3022;
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/whatsapp-bot";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

mongoose.connect(MONGO_URI)
  .then(() => console.log("[telegram] mongo ok"))
  .catch((e) => console.error("[telegram] mongo:", e.message));

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, app: "telegram", ts: new Date().toISOString() });
});

app.get("/readyz", (_req, res) => {
  res.json({
    ok: mongoose.connection.readyState === 1,
    mongo: mongoose.connection.readyState,
    app: "telegram",
    uptime_s: Math.round(process.uptime()),
  });
});

app.get("/metrics", (_req, res) => {
  res.set("Content-Type", "text/plain; version=0.0.4");
  res.send(`# Telegram app metrics\nprocess_uptime_seconds ${Math.round(process.uptime())}\n`);
});

app.get("/api/version", (_req, res) => res.json({ app: "telegram", v: "0.1.0-skeleton" }));

// Placeholder UI — full Next.js parity with the WhatsApp app is the next
// milestone. The Caddy block for telegram.husam.xsobhi.com is already in
// place and will pick up a Next.js process on :3031 when added to PM2.
app.use((_req, res) => {
  res.status(200).type("html").send(`<!DOCTYPE html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><title>Telegram — Skeleton</title>
<style>
  body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0d0d12;color:#e8e8ea;display:grid;place-items:center;min-height:100vh}
  .card{max-width:520px;padding:32px;border:1px solid #26262d;border-radius:14px;background:#15151c}
  .badge{display:inline-block;font-size:11px;text-transform:uppercase;letter-spacing:.18em;color:#5b8;padding:3px 8px;border:1px solid #5b8;border-radius:999px;margin-bottom:16px}
  h1{font-size:24px;margin:0 0 8px}
  p{color:#8e8e94;line-height:1.5}
  code{font-family:ui-monospace,monospace;color:#bcd}
</style></head>
<body><div class="card">
  <span class="badge">Skeleton</span>
  <h1>Telegram app</h1>
  <p>Service is up at <code>:${PORT}</code>. The dashboard UI (Next.js, matching the WhatsApp app's features) hasn't been deployed here yet.</p>
  <p>Endpoints: <code>/healthz</code>, <code>/readyz</code>, <code>/metrics</code>, <code>/api/version</code>.</p>
</div></body></html>`);
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`[telegram] listening on :${PORT}`);
});
