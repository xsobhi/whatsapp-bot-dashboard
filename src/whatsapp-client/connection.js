const {
    default: makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    Browsers,
} = require("@whiskeysockets/baileys");

// Builds and wires up a fresh Baileys socket against the given auth dir.
// Returns { sock, saveCreds }. Event listeners are NOT attached here —
// the caller wires connection.update / messages.upsert / creds.update.
async function buildSocket({ authDir, browserName, logger }) {
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        logger,
        printQRInTerminal: false,
        browser: Browsers.ubuntu(browserName),
        syncFullHistory: false,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
    });

    return { sock, saveCreds };
}

const { DisconnectReason } = require("@whiskeysockets/baileys");

function parseDisconnect(lastDisconnect) {
    const code = lastDisconnect?.error?.output?.statusCode;
    const reason = lastDisconnect?.error?.message || String(code) || "connection closed";
    const isLoggedOut = code === DisconnectReason.loggedOut;
    return { code, reason, isLoggedOut };
}

module.exports = { buildSocket, parseDisconnect };
