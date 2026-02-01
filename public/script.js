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
    "excluded_members.txt": { en: "Excluded Members", ar: "الأعضاء المستبعدين" },
    "schedules.json": { en: "Schedules (JSON)", ar: "دليل الجدولة (JSON)" }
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

    // Clear previous state
    const textarea = document.getElementById('file-content');
    const visualEditor = document.getElementById('visual-editor');
    const addItemBtn = document.getElementById('add-item-btn');
    
    textarea.classList.remove('hidden');
    visualEditor.classList.add('hidden');
    visualEditor.innerHTML = '';
    addItemBtn.classList.add('hidden');

    try {
        const res = await fetch(`/api/files/${filename}`);
        const data = await res.json();
        
        // Store raw content
        textarea.value = data.content;
        
        // Check if JSON for Visual Editing
        if (filename.endsWith('.json')) {
            try {
                const json = JSON.parse(data.content);
                enableVisualEditor(filename, json);
            } catch (e) {
                console.warn("JSON Parse Error, falling back to text", e);
            }
        } 
        // Check for Special Text Files
        else if (['groups.txt', 'source_groups.txt', 'target_group.txt'].includes(filename)) {
            const lines = data.content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
            enableVisualEditor(filename, lines);
        }

        // Enable save on change
        textarea.oninput = () => {
            document.getElementById('save-btn').disabled = false;
        };
        document.getElementById('save-btn').disabled = true; 
    } catch (err) {
        textarea.value = "Error loading file.";
    }
}

function enableVisualEditor(filename, data) {
    const textarea = document.getElementById('file-content');
    const visualEditor = document.getElementById('visual-editor');
    const addItemBtn = document.getElementById('add-item-btn');
    
    textarea.classList.add('hidden');
    visualEditor.classList.remove('hidden');
    
    // Show 'Add' button only for list types
    if (filename !== 'target_group.txt') {
        addItemBtn.classList.remove('hidden');
    }

    renderVisualEditor(filename, data);
}

// --- VISUAL EDITOR LOGIC ---
let currentVisualData = null; // Renamed from currentJsonData to be generic

function renderVisualEditor(filename, data) {
    currentVisualData = data;
    const container = document.getElementById('visual-editor');
    container.innerHTML = '';

    if (filename === 'schedules.json') {
        data.forEach((item, index) => {
            container.appendChild(createScheduleItem(item, index));
        });
    } else if (filename === 'excluded_members.json') {
        data.forEach((item, index) => {
            container.appendChild(createExcludedItem(item, index));
        });
    } else if (filename === 'groups.txt' || filename === 'source_groups.txt') {
        container.appendChild(createGroupListItem(filename, data));
    } else if (filename === 'target_group.txt') {
        container.appendChild(createTargetGroupItem(data));
    }
}

function updateContentFromVisual() {
    const textarea = document.getElementById('file-content');
    
    if (currentFile.endsWith('.json')) {
        textarea.value = JSON.stringify(currentVisualData, null, 2);
    } else {
        // Text Files: Join with newlines
        if (Array.isArray(currentVisualData)) {
            textarea.value = currentVisualData.join('\n');
        } else {
             textarea.value = currentVisualData; // Should be array usually, but safety check
        }
    }
    document.getElementById('save-btn').disabled = false;
}

// 3. Simple Group List Renderer (for groups.txt / source_groups.txt)
function createGroupListItem(filename, data) {
    const title = filename === 'groups.txt' ? 'Broadcast Groups' : 'Source Groups';
    const div = document.createElement('div');
    div.className = 'card-item';
    div.innerHTML = `
        <div class="item-header">
            <span class="item-title">${title}</span>
        </div>
        <div class="form-group">
             <div class="tag-container">
                ${data.map((g, index) => `
                    <span class="tag">
                        ${g} <i class="ri-close-line tag-remove" onclick="removeSimpleGroup(${index})"></i>
                    </span>
                `).join('')}
            </div>
            <div style="margin-top: 1rem; text-align: center; color: var(--text-secondary); font-size: 0.9rem;">
                Use the "+ Add" button in top right to add a group.
            </div>
        </div>
    `;
    return div;
}

