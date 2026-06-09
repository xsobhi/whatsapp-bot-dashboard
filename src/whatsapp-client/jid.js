// JID format bridge: the rest of the codebase uses whatsapp-web.js's "<num>@c.us"
// shape; Baileys uses "<num>@s.whatsapp.net". Group JIDs ("@g.us") match in both.

function toBaileysJid(jid) {
    if (!jid) return jid;
    if (jid.endsWith("@c.us")) return jid.replace("@c.us", "@s.whatsapp.net");
    if (!jid.includes("@")) return `${jid}@s.whatsapp.net`;
    return jid;
}

function toLegacyJid(jid) {
    if (!jid) return jid;
    if (jid.endsWith("@s.whatsapp.net")) return jid.replace("@s.whatsapp.net", "@c.us");
    return jid;
}

module.exports = { toBaileysJid, toLegacyJid };
