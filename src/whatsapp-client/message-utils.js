// Unwrap Baileys' nested message wrappers (ephemeral, view-once, edited)
// so callers always see the inner content message regardless of envelope.
function unwrap(m) {
    if (!m) return null;
    if (m.ephemeralMessage) return unwrap(m.ephemeralMessage.message);
    if (m.viewOnceMessage) return unwrap(m.viewOnceMessage.message);
    if (m.viewOnceMessageV2) return unwrap(m.viewOnceMessageV2.message);
    if (m.viewOnceMessageV2Extension) return unwrap(m.viewOnceMessageV2Extension.message);
    if (m.editedMessage) return unwrap(m.editedMessage.message);
    return m;
}

function extractText(message) {
    const m = unwrap(message);
    if (!m) return "";
    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        m.documentMessage?.caption ||
        ""
    );
}

// Convert a raw Baileys message into the legacy-shaped object the codebase
// expects: { body, from, fromMe, isGroup, author, raw, reply, getChat }.
function normalizeMessage(raw, client) {
    const { toLegacyJid } = require("./jid");
    const remoteJid = raw.key.remoteJid;
    const isGroup = !!remoteJid?.endsWith("@g.us");
    const from = isGroup ? remoteJid : toLegacyJid(remoteJid);
    const author = isGroup
        ? toLegacyJid(raw.key.participant || raw.participant)
        : toLegacyJid(remoteJid);
    return {
        body: extractText(raw.message),
        from,
        fromMe: !!raw.key.fromMe,
        isGroup,
        author,
        raw,
        reply: (text) => client.sendMessage(from, text, { quoted: raw }),
        getChat: () => client.getChatById(from),
    };
}

module.exports = { unwrap, extractText, normalizeMessage };
