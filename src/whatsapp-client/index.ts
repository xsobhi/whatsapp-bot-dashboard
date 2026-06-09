import { EventEmitter } from "events";
import path from "path";
import fs from "fs";
import pino from "pino";

import { toBaileysJid, toLegacyJid } from "./jid";
import { normalizeMessage } from "./message-utils";
import { groupMetaToChat, dmJidToChat } from "./chat-shape";
import { buildSocket, parseDisconnect } from "./connection";
import { SendQueue } from "./send-queue";

export interface WhatsAppClientOptions {
    authDir: string;
    browserName?: string;
    sendMinIntervalMs?: number;
}

// Thin, EventEmitter-based wrapper over Baileys that exposes the subset of
// the whatsapp-web.js API the rest of this codebase relies on. JIDs are
// normalized to the legacy "<num>@c.us" form on the way out.
export class WhatsAppClient extends EventEmitter {
    authDir: string;
    browserName: string;
    sock: any;
    isReady: boolean;
    isDestroyed: boolean;
    reconnectAttempts: number;
    _logger: pino.Logger;
    _sendQueue: SendQueue;

    constructor({ authDir, browserName = "WhatsApp Bot", sendMinIntervalMs = 1500 }: WhatsAppClientOptions) {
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

    async initialize(): Promise<void> {
        this.isDestroyed = false;
        await this._connect();
    }

    private async _connect(): Promise<void> {
        if (this.isDestroyed) return;
        if (!fs.existsSync(this.authDir)) fs.mkdirSync(this.authDir, { recursive: true });

        const { sock, saveCreds } = await buildSocket({
            authDir: this.authDir,
            browserName: this.browserName,
            logger: this._logger,
        });
        this.sock = sock;
        sock.ev.on("creds.update", saveCreds);
        sock.ev.on("connection.update", (u: any) => this._onConnection(u));
        sock.ev.on("messages.upsert", (p: any) => this._onMessages(p));
    }

    private _onConnection({ connection, lastDisconnect, qr }: any): void {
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

    private _onClose(lastDisconnect: any): void {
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

    private _onMessages({ messages, type }: { messages: any[]; type: string }): void {
        if (type !== "notify") return;
        for (const raw of messages) {
            try {
                if (!raw.message || raw.key.fromMe) continue;
                this.emit("message", normalizeMessage(raw, this));
            } catch { /* per-message failure shouldn't kill listener */ }
        }
    }

    async getChats(): Promise<any[]> {
        if (!this.sock) return [];
        const all = await this.sock.groupFetchAllParticipating();
        return Object.values(all).map((meta) => groupMetaToChat(meta, this));
    }

    async getChatById(jid: string | null | undefined): Promise<any> {
        if (!this.sock) return null;
        if (jid?.endsWith("@g.us")) {
            const meta = await this.sock.groupMetadata(jid);
            return groupMetaToChat(meta, this);
        }
        return dmJidToChat(jid as string, this);
    }

    async getContactById(jid: string): Promise<any> {
        const legacy = toLegacyJid(jid)!;
        return { id: { _serialized: legacy }, name: "", pushname: "", number: legacy.split("@")[0] };
    }

    async sendMessage(jid: string, content: unknown, options: { quoted?: unknown } = {}): Promise<any> {
        if (!this.sock) throw new Error("Client not initialized");
        const bjid = toBaileysJid(jid);
        const payload = typeof content === "string"
            ? { text: content }
            : (content && typeof content === "object" && !Buffer.isBuffer(content) ? content : null);
        if (!payload) throw new Error("Unsupported message content");
        const sendOpts = options.quoted ? { quoted: options.quoted } : {};
        return this._sendQueue.enqueue(() => this.sock.sendMessage(bjid, payload, sendOpts));
    }

    async sendDocument(jid: string, filepath: string, caption = ""): Promise<any> {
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

    async addParticipants(groupJid: string, jids: string[]): Promise<Record<string, { code: number; message: string }>> {
        if (!this.sock) throw new Error("Client not initialized");
        const bjids = jids.map(toBaileysJid);
        const results = await this.sock.groupParticipantsUpdate(groupJid, bjids, "add");
        const out: Record<string, { code: number; message: string }> = {};
        for (const r of results) {
            out[toLegacyJid(r.jid)!] = { code: parseInt(r.status, 10), message: r.status };
        }
        return out;
    }

    async destroy(): Promise<void> {
        this.isDestroyed = true;
        this.isReady = false;
        try {
            if (this.sock) {
                try { this.sock.ev.removeAllListeners(); } catch { /* ignore */ }
                try { this.sock.end(undefined); } catch { /* ignore */ }
                try { this.sock.ws?.close(); } catch { /* ignore */ }
            }
        } finally {
            this.sock = null;
        }
    }

    async logout(): Promise<void> {
        this.isDestroyed = true;
        this.isReady = false;
        try {
            if (this.sock) {
                try { await this.sock.logout(); } catch { /* ignore */ }
                try { this.sock.ev.removeAllListeners(); } catch { /* ignore */ }
                try { this.sock.end(undefined); } catch { /* ignore */ }
            }
        } finally {
            this.sock = null;
        }
        try {
            if (fs.existsSync(this.authDir)) fs.rmSync(this.authDir, { recursive: true, force: true });
        } catch { /* ignore */ }
    }
}

module.exports = { WhatsAppClient, toBaileysJid, toLegacyJid };
