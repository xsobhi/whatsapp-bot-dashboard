const socket = io();

// Join specific bot room
if (window.CURRENT_BOT) {
    socket.emit('join-bot', window.CURRENT_BOT.id);
}

const statusBadge = $('connection-status');
const logsContainer = $('logs-container');
const qrImage = $('qr-image');
const loggedInView = $('logged-in-view');
const qrView = $('qr-view');

if (statusBadge) {
    socket.on('status', (status) => {
        if (status === 'authenticated' || status === 'ready') updateStatus(true);
    });
    socket.on('qr', (url) => {
        updateStatus(false);
        if (qrImage) {
            qrImage.src = url;
            qrImage.parentElement.querySelector('div')?.classList.add('hidden');
            qrImage.classList.remove('hidden');
        }
    });
    socket.on('log', (entry) => addLog(entry));

    function updateStatus(connected) {
        if (connected) {
            statusBadge.className = 'inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold shadow-sm transition-colors bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400';
            statusBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> ${t('connected')}`;
            qrView?.classList.add('hidden');
            loggedInView?.classList.remove('hidden');
        } else {
            statusBadge.className = 'inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold shadow-sm transition-colors bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
            statusBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span> ${t('disconnected')}`;
            qrView?.classList.remove('hidden');
            loggedInView?.classList.add('hidden');
        }
    }

    function addLog(entry) {
        if (!logsContainer) return;
        const div = document.createElement('div');
        div.className = 'log-entry flex items-start gap-2 pb-1 border-b border-gray-200 dark:border-gray-800/50 last:border-0';
        let colorClass = 'text-blue-400';
        if (entry.type === 'error') colorClass = 'text-red-500';
        else if (entry.type === 'warn') colorClass = 'text-yellow-500';
        else if (entry.type === 'success') colorClass = 'text-green-500';
        div.innerHTML = `<span class="text-gray-400 text-xs whitespace-nowrap mt-0.5">[${entry.time}]</span><span class="break-all ${colorClass}">${entry.message}</span>`;
        logsContainer.appendChild(div);
        logsContainer.scrollTop = logsContainer.scrollHeight;
    }
    window.clearLogs = () => { if(logsContainer) logsContainer.innerHTML = ''; }
}