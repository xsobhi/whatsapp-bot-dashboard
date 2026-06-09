const {
    default: makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    Browsers,
    DisconnectReason,
} = require("@whiskeysockets/baileys");

export interface BuildSocketOptions {
    authDir: string;
    browserName: string;
    logger: unknown;
}

// Builds and wires up a fresh Baileys socket against the given auth dir.
export async function buildSocket({ authDir, browserName, logger }: BuildSocketOptions): Promise<{ sock: any; saveCreds: () => Promise<void> }> {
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

export interface DisconnectInfo {
    code: number | undefined;
    reason: string;
    isLoggedOut: boolean;
}

export function parseDisconnect(lastDisconnect: { error?: { output?: { statusCode?: number }; message?: string } } | undefined): DisconnectInfo {
    const code = lastDisconnect?.error?.output?.statusCode;
    const reason = lastDisconnect?.error?.message || String(code) || "connection closed";
    const isLoggedOut = code === DisconnectReason.loggedOut;
    return { code, reason, isLoggedOut };
}

module.exports = { buildSocket, parseDisconnect };
