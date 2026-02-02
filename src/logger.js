const MAX_LOGS = 200;
const logBuffer = [];
let io = null;

function setIo(socketIo) {
    io = socketIo;
}

function broadcast(type, args) {
    const message = args.map(a => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ');
    const logEntry = { time: new Date().toLocaleTimeString(), type, message };
    
    // Console Output
    console.log(`[${type.toUpperCase()}] ${message}`);

    // Store in buffer
    logBuffer.push(logEntry);
    if (logBuffer.length > MAX_LOGS) logBuffer.shift();
    
    // Emit to sockets
    if (io) {
        io.emit('log', logEntry);
    }
}

function getLogs() {
    return logBuffer;
}

module.exports = {
    setIo,
    getLogs,
    info: (...args) => broadcast('info', args),
    error: (...args) => broadcast('error', args),
    warn: (...args) => broadcast('warn', args), // Mapped to info style or special color in UI
    success: (...args) => broadcast('success', args)
};
