const { EventEmitter } = require("events");
const path = require("path");
const fs = require("fs");
const pino = require("pino");

const { toBaileysJid, toLegacyJid } = require("./jid");
const { normalizeMessage } = require("./message-utils");
const { groupMetaToChat, dmJidToChat } = require("./chat-shape");
const { buildSocket, parseDisconnect } = require("./connection");
const { SendQueue } = require("./send-queue");

// Thin, EventEmitter-based wrapper over Baileys that exposes the subset of
// the whatsapp-web.js API the rest of this codebase relies on. JIDs are
// normalized to the legacy "<num>@c.us" form on the way out.
class WhatsAppClient extends EventEmitter {
    constructor({ authDir, browserName = "WhatsApp Bot", sendMinIntervalMs = 1500 }) {
        super();
        this.authDir = authDir;
        this.browserName = browserName;
        this.sock = null;
        this.isReady = false;
        this.isDestroyed = false;
        this.reconnectAttempts = 0;
        this._logger = pino({ level: "silent" });
        this._sendQueue = new SendQueue(sendMinIntervalMs);
    }

    async initialize() {
        this.isDestroyed = false;
        await this._connect();
    }

    async _connect() {
        if (this.isDestroyed) return;
        if (!fs.existsSync(this.authDir)) fs.mkdirSync(this.authDir, { recursive: true });

        const { sock, saveCreds } = await buildSocket({
            authDir: this.authDir,
            browserName: this.browserName,
            logger: this._logger,
        });
        this.sock = sock;
        sock.ev.on("creds.update", saveCreds);
        sock.ev.on("connection.update", (u) => this._onConnection(u));
        sock.ev.on("messages.upsert", (p) => this._onMessages(p));
    }

    _onConnection({ connection, lastDisconnect, qr }) {
        if (qr) this.emit("qr", qr);
        if (connection === "connecting" && !this.isReady) {
            this.emit("loading_screen", 0, "Connecting...");
        }
        if (connection === "open") {
            this.isReady = true;
            this.reconnectAttempts = 0;
            this.emit("authenticated");
            this.emit("ready");
        }
        if (connection === "close") this._onClose(lastDisconnect);
    }

    _onClose(lastDisconnect) {
        this.isReady = false;
        const { reason, isLoggedOut } = parseDisconnect(lastDisconnect);
        if (isLoggedOut || this.isDestroyed) {
            this.emit("disconnected", isLoggedOut ? "LOGOUT" : reason);
            return;
        }
        this.reconnectAttempts++;
        const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts - 1), 60000);
        this.emit("loading_screen", 0, `Reconnecting (${this.reconnectAttempts}) in ${delay}ms: ${reason}`);
        setTimeout(() => this._connect().catch((e) => this.emit("error", e)), delay);
    }

    _onMessages({ messages, type }) {
        if (type !== "notify") return;
        for (const raw of messages) {
            try {
                if (!raw.message || raw.key.fromMe) continue;
                this.emit("message", normalizeMessage(raw, this));
            } catch (e) {
                // Per-message failure shouldn't kill the listener
            }
        }
    }

    async getChats() {
        if (!this.sock) return [];
        const all = await this.sock.groupFetchAllParticipating();
        return Object.values(all).map((meta) => groupMetaToChat(meta, this));
    }

    async getChatById(jid) {
        if (!this.sock) return null;
        if (jid?.endsWith("@g.us")) {
            const meta = await this.sock.groupMetadata(jid);
            return groupMetaToChat(meta, this);
        }
        return dmJidToChat(jid, this);
    }

    async getContactById(jid) {
        const legacy = toLegacyJid(jid);
        return { id: { _serialized: legacy }, name: "", pushname: "", number: legacy.split("@")[0] };
    }

    async sendMessage(jid, content, options = {}) {
        if (!this.sock) throw new Error("Client not initialized");
        const bjid = toBaileysJid(jid);
        const payload = typeof content === "string"
            ? { text: content }
            : (content && typeof content === "object" && !Buffer.isBuffer(content) ? content : null);
        if (!payload) throw new Error("Unsupported message content");
        const sendOpts = options.quoted ? { quoted: options.quoted } : {};
        return this._sendQueue.enqueue(() => this.sock.sendMessage(bjid, payload, sendOpts));
    }

    async sendDocument(jid, filepath, caption = "") {
        if (!this.sock) throw new Error("Client not initialized");
        const bjid = toBaileysJid(jid);
        const payload = {
            document: fs.readFileSync(filepath),
            fileName: path.basename(filepath),
            mimetype: "application/zip",
            caption,
        };
        return this._sendQueue.enqueue(() => this.sock.sendMessage(bjid, payload));
    }

    async addParticipants(groupJid, jids) {
        if (!this.sock) throw new Error("Client not initialized");
        const bjids = jids.map(toBaileysJid);
        const results = await this.sock.groupParticipantsUpdate(groupJid, bjids, "add");
        // Match whatsapp-web.js shape: { [legacyJid]: { code, message } }
        const out = {};
        for (const r of results) {
            out[toLegacyJid(r.jid)] = { code: parseInt(r.status, 10), message: r.status };
        }
        return out;
    }

    // Closes the socket but keeps credentials. A fresh instance can resume.
    async destroy() {
        this.isDestroyed = true;
        this.isReady = false;
        try {
            if (this.sock) {
                try { this.sock.ev.removeAllListeners(); } catch (e) {}
                try { this.sock.end(undefined); } catch (e) {}
                try { this.sock.ws?.close(); } catch (e) {}
            }
        } finally {
            this.sock = null;
        }
    }

    // Server-side logout and wipe local creds; next initialize() requires QR.
    async logout() {
        this.isDestroyed = true;
        this.isReady = false;
        try {
            if (this.sock) {
                try { await this.sock.logout(); } catch (e) {}
                try { this.sock.ev.removeAllListeners(); } catch (e) {}
                try { this.sock.end(undefined); } catch (e) {}
            }
        } finally {
            this.sock = null;
        }
        try {
            if (fs.existsSync(this.authDir)) fs.rmSync(this.authDir, { recursive: true, force: true });
        } catch (e) {}
    }
}

module.exports = { WhatsAppClient, toBaileysJid, toLegacyJid };