function removeSimpleGroup(index) {
    currentVisualData.splice(index, 1);
    updateContentFromVisual();
    renderVisualEditor(currentFile, currentVisualData);
}

// 4. Target Group Renderer
function createTargetGroupItem(data) {
    // data is array of lines, usually just 1
    const currentTarget = data.length > 0 ? data[0] : "None Selected";
    
    const div = document.createElement('div');
    div.className = 'card-item';
    div.innerHTML = `
        <div class="item-header">
            <span class="item-title">Target Group (Single)</span>
        </div>
        <div class="form-group">
            <label>Current Target:</label>
            <div style="font-size: 1.2rem; font-weight: bold; margin-bottom: 1rem; color: var(--accent);">
                ${currentTarget}
            </div>
            <button class="add-tag-btn" onclick="openGroupSelector(0, 'target')">Select Group</button>
        </div>
    `;
    return div;
}


// 1. Schedules Renderer
function createScheduleItem(item, index) {
    const div = document.createElement('div');
    div.className = 'card-item';
    div.innerHTML = `
        <div class="item-header">
            <span class="item-title">${item.name || 'Untitled Schedule'}</span>
            <div class="item-actions">
                <button class="danger-btn" onclick="deleteItem(${index})"><i class="ri-delete-bin-line"></i></button>
            </div>
        </div>
        <div class="form-group">
            <label>Schedule Name</label>
            <input type="text" class="form-input" value="${item.name || ''}" onchange="updateScheduleField(${index}, 'name', this.value)">
        </div>
        <div class="form-group">
            <label>Cron Times (one per line)</label>
            <textarea class="form-input" rows="3" onchange="updateScheduleCron(${index}, this.value)">${(item.cron || []).join('\n')}</textarea>
        </div>
        <div class="form-group">
            <label>Target Groups</label>
            <div class="tag-container" id="tags-${index}">
                ${(item.groups || []).map(g => `
                    <span class="tag">
                        ${g} <i class="ri-close-line tag-remove" onclick="removeGroupFromSchedule(${index}, '${g}')"></i>
                    </span>
                `).join('')}
                <button class="add-tag-btn" onclick="openGroupSelector(${index}, 'schedule')">+ Add Group</button>
            </div>
        </div>
    `;
    return div;
}

function updateScheduleField(index, field, value) {
    currentVisualData[index][field] = value;
    updateContentFromVisual();
    if (field === 'name') renderVisualEditor(currentFile, currentVisualData);
}

function updateScheduleCron(index, value) {
    currentVisualData[index].cron = value.split('\n').filter(s => s.trim().length > 0);
    updateContentFromVisual();
}

function removeGroupFromSchedule(index, groupName) {
    currentVisualData[index].groups = currentVisualData[index].groups.filter(g => g !== groupName);
    updateContentFromVisual();
    renderVisualEditor(currentFile, currentVisualData);
}

// 2. Excluded Members Renderer
function createExcludedItem(item, index) {
    const div = document.createElement('div');
    div.className = 'card-item';
    div.innerHTML = `
        <div class="item-header">
            <span class="item-title">${item.name || item.number || 'Unknown'}</span>
            <div class="item-actions">
                <button class="danger-btn" onclick="deleteItem(${index})"><i class="ri-delete-bin-line"></i></button>
            </div>
        </div>
        <div class="form-group">
            <label>Phone Number (with country code)</label>
            <input type="text" class="form-input" value="${item.number || ''}" onchange="updateExcludedField(${index}, 'number', this.value)">
        </div>
        <div class="form-group">
            <label>Name (Optional)</label>
            <input type="text" class="form-input" value="${item.name || ''}" onchange="updateExcludedField(${index}, 'name', this.value)">
        </div>
    `;
    return div;
}

