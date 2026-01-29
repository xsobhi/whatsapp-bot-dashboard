const socket = io();

// State
let currentLang = localStorage.getItem('lang') || 'en';
let currentTheme = localStorage.getItem('theme') || 'dark';
let currentFile = null;

// DOM Elements
const views = {
    dashboard: document.getElementById('dashboard'),
    editor: document.getElementById('editor')
};
const navBtns = document.querySelectorAll('.nav-btn');
const logsContainer = document.getElementById('logs-container');
const qrView = document.getElementById('qr-view');
const loggedInView = document.getElementById('logged-in-view');
const statusBadge = document.getElementById('connection-status');
const statusText = document.getElementById('status-text');
const qrImage = document.getElementById('qr-image');
const qrPlaceholder = document.querySelector('.qr-placeholder');

// Translations
const TRN = {
    en: {
        dashboard: "Dashboard",
        file_editor: "File Editor",
        connected: "Connected",
        disconnected: "Disconnected",
        scan_qr: "Scan QR Code",
        qr_instruction: "Open WhatsApp > Linked Devices > Link Device",
        waiting_qr: "Waiting for QR...",
        system_online: "System Online",
        bot_running: "The bot is authenticated and running.",
        logs: "System Logs",
        clear: "Clear",
        files: "Editable Files",
        save: "Save Changes",
        toast_saved: "File saved successfully!",
        toast_error: "Error saving file."
    },
    ar: {
        dashboard: "لوحة التحكم",
        file_editor: "محرر الملفات",
        connected: "متصل",
        disconnected: "غير متصل",
        scan_qr: "مسح رمز الاستجابة السريعة",
        qr_instruction: "افتح واتساب > الأجهزة المرتبطة > ربط جهاز",
        waiting_qr: "بانتظار الرمز...",
        system_online: "النظام متصل",
        bot_running: "البوت يعمل وتم تسجيل الدخول بنجاح.",
        logs: "سجلات النظام",
        clear: "مسح",
        files: "الملفات القابلة للتعديل",
        save: "حفظ التغييرات",
        toast_saved: "تم حفظ الملف بنجاح!",
        toast_error: "خطأ في حفظ الملف."
    }
};

const FILE_ALIASES = {
    "groups.txt": { en: "Broadcast Groups", ar: "مجموعات النشر" },
    "message.txt": { en: "Broadcast Message", ar: "رسالة النشر" },
    "source_groups.txt": { en: "Source Groups", ar: "المجموعات المصدر" },
    "target_group.txt": { en: "Target Group", ar: "المجموعة الهدف" },
    "excluded_members.txt": { en: "Excluded Members", ar: "الأعضاء المستبعدين" }
};

// --- INITIALIZATION ---
function init() {
    setTheme(currentTheme);
    setLang(currentLang);
    loadFileList();
}

// --- SYSTEM EVENTS ---
socket.on('init', (data) => {
    // data.logs
    data.logs.forEach(addLog);
});

socket.on('log', (entry) => addLog(entry));

socket.on('status', (status) => {
    if (status === 'authenticated' || status === 'ready') {
        updateConnectionStatus(true);
    }
});

socket.on('qr', (url) => {
    updateConnectionStatus(false);
    qrImage.src = url;
    qrImage.style.display = 'block';
    qrPlaceholder.style.display = 'none';
});

// --- UI LOGIC ---

// Navigation
navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        
        // Update Buttons
        navBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); // Fixed placement

        // Update Views
        Object.values(views).forEach(v => v.classList.remove('active'));
        views[target].classList.add('active');
    });
});

// Theme Toggle
document.getElementById('theme-toggle').addEventListener('click', () => {
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
});

function setTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.getElementById('theme-icon').className = theme === 'dark' ? 'ri-moon-line' : 'ri-sun-line';
    localStorage.setItem('theme', theme);
}

// Language Toggle
document.getElementById('lang-toggle').addEventListener('click', () => {
    const newLang = currentLang === 'en' ? 'ar' : 'en';
    setLang(newLang);
});

