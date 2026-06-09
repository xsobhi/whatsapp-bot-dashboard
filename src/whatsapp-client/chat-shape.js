const { toLegacyJid } = require("./jid");

// Map a Baileys group metadata object into the whatsapp-web.js-compatible
// chat shape the rest of the codebase consumes.
function groupMetaToChat(meta, client) {
    const groupJid = meta.id;
    const participants = (meta.participants || []).map((p) => ({
        id: { _serialized: toLegacyJid(p.id) },
        isAdmin: p.admin === "admin" || p.admin === "superadmin",
        isSuperAdmin: p.admin === "superadmin",
    }));
    return {
        isGroup: true,
        name: meta.subject || "",
        id: { _serialized: groupJid },
        participants,
        sendMessage: (content) => client.sendMessage(groupJid, content),
        addParticipants: (ids) => client.addParticipants(groupJid, ids),
    };
}

function dmJidToChat(jid, client) {
    const legacy = toLegacyJid(jid);
    return {
        isGroup: false,
        name: legacy?.split("@")[0] || "",
        id: { _serialized: legacy },
        participants: [],
        sendMessage: (content) => client.sendMessage(jid, content),
    };
}

module.exports = { groupMetaToChat, dmJidToChat };