function updateExcludedField(index, field, value) {
    currentVisualData[index][field] = value;
    updateContentFromVisual();
}

// Shared Actions
window.deleteItem = (index) => {
    if(!confirm("Are you sure?")) return;
    currentVisualData.splice(index, 1);
    updateContentFromVisual();
    renderVisualEditor(currentFile, currentVisualData);
};

window.addNewItem = () => {
    if (currentFile === 'schedules.json') {
        currentVisualData.push({ name: "New Schedule", cron: [], groups: [] });
    } else if (currentFile === 'excluded_members.json') {
        currentVisualData.push({ number: "", name: "" });
    } else if (currentFile === 'groups.txt' || currentFile === 'source_groups.txt') {
        // For simple lists, 'Add' opens selector directly
        openGroupSelector(0, 'simple-list');
        return; 
    }
    updateContentFromVisual();
    renderVisualEditor(currentFile, currentVisualData);
};

// --- MODAL & GROUP SELECTOR ---
let targetIndex = -1;
let selectorMode = 'schedule'; // 'schedule', 'target', 'simple-list'

window.openGroupSelector = async (index, mode = 'schedule') => {
    targetIndex = index;
    selectorMode = mode;
    
    const modal = document.getElementById('modal-overlay');
    const list = document.getElementById('modal-list');
    const title = document.getElementById('modal-title');
    
    title.textContent = "Select Group";
    list.innerHTML = '<li style="padding:1rem; text-align:center">Loading...</li>';
    modal.classList.remove('hidden');

    try {
        const res = await fetch('/api/whatsapp-groups');
        const groups = await res.json();
        
        list.innerHTML = '';
        
        // Add Wildcard Option (Only for schedules)
        if (mode === 'schedule') {
             const wildcardLi = document.createElement('li');
            wildcardLi.innerHTML = `<strong>* (All Others)</strong>`;
            wildcardLi.onclick = () => selectGroup('*');
            list.appendChild(wildcardLi);
        }

        groups.forEach(g => {
            const li = document.createElement('li');
            li.textContent = g.name;
            li.onclick = () => selectGroup(g.name);
            list.appendChild(li);
        });
        
        // Search Filter
        document.getElementById('modal-search').oninput = (e) => {
            const term = e.target.value.toLowerCase();
            Array.from(list.children).forEach(li => {
                const text = li.textContent.toLowerCase();
                li.style.display = text.includes(term) ? 'block' : 'none';
            });
        };

    } catch (e) {
        list.innerHTML = '<li style="color:var(--error)">Failed to load groups</li>';
    }
};

function selectGroup(groupName) {
    if (selectorMode === 'schedule') {
        const schedule = currentVisualData[targetIndex];
        if (!schedule.groups.includes(groupName)) {
            schedule.groups.push(groupName);
        }
    } else if (selectorMode === 'target') {
        // Replace single item
        currentVisualData[0] = groupName;
        // Ensure only one item exists
        if (currentVisualData.length > 1) currentVisualData = [groupName];
        if (currentVisualData.length === 0) currentVisualData.push(groupName);
    } else if (selectorMode === 'simple-list') {
        // Add if not exists
        if (!currentVisualData.includes(groupName)) {
            currentVisualData.push(groupName);
        }
    }
    
    updateContentFromVisual();
    renderVisualEditor(currentFile, currentVisualData);
    closeModal();
}

window.closeModal = () => {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-search').value = '';
};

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
            showToast(result.error || TRN[currentLang].toast_error);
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

let toastTimeout;
function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    toast.style.opacity = '1';
    
    if (toastTimeout) clearTimeout(toastTimeout);
    
    toastTimeout = setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.classList.add('hidden'), 300);
    }, 3000);
}

// Start
init();