function setLang(lang) {
    currentLang = lang;
    localStorage.setItem('lang', lang);
    document.getElementById('lang-text').textContent = lang.toUpperCase();
    
    // Direction
    document.body.dir = lang === 'ar' ? 'rtl' : 'ltr';

    // Update Text
    document.querySelectorAll('.trn').forEach(el => {
        const key = el.dataset.trn;
        if (TRN[lang][key]) {
            el.textContent = TRN[lang][key];
        }
    });

    // Refresh File List to update names
    loadFileList();
}

// Logs
function addLog(entry) {
    const div = document.createElement('div');
    div.className = 'log-entry';
    div.innerHTML = `
        <span class="log-time">${entry.time}</span>
        <span class="log-msg log-type-${entry.type}">${entry.message}</span>
    `;
    logsContainer.appendChild(div);
    logsContainer.scrollTop = logsContainer.scrollHeight;
}

window.clearLogs = () => {
    logsContainer.innerHTML = '';
};

function updateConnectionStatus(isConnected) {
    if (isConnected) {
        statusBadge.className = 'status-badge active';
        statusText.textContent = TRN[currentLang].connected;
        statusText.dataset.trn = 'connected';
        qrView.style.display = 'none';
        loggedInView.style.display = 'flex'; // Changed to flex to align icon
        loggedInView.style.flexDirection = 'column';
        loggedInView.style.alignItems = 'center';
    } else {
        statusBadge.className = 'status-badge inactive';
        statusText.textContent = TRN[currentLang].disconnected;
        statusText.dataset.trn = 'disconnected';
        qrView.style.display = 'block';
        loggedInView.style.display = 'none';
    }
}

// --- FILE EDITOR ---
async function loadFileList() {
    try {
        const res = await fetch('/api/files');
        const files = await res.json();
        const listEl = document.getElementById('file-list');
        listEl.innerHTML = '';
        
        files.forEach(file => {
            const li = document.createElement('li');
            
            // Get Alias
            const alias = FILE_ALIASES[file] ? FILE_ALIASES[file][currentLang] : file;
            
            li.textContent = alias;
            li.onclick = () => loadFileContent(file, li);
            
            // If this file is currently active, re-highlight it
            if (currentFile === file) {
                li.classList.add('active');
                // Also update header
                document.getElementById('current-filename').textContent = alias;
            }

            listEl.appendChild(li);
        });
    } catch (err) {
        console.error("Failed to load files", err);
    }
}

async function loadFileContent(filename, liElement) {
    // Current active style
    document.querySelectorAll('#file-list li').forEach(l => l.classList.remove('active'));
    if (liElement) liElement.classList.add('active');

    currentFile = filename;
    
    // Get Alias
    const alias = FILE_ALIASES[filename] ? FILE_ALIASES[filename][currentLang] : filename;
    document.getElementById('current-filename').textContent = alias;
    
    document.getElementById('save-btn').disabled = true;
    document.getElementById('file-content').value = "Loading...";

    try {
        const res = await fetch(`/api/files/${filename}`);
        const data = await res.json();
        const textarea = document.getElementById('file-content');
        textarea.value = data.content;
        
        // Enable save on change
        textarea.oninput = () => {
            document.getElementById('save-btn').disabled = false;
        };
        document.getElementById('save-btn').disabled = true; // Reset until typed
    } catch (err) {
        document.getElementById('file-content').value = "Error loading file.";
    }
}

document.getElementById('save-btn').addEventListener('click', async () => {
    if (!currentFile) return;
    
    const content = document.getElementById('file-content').value;
    const btn = document.getElementById('save-btn');
    
    try {
        btn.disabled = true;
        btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Saving...';
        
        const res = await fetch(`/api/files/${currentFile}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        
        const result = await res.json();
        if (result.success) {
            showToast(TRN[currentLang].toast_saved);
        } else {
            showToast(TRN[currentLang].toast_error);
        }
    } catch (err) {
        showToast("Network Error");
    } finally {
        btn.disabled = false; // logic dependent, usually keep disabled if no new changes? 
        // BetterUX: keep it disabled until another edit.
        btn.innerHTML = `<i class="ri-save-line"></i> <span class="trn" data-trn="save">${TRN[currentLang].save}</span>`;
        // Since we saved, technically no new changes.
        btn.disabled = true; 
    }
});

function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
}

// Start
init();
