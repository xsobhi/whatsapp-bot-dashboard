import { toLegacyJid } from "./jid";

// Map a Baileys group metadata object into the whatsapp-web.js-compatible
// chat shape the rest of the codebase consumes.
export function groupMetaToChat(meta: any, client: any): any {
    const groupJid = meta.id;
    const participants = (meta.participants || []).map((p: any) => ({
        id: { _serialized: toLegacyJid(p.id) },
        isAdmin: p.admin === "admin" || p.admin === "superadmin",
        isSuperAdmin: p.admin === "superadmin",
    }));
    return {
        isGroup: true,
        name: meta.subject || "",
        id: { _serialized: groupJid },
        participants,
        sendMessage: (content: unknown) => client.sendMessage(groupJid, content),
        addParticipants: (ids: string[]) => client.addParticipants(groupJid, ids),
    };
}

export function dmJidToChat(jid: string, client: any): any {
    const legacy = toLegacyJid(jid);
    return {
        isGroup: false,
        name: legacy?.split("@")[0] || "",
        id: { _serialized: legacy },
        participants: [],
        sendMessage: (content: unknown) => client.sendMessage(jid, content),
    };
}

module.exports = { groupMetaToChat, dmJidToChat };
