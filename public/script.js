const socket = io();

// --- NPROGRESS ---
if (typeof NProgress !== 'undefined') {
    NProgress.configure({ showSpinner: true, minimum: 0.1 });
    NProgress.start();
    window.addEventListener('load', () => NProgress.done());
    window.addEventListener('beforeunload', () => NProgress.start());
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
        NProgress.start();
        try { return await originalFetch(...args); } 
        catch (error) { throw error; } 
        finally { NProgress.done(); }
    };
}

// --- UTILS ---
const $ = (id) => document.getElementById(id);
const create = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
};

// --- THEME ---
const themeToggle = $('theme-toggle');
const htmlEl = document.documentElement;
const savedTheme = localStorage.getItem('theme') || 'dark';

if (savedTheme === 'dark') htmlEl.classList.add('dark');
else htmlEl.classList.remove('dark');

if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        htmlEl.classList.toggle('dark');
        localStorage.setItem('theme', htmlEl.classList.contains('dark') ? 'dark' : 'light');
    });
}

// --- I18N ---
const TRANSLATIONS = {
    en: {
        // Sidebar
        menu_main: "Main",
        dashboard: "Dashboard",
        settings: "Settings",
        menu_broadcast: "Broadcasting",
        schedules: "Schedules",
        target_groups: "Target Groups",
        message_content: "Message Content",
        menu_migration: "Migration",
        source_groups: "Source Groups",
        destination_group: "Dest. Group",
        excluded_members: "Excluded Members",
        toggle_theme: "Toggle Theme",
        
        // Dashboard
        dashboard_title: "Dashboard",
        dashboard_desc: "Overview of your WhatsApp Bot status and activity.",
        connection_status: "Connection Status",
        system_online: "System Online",
        bot_running: "The bot is authenticated with WhatsApp and running normally.",
        scan_qr: "Scan QR Code",
        qr_instruction: "Open WhatsApp > Linked Devices > Link Device",
        waiting_qr: "Waiting for QR...",
        system_logs: "System Logs",
        clear_logs: "Clear",
        connected: "Connected",
        disconnected: "Disconnected",

        // Settings
        settings_title: "System Settings",
        settings_desc: "Configure the core behavior of your WhatsApp bot.",
        features: "Features",
        enable_broadcasts: "Enable Broadcasts",
        broadcast_desc: "Allow the bot to send scheduled messages.",
        enable_migration: "Enable Migration",
        migration_desc: "Allow adding members from source to target groups.",
        headless_mode: "Headless Mode",
        headless_desc: "Run Chrome in background (requires restart).",
        advanced_config: "Advanced Config",
        migration_schedule: "Migration Schedule (Cron)",
        max_daily: "Max Daily Additions",
        timezone: "Timezone",
        timezone_desc: "Set the local time for cron schedules.",
        save_settings: "Save Settings",
        
        // Migration Schedule Presets
        every_hour: "Every Hour",
        every_6_hours: "Every 6 Hours",
        every_12_hours: "Every 12 Hours",
        daily_midnight: "Daily at Midnight",
        custom_schedule: "Custom (Cron Expression)",

        // Editors Generic
        file_editor: "File Editor",
        editor_desc: "Manage bot configurations, broadcasts, and excluded members.",
        toggle_view: "Toggle View",
        text_mode: "Text Mode",
        visual_mode: "Visual Mode",
        save_changes: "Save Changes",
        saved: "Saved",
        saving: "Saving...",
        error: "Error",
        
        // Schedules Editor
        schedule_name: "Schedule Name",
        broadcast_times: "Broadcast Times",
        target_groups_label: "Target Groups",
        add_schedule: "Add Schedule",
        add_time: "Add Time",
        select_groups: "Select Groups",
        no_groups_selected: "No groups selected",
        no_times_set: "No times set",
        delete_schedule_confirm: "Delete entire schedule?",

        // Excluded Members Editor
        search_placeholder: "Search by name or number...",
        add_member: "Add",
        phone_number: "Phone Number",
        custom_name: "Custom Name",
        remove_member: "Remove Member",
        sync: "Sync",
        remove_member_confirm: "Remove this member?",
        no_members_found: "No members found. Add one!",
        
        // Simple List / Single Input
        from_whatsapp: "From WhatsApp",
        or_type_manual: "Or type manually...",
        add: "Add",
        select_group: "Select Group",
        
        // Modal
        loading_groups: "Loading groups...",
        all_groups_wildcard: "* (All Groups)",
        failed_load_groups: "Failed to load groups",

        // File Descriptions
        desc_excluded: "Manage excluded members list.",
        desc_schedules: "Configure broadcast timings.",
        desc_groups: "Define broadcast target groups.",
        desc_generic: "Edit file content.",
        type_structured: "Structured Data",
        type_text: "Plain Text"
    },
    ar: {
        // Sidebar
        menu_main: "الرئيسية",
        dashboard: "لوحة التحكم",
        settings: "الإعدادات",
        menu_broadcast: "النشر",
        schedules: "الجداول الزمنية",
        target_groups: "المجموعات المستهدفة",
        message_content: "محتوى الرسالة",
        menu_migration: "نقل الأعضاء",
        source_groups: "المجموعات المصدر",
        destination_group: "المجموعة الهدف",
        excluded_members: "الأعضاء المستبعدين",
        toggle_theme: "تغيير المظهر",
        
        // Dashboard
        dashboard_title: "لوحة التحكم",
        dashboard_desc: "نظرة عامة على حالة ونشاط بوت الواتساب.",
        connection_status: "حالة الاتصال",
        system_online: "النظام متصل",
        bot_running: "البوت متصل بالواتساب ويعمل بشكل طبيعي.",
        scan_qr: "مسح رمز الاستجابة السريعة",
        qr_instruction: "افتح واتساب > الأجهزة المرتبطة > ربط جهاز",
        waiting_qr: "بانتظار الرمز...",
        system_logs: "سجلات النظام",
        clear_logs: "مسح",
        connected: "متصل",
        disconnected: "غير متصل",

        // Settings
        settings_title: "إعدادات النظام",
        settings_desc: "تكوين السلوك الأساسي لبوت الواتساب.",
        features: "الميزات",
        enable_broadcasts: "تفعيل النشر",
        broadcast_desc: "السماح للبوت بإرسال الرسائل المجدولة.",
        enable_migration: "تفعيل نقل الأعضاء",
        migration_desc: "السماح بإضافة أعضاء من المصدر إلى الهدف.",
        headless_mode: "وضع الخلفية (Headless)",
        headless_desc: "تشغيل كروم في الخلفية (يتطلب إعادة تشغيل).",
        advanced_config: "إعدادات متقدمة",
        migration_schedule: "جدول النقل (Cron)",
        max_daily: "الحد الأقصى للإضافات اليومية",
        timezone: "المنطقة الزمنية",
        timezone_desc: "ضبط الوقت المحلي للجداول الزمنية.",
        save_settings: "حفظ الإعدادات",

        // Migration Schedule Presets
        every_hour: "كل ساعة",
        every_6_hours: "كل 6 ساعات",
        every_12_hours: "كل 12 ساعة",
        daily_midnight: "يومياً عند منتصف الليل",
        custom_schedule: "مخصص (Cron Expression)",

        // Editors Generic
        file_editor: "محرر الملفات",
        editor_desc: "إدارة إعدادات البوت، قوائم النشر، والأعضاء المستبعدين.",
        toggle_view: "تبديل العرض",
        text_mode: "الوضع النصي",
        visual_mode: "الوضع المرئي",
        save_changes: "حفظ التغييرات",
        saved: "تم الحفظ",
        saving: "جاري الحفظ...",
        error: "خطأ",

        // Schedules Editor
        schedule_name: "اسم الجدول",
        broadcast_times: "أوقات النشر",
        target_groups_label: "المجموعات المستهدفة",
        add_schedule: "إضافة جدول",
        add_time: "إضافة وقت",
        select_groups: "تحديد المجموعات",
        no_groups_selected: "لم يتم تحديد مجموعات",
        no_times_set: "لم يتم تحديد أوقات",
        delete_schedule_confirm: "حذف الجدول بالكامل؟",

        // Excluded Members Editor
        search_placeholder: "بحث بالاسم أو الرقم...",
        add_member: "إضافة",
        phone_number: "رقم الهاتف",
        custom_name: "اسم مخصص",
        remove_member: "حذف العضو",
        sync: "تحديث",
        remove_member_confirm: "حذف هذا العضو؟",
        no_members_found: "لا يوجد أعضاء. أضف واحداً!",

        // Simple List / Single Input
        from_whatsapp: "من واتساب",
        or_type_manual: "أو اكتب يدوياً...",
        add: "إضافة",
        select_group: "اختر مجموعة",

        // Modal
        loading_groups: "جاري تحميل المجموعات...",
        all_groups_wildcard: "* (كل المجموعات)",
        failed_load_groups: "فشل تحميل المجموعات",

        // File Descriptions
        desc_excluded: "إدارة قائمة الأعضاء المستبعدين.",
        desc_schedules: "تكوين أوقات النشر.",
        desc_groups: "تحديد المجموعات المستهدفة للنشر.",
        desc_generic: "تعديل محتوى الملف.",
        type_structured: "بيانات مهيكلة",
        type_text: "نص عادي"
    }
};

const langToggle = $('lang-toggle');
const mobLangToggle = $('mobile-lang-toggle');
let currentLang = localStorage.getItem('lang') || 'en';

window.t = (key) => TRANSLATIONS[currentLang][key] || key;

function setLanguage(lang) {
    // Set Cookie for SSR
    document.cookie = `lang=${lang}; path=/; max-age=31536000`; // 1 year
    
    // Reload to apply SSR translations
    window.location.reload();
}

if(langToggle) langToggle.onclick = () => setLanguage(currentLang === 'en' ? 'ar' : 'en');
if(mobLangToggle) mobLangToggle.onclick = () => setLanguage(currentLang === 'en' ? 'ar' : 'en');

// Note: Initial text update is now handled by SSR, so we don't need to manually update DOM on load, 
// but we keep the client-side t() function for dynamic elements.

// --- DASHBOARD ---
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

// --- MODAL ---
const modal = $('group-modal');
const backdrop = $('modal-backdrop');
const panel = $('modal-panel');
const modalList = $('modal-list');
let modalCallback = null;

function toggleModal(show) {
    if(!modal) return;
    if (show) {
        modal.classList.remove('hidden');
        setTimeout(() => {
            backdrop.classList.remove('opacity-0', 'pointer-events-none');
            panel.classList.remove('opacity-0', 'translate-y-4', 'sm:translate-y-0', 'sm:scale-95', 'pointer-events-none');
        }, 10);
    } else {
        backdrop.classList.add('opacity-0', 'pointer-events-none');
        panel.classList.add('opacity-0', 'translate-y-4', 'sm:translate-y-0', 'sm:scale-95', 'pointer-events-none');
        setTimeout(() => modal.classList.add('hidden'), 300);
    }
}

$('modal-close')?.addEventListener('click', () => toggleModal(false));
$('modal-search')?.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    modalList.querySelectorAll('button').forEach(btn => {
        const txt = btn.textContent.toLowerCase();
        btn.style.display = txt.includes(term) ? 'block' : 'none';
    });
});

window.openGroupSelector = async (callback) => {
    modalCallback = callback;
    modalList.innerHTML = `<div class="text-center text-gray-500 py-4 text-sm">${t('loading_groups')}</div>`;
    toggleModal(true);

    try {
        const res = await fetch('/api/whatsapp-groups');
        const groups = await res.json();
        
        modalList.innerHTML = '';
        
        const allBtn = create(`<button class="w-full text-left px-4 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-primary font-bold text-sm transition-colors mb-1">${t('all_groups_wildcard')}</button>`);
        allBtn.onclick = () => { modalCallback('*'); toggleModal(false); };
        modalList.appendChild(allBtn);

        groups.forEach(g => {
            const btn = create(`<button class="w-full text-left px-4 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 text-sm transition-colors truncate">${g.name}</button>`);
            btn.onclick = () => { modalCallback(g.name); toggleModal(false); };
            modalList.appendChild(btn);
        });
    } catch (e) {
        modalList.innerHTML = `<div class="text-red-500 text-center text-sm">${t('failed_load_groups')}</div>`;
    }
};


// --- RENDERERS (Defined before init) ---

// 1. Excluded Members
function renderExcluded(members) {
    const visualContainer = $('visual-editor');
    if(!visualContainer) return;
    visualContainer.innerHTML = ''; // Clear loading state

    const wrapper = create(`<div class="space-y-4"></div>`);
    const header = create(`
        <div class="flex gap-2 sticky top-0 bg-gray-50 dark:bg-dark-bg z-10 py-2">
            <div class="relative flex-1">
                <i class="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                <input type="text" id="member-search" class="w-full pl-10 rtl:pr-10 rtl:pl-4 pr-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-dark-card text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="${t('search_placeholder')}">
            </div>
            <button class="bg-primary text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2 text-sm font-medium whitespace-nowrap" id="add-member-btn">
                <i class="ri-user-add-line"></i> <span class="hidden sm:inline">${t('add_member')}</span>
            </button>
        </div>
    `);
    wrapper.appendChild(header);

    const listContainer = create(`<div class="space-y-2"></div>`);
    wrapper.appendChild(listContainer);
    visualContainer.appendChild(wrapper);

    function renderItems(filter = '') {
        listContainer.innerHTML = '';
        members.forEach((mem, idx) => {
            const displayName = mem.name || mem.number || 'Unknown';
            const searchStr = (mem.name + mem.number).toLowerCase();
            
            if (filter && !searchStr.includes(filter.toLowerCase())) return;

            const item = create(`
                <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden shadow-sm transition-all">
                    <div class="p-3 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" onclick="this.nextElementSibling.classList.toggle('hidden')">
                        <div class="flex items-center gap-3 overflow-hidden">
                            <div class="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary flex-shrink-0">
                                <i class="ri-user-line"></i>
                            </div>
                            <div class="truncate">
                                <h4 class="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">${displayName}</h4>
                                <p class="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">${mem.number || 'No Number'}</p>
                            </div>
                        </div>
                        <i class="ri-arrow-down-s-line text-gray-400"></i>
                    </div>
                    <div class="hidden p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-slate-800/20">
                        <div class="space-y-3">
                            <div>
                                <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('phone_number')}</label>
                                <div class="flex gap-2">
                                    <input type="text" class="flex-1 bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-num" value="${mem.number || ''}">
                                    <button class="fetch-btn px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 text-xs font-medium" title="${t('sync')}">
                                        <i class="ri-refresh-line"></i> ${t('sync')}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('custom_name')}</label>
                                <input type="text" class="w-full bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-name" value="${mem.name || ''}">
                            </div>
                            <div class="pt-2 flex justify-end">
                                <button class="text-red-500 hover:text-red-600 text-sm flex items-center gap-1 del-btn">
                                    <i class="ri-delete-bin-line"></i> ${t('remove_member')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `);

            const numInput = item.querySelector('.member-num');
            const nameInput = item.querySelector('.member-name');
            numInput.oninput = (e) => mem.number = e.target.value;
            nameInput.oninput = (e) => mem.name = e.target.value;
            
            item.querySelector('.del-btn').onclick = () => {
                if(confirm(t('remove_member_confirm'))) {
                    members.splice(idx, 1);
                    renderItems(filter);
                }
            };

            item.querySelector('.fetch-btn').onclick = async function() {
                const btn = this;
                const originalHTML = btn.innerHTML;
                btn.innerHTML = '<i class="ri-loader-4-line animate-spin"></i>';
                btn.disabled = true;
                try {
                    const res = await fetch(`/api/member-info/${mem.number}`);
                    const info = await res.json();
                    if (info.name) {
                        mem.name = info.name;
                        nameInput.value = info.name;
                        item.querySelector('h4').textContent = info.name;
                    } else alert("No name found on WhatsApp.");
                } catch (e) { alert("Fetch failed"); } 
                finally {
                    btn.innerHTML = originalHTML;
                    btn.disabled = false;
                }
            };
            listContainer.appendChild(item);
        });
        if (members.length === 0) listContainer.innerHTML = `<div class="text-center text-gray-400 py-8">${t('no_members_found')}</div>`;
    }

    header.querySelector('#add-member-btn').onclick = () => {
        members.unshift({ number: '', name: '' });
        renderItems();
        setTimeout(() => listContainer.firstElementChild.querySelector('.hidden').classList.remove('hidden'), 50);
    };
    header.querySelector('#member-search').oninput = (e) => renderItems(e.target.value);
    renderItems();
}

// 2. Schedules
function renderSchedules(schedules) {
    const visualContainer = $('visual-editor');
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const parseCron = (str) => {
        const match = str.trim().match(/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/);
        if (match) return { type: 'time', value: `${String(match[2]).padStart(2, '0')}:${String(match[1]).padStart(2, '0')}` };
        return { type: 'raw', value: str };
    };
    const toCron = (timeStr) => {
        const [h, m] = timeStr.split(':').map(Number);
        return `${m} ${h} * * *`;
    };

    const addBtn = create(`<button class="w-full py-3 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2 font-medium mb-4"><i class="ri-add-line"></i> ${t('add_schedule')}</button>`);
    addBtn.onclick = () => { schedules.push({ name: "New Schedule", cron: ["08:00 * * *"], groups: [] }); renderSchedules(schedules); };
    visualContainer.appendChild(addBtn);

    schedules.forEach((sch, idx) => {
        const item = create(`
            <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl p-5 mb-4 shadow-sm relative group transition-all hover:shadow-md">
                <button class="absolute top-4 right-4 rtl:left-4 rtl:right-auto text-gray-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 del-btn"><i class="ri-delete-bin-line text-lg"></i></button>
                
                <div class="mb-5">
                    <label class="block text-xs font-bold text-gray-500 uppercase mb-1.5 tracking-wider">${t('schedule_name')}</label>
                    <div class="relative">
                        <i class="ri-calendar-event-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                        <input type="text" class="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg pl-10 rtl:pr-10 rtl:pl-4 pr-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all sch-name" value="${sch.name || ''}">
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('broadcast_times')}</label>
                        <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 space-y-2 max-h-60 overflow-y-auto times-list"></div>
                        <button class="mt-2 w-full py-2 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-xs font-medium text-gray-500 hover:text-primary hover:border-primary transition-colors add-time-btn">
                            <i class="ri-time-line"></i> ${t('add_time')}
                        </button>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('target_groups_label')}</label>
                        <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 min-h-[140px] flex flex-col">
                            <div class="flex-1 flex flex-col justify-start grp-container"></div>
                            <button class="mt-2 text-xs font-medium text-primary hover:bg-blue-50 dark:hover:bg-blue-900/20 py-1.5 rounded-lg transition-colors add-grp-btn text-center border border-transparent hover:border-blue-200 dark:hover:border-blue-800">
                                <i class="ri-group-line mr-1"></i> ${t('select_groups')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `);

        item.querySelector('.sch-name').oninput = (e) => sch.name = e.target.value;
        item.querySelector('.del-btn').onclick = () => { if(confirm(t('delete_schedule_confirm'))) { schedules.splice(idx, 1); renderSchedules(schedules); } };

        // Times
        const timesListEl = item.querySelector('.times-list');
        const renderTimes = () => {
            timesListEl.innerHTML = '';
            (sch.cron||[]).forEach((cronStr, cIdx) => {
                const parsed = parseCron(cronStr);
                const row = create(`
                    <div class="flex items-center gap-2 group/time">
                        ${parsed.type === 'time' ? 
                            `<div class="relative flex-1"><input type="time" class="w-full bg-white dark:bg-dark-card border border-gray-200 dark:border-gray-600 rounded px-2 py-1.5 text-sm outline-none focus:border-primary time-inp" value="${parsed.value}"></div>` : 
                            `<input type="text" class="flex-1 bg-white dark:bg-dark-card border border-amber-200 dark:border-amber-900/50 text-amber-600 dark:text-amber-500 rounded px-2 py-1.5 text-xs font-mono outline-none focus:border-amber-500 raw-inp" value="${parsed.value}">`
                        }
                        <button class="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-gray-200 dark:hover:bg-slate-700 rounded transition-colors del-time-btn"><i class="ri-close-line"></i></button>
                    </div>
                `);
                if (parsed.type === 'time') row.querySelector('.time-inp').onchange = (e) => sch.cron[cIdx] = toCron(e.target.value);
                else row.querySelector('.raw-inp').onchange = (e) => sch.cron[cIdx] = e.target.value;
                row.querySelector('.del-time-btn').onclick = () => { sch.cron.splice(cIdx, 1); renderTimes(); };
                timesListEl.appendChild(row);
            });
            if (!sch.cron || sch.cron.length === 0) timesListEl.innerHTML = `<div class="text-center text-gray-400 text-xs py-2 italic">${t('no_times_set')}</div>`;
        };
        renderTimes();
        item.querySelector('.add-time-btn').onclick = () => { sch.cron = sch.cron || []; sch.cron.push("0 12 * * *"); renderTimes(); };

        // Groups
        const tagContainer = item.querySelector('.grp-container');
        const renderTags = () => {
            if(!sch.groups || sch.groups.length === 0) {
                tagContainer.innerHTML = `<div class="text-center text-gray-400 text-xs py-4 italic">${t('no_groups_selected')}</div>`;
                return;
            }
            tagContainer.innerHTML = `<div class="flex flex-wrap gap-1.5">${sch.groups.map((g, gi) => `
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium rounded-md border border-blue-100 dark:border-blue-800/30">
                    ${g} <i class="ri-close-line cursor-pointer hover:text-red-500 transition-colors" data-idx="${gi}"></i>
                </span>
            `).join('')}</div>`;
            tagContainer.querySelectorAll('.ri-close-line').forEach(el => {
                el.onclick = () => { sch.groups.splice(el.dataset.idx, 1); renderSchedules(schedules); };
            });
        };
        renderTags();
        item.querySelector('.add-grp-btn').onclick = () => window.openGroupSelector(g => { if(!sch.groups) sch.groups = []; if(!sch.groups.includes(g)) { sch.groups.push(g); renderSchedules(schedules); } });

        visualContainer.appendChild(item);
    });
}

// 3. Simple List
function renderSimpleList(list, label) {
    const visualContainer = $('visual-editor');
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const wrapper = create(`
        <div>
            <div class="flex gap-2 mb-4">
                <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-select">
                    <i class="ri-whatsapp-line mr-1"></i> ${t('from_whatsapp')}
                </button>
                <div class="flex-1 flex gap-2">
                    <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" placeholder="${t('or_type_manual')}" id="inp-manual">
                    <button class="px-4 py-2 bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-600 text-sm font-medium" id="btn-add">${t('add')}</button>
                </div>
            </div>
            <div class="flex flex-wrap gap-2" id="tags-area"></div>
        </div>
    `);
    visualContainer.appendChild(wrapper);

    const area = wrapper.querySelector('#tags-area');
    const input = wrapper.querySelector('#inp-manual');
    const render = () => {
        area.innerHTML = list.map((item, i) => `
            <div class="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-dark-card border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm text-sm text-gray-700 dark:text-gray-200">
                <span>${item}</span>
                <button class="text-gray-400 hover:text-red-500 transition-colors" data-idx="${i}"><i class="ri-close-line"></i></button>
            </div>
        `).join('');
        area.querySelectorAll('button').forEach(b => {
            b.onclick = () => { list.splice(b.dataset.idx, 1); render(); };
        });
    };
    render();

    wrapper.querySelector('#btn-select').onclick = () => window.openGroupSelector(g => { if(!list.includes(g)) { list.push(g); render(); } });
    wrapper.querySelector('#btn-add').onclick = () => { const v = input.value.trim(); if(v && !list.includes(v)) { list.push(v); input.value=''; render(); } };
}

// 4. Single Input
function renderSingleInput(list, label) {
    const visualContainer = $('visual-editor');
    if(!visualContainer) return;
    visualContainer.innerHTML = '';

    const val = list[0] || '';
    const wrapper = create(`
        <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">${t('target_groups_label')}</label>
            <div class="flex gap-2">
                <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-sel">${t('select_group')}</button>
                <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" value="${val}" id="inp-single">
            </div>
        </div>
    `);
    visualContainer.appendChild(wrapper);
    const inp = wrapper.querySelector('#inp-single');
    inp.oninput = (e) => currentData = [e.target.value];
    wrapper.querySelector('#btn-sel').onclick = () => window.openGroupSelector(g => { inp.value = g; currentData = [g]; });
}

function renderVisual(data) {
    const visualContainer = $('visual-editor');
    if(!visualContainer) return;
    
    // We get filename from global config
    const { filename } = window.EDITOR_CONFIG;
    
    if (filename === 'schedules.json') renderSchedules(data);
    else if (filename === 'excluded_members.json') renderExcluded(data);
    else if (filename === 'groups.txt' || filename === 'source_groups.txt') renderSimpleList(data, "Group Name");
    else if (filename === 'target_group.txt') renderSingleInput(data, "Target Group");
}


// --- EDITOR INIT ---
let currentData = null;

if (window.EDITOR_CONFIG) {
    const { filename, isJson, initialContent } = window.EDITOR_CONFIG;
    const forceVisual = window.FORCE_VISUAL === true;
    
    const textarea = $('file-content');
    const visualContainer = $('visual-editor');
    const toggleBtn = $('visual-toggle-btn');
    const saveBtn = $('save-btn');

    let isVisualMode = false;

    function syncToVisual() {
        try {
            const text = textarea.value;
            currentData = isJson ? JSON.parse(text) : text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
            renderVisual(currentData);
            return true;
        } catch (e) { return false; }
    }

    function syncToText() {
        if (!currentData && !forceVisual) return; 
        if (isJson) {
            textarea.value = JSON.stringify(currentData || [], null, 2);
        } else {
            const dataToSave = Array.isArray(currentData) ? currentData : [currentData];
            textarea.value = dataToSave.join('\n');
        }
    }

    function toggleVisualMode() {
        isVisualMode = !isVisualMode;
        if (isVisualMode) {
            if (syncToVisual()) {
                textarea.classList.add('hidden');
                visualContainer.classList.remove('hidden');
                toggleBtn.innerHTML = `<i class="ri-code-line"></i><span>${t('text_mode')}</span>`;
            } else {
                alert("Invalid content.");
                isVisualMode = false;
            }
        } else {
            syncToText();
            textarea.classList.remove('hidden');
            visualContainer.classList.add('hidden');
            toggleBtn.innerHTML = `<i class="ri-layout-masonry-line"></i><span>${t('visual_mode')}</span>`;
        }
    }

    // Initialize
    if (forceVisual) {
        // Init Visual Mode immediately
        isVisualMode = true;
        if(textarea) textarea.classList.add('hidden');
        if(visualContainer) visualContainer.classList.remove('hidden');
        if(toggleBtn) toggleBtn.classList.add('hidden'); 
        
        try {
            if (isJson) currentData = JSON.parse(initialContent);
            else currentData = initialContent.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        } catch (e) { currentData = []; }
        
        renderVisual(currentData);

    } else {
        // Legacy Mode
        const supportsVisual = filename.endsWith('.json') || ['groups.txt', 'source_groups.txt', 'target_group.txt'].includes(filename);
        if (supportsVisual && toggleBtn) {
            toggleBtn.classList.remove('hidden');
            toggleBtn.classList.add('inline-flex');
            toggleBtn.onclick = toggleVisualMode;
        }
    }

    // Save
    if(saveBtn) {
        saveBtn.onclick = async () => {
            if (isVisualMode) syncToText();
            const content = textarea.value;
            const originalHtml = saveBtn.innerHTML;
            
            saveBtn.disabled = true;
            saveBtn.innerHTML = `<i class="ri-loader-4-line animate-spin"></i> ${t('saving')}`;

            try {
                const res = await fetch(`/api/files/${filename}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content })
                });
                const data = await res.json();
                
                if (data.success) {
                    saveBtn.classList.remove('bg-primary', 'hover:bg-blue-600');
                    saveBtn.classList.add('bg-green-600', 'hover:bg-green-700');
                    saveBtn.innerHTML = `<i class="ri-check-line"></i> ${t('saved')}`;
                    setTimeout(() => {
                        saveBtn.classList.add('bg-primary', 'hover:bg-blue-600');
                        saveBtn.classList.remove('bg-green-600', 'hover:bg-green-700');
                        saveBtn.innerHTML = originalHtml;
                        saveBtn.disabled = false;
                    }, 2000);
                } else throw new Error(data.error);
            } catch (e) {
                alert("Error: " + e.message);
                saveBtn.disabled = false;
                saveBtn.innerHTML = originalHtml;
            }
        };
    }
}

    // --- RENDERERS ---

    // 1. Excluded Members
    function renderExcluded(members) {
        const wrapper = create(`<div class="space-y-4"></div>`);
        const header = create(`
            <div class="flex gap-2 sticky top-0 bg-gray-50 dark:bg-dark-bg z-10 py-2">
                <div class="relative flex-1">
                    <i class="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                    <input type="text" id="member-search" class="w-full pl-10 rtl:pr-10 rtl:pl-4 pr-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-dark-card text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="${t('search_placeholder')}">
                </div>
                <button class="bg-primary text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2 text-sm font-medium whitespace-nowrap" id="add-member-btn">
                    <i class="ri-user-add-line"></i> <span class="hidden sm:inline">${t('add_member')}</span>
                </button>
            </div>
        `);
        wrapper.appendChild(header);

        const listContainer = create(`<div class="space-y-2"></div>`);
        wrapper.appendChild(listContainer);
        visualContainer.appendChild(wrapper);

        function renderItems(filter = '') {
            listContainer.innerHTML = '';
            members.forEach((mem, idx) => {
                const displayName = mem.name || mem.number || 'Unknown';
                const searchStr = (mem.name + mem.number).toLowerCase();
                
                if (filter && !searchStr.includes(filter.toLowerCase())) return;

                const item = create(`
                    <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden shadow-sm transition-all">
                        <div class="p-3 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors" onclick="this.nextElementSibling.classList.toggle('hidden')">
                            <div class="flex items-center gap-3 overflow-hidden">
                                <div class="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary flex-shrink-0">
                                    <i class="ri-user-line"></i>
                                </div>
                                <div class="truncate">
                                    <h4 class="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">${displayName}</h4>
                                    <p class="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">${mem.number || 'No Number'}</p>
                                </div>
                            </div>
                            <i class="ri-arrow-down-s-line text-gray-400"></i>
                        </div>
                        <div class="hidden p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-slate-800/20">
                            <div class="space-y-3">
                                <div>
                                    <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('phone_number')}</label>
                                    <div class="flex gap-2">
                                        <input type="text" class="flex-1 bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-num" value="${mem.number || ''}">
                                        <button class="fetch-btn px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 text-xs font-medium" title="${t('sync')}">
                                            <i class="ri-refresh-line"></i> ${t('sync')}
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label class="block text-xs font-medium text-gray-500 uppercase mb-1">${t('custom_name')}</label>
                                    <input type="text" class="w-full bg-white dark:bg-dark-bg border border-gray-300 dark:border-gray-600 rounded px-3 py-1.5 text-sm focus:border-primary outline-none member-name" value="${mem.name || ''}">
                                </div>
                                <div class="pt-2 flex justify-end">
                                    <button class="text-red-500 hover:text-red-600 text-sm flex items-center gap-1 del-btn">
                                        <i class="ri-delete-bin-line"></i> ${t('remove_member')}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `);

                const numInput = item.querySelector('.member-num');
                const nameInput = item.querySelector('.member-name');
                numInput.oninput = (e) => mem.number = e.target.value;
                nameInput.oninput = (e) => mem.name = e.target.value;
                
                item.querySelector('.del-btn').onclick = () => {
                    if(confirm(t('remove_member_confirm'))) {
                        members.splice(idx, 1);
                        renderItems(filter);
                    }
                };

                item.querySelector('.fetch-btn').onclick = async function() {
                    const btn = this;
                    const originalHTML = btn.innerHTML;
                    btn.innerHTML = '<i class="ri-loader-4-line animate-spin"></i>';
                    btn.disabled = true;
                    try {
                        const res = await fetch(`/api/member-info/${mem.number}`);
                        const info = await res.json();
                        if (info.name) {
                            mem.name = info.name;
                            nameInput.value = info.name;
                            item.querySelector('h4').textContent = info.name;
                        } else alert("No name found on WhatsApp.");
                    } catch (e) { alert("Fetch failed"); } 
                    finally {
                        btn.innerHTML = originalHTML;
                        btn.disabled = false;
                    }
                };
                listContainer.appendChild(item);
            });
            if (members.length === 0) listContainer.innerHTML = `<div class="text-center text-gray-400 py-8">${t('no_members_found')}</div>`;
        }

        header.querySelector('#add-member-btn').onclick = () => {
            members.unshift({ number: '', name: '' });
            renderItems();
            setTimeout(() => listContainer.firstElementChild.querySelector('.hidden').classList.remove('hidden'), 50);
        };
        header.querySelector('#member-search').oninput = (e) => renderItems(e.target.value);
        renderItems();
    }

    // 2. Schedules
    function renderSchedules(schedules) {
        const parseCron = (str) => {
            const match = str.trim().match(/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/);
            if (match) return { type: 'time', value: `${String(match[2]).padStart(2, '0')}:${String(match[1]).padStart(2, '0')}` };
            return { type: 'raw', value: str };
        };
        const toCron = (timeStr) => {
            const [h, m] = timeStr.split(':').map(Number);
            return `${m} ${h} * * *`;
        };

        const addBtn = create(`<button class="w-full py-3 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2 font-medium mb-4"><i class="ri-add-line"></i> ${t('add_schedule')}</button>`);
        addBtn.onclick = () => { schedules.push({ name: "New Schedule", cron: ["08:00 * * *"], groups: [] }); renderSchedules(schedules); };
        visualContainer.appendChild(addBtn);

        schedules.forEach((sch, idx) => {
            const item = create(`
                <div class="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl p-5 mb-4 shadow-sm relative group transition-all hover:shadow-md">
                    <button class="absolute top-4 right-4 rtl:left-4 rtl:right-auto text-gray-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 del-btn"><i class="ri-delete-bin-line text-lg"></i></button>
                    
                    <div class="mb-5">
                        <label class="block text-xs font-bold text-gray-500 uppercase mb-1.5 tracking-wider">${t('schedule_name')}</label>
                        <div class="relative">
                            <i class="ri-calendar-event-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 rtl:right-3 rtl:left-auto"></i>
                            <input type="text" class="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg pl-10 rtl:pr-10 rtl:pl-4 pr-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all sch-name" value="${sch.name || ''}">
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('broadcast_times')}</label>
                            <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 space-y-2 max-h-60 overflow-y-auto times-list"></div>
                            <button class="mt-2 w-full py-2 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-xs font-medium text-gray-500 hover:text-primary hover:border-primary transition-colors add-time-btn">
                                <i class="ri-time-line"></i> ${t('add_time')}
                            </button>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">${t('target_groups_label')}</label>
                            <div class="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-gray-700 rounded-lg p-3 min-h-[140px] flex flex-col">
                                <div class="flex-1 flex flex-col justify-start grp-container"></div>
                                <button class="mt-2 text-xs font-medium text-primary hover:bg-blue-50 dark:hover:bg-blue-900/20 py-1.5 rounded-lg transition-colors add-grp-btn text-center border border-transparent hover:border-blue-200 dark:hover:border-blue-800">
                                    <i class="ri-group-line mr-1"></i> ${t('select_groups')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `);

            item.querySelector('.sch-name').oninput = (e) => sch.name = e.target.value;
            item.querySelector('.del-btn').onclick = () => { if(confirm(t('delete_schedule_confirm'))) { schedules.splice(idx, 1); renderSchedules(schedules); } };

            // Times
            const timesListEl = item.querySelector('.times-list');
            const renderTimes = () => {
                timesListEl.innerHTML = '';
                (sch.cron||[]).forEach((cronStr, cIdx) => {
                    const parsed = parseCron(cronStr);
                    const row = create(`
                        <div class="flex items-center gap-2 group/time">
                            ${parsed.type === 'time' ? 
                                `<div class="relative flex-1"><input type="time" class="w-full bg-white dark:bg-dark-card border border-gray-200 dark:border-gray-600 rounded px-2 py-1.5 text-sm outline-none focus:border-primary time-inp" value="${parsed.value}"></div>` : 
                                `<input type="text" class="flex-1 bg-white dark:bg-dark-card border border-amber-200 dark:border-amber-900/50 text-amber-600 dark:text-amber-500 rounded px-2 py-1.5 text-xs font-mono outline-none focus:border-amber-500 raw-inp" value="${parsed.value}">`
                            }
                            <button class="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-gray-200 dark:hover:bg-slate-700 rounded transition-colors del-time-btn"><i class="ri-close-line"></i></button>
                        </div>
                    `);
                    if (parsed.type === 'time') row.querySelector('.time-inp').onchange = (e) => sch.cron[cIdx] = toCron(e.target.value);
                    else row.querySelector('.raw-inp').onchange = (e) => sch.cron[cIdx] = e.target.value;
                    row.querySelector('.del-time-btn').onclick = () => { sch.cron.splice(cIdx, 1); renderTimes(); };
                    timesListEl.appendChild(row);
                });
                if (!sch.cron || sch.cron.length === 0) timesListEl.innerHTML = `<div class="text-center text-gray-400 text-xs py-2 italic">${t('no_times_set')}</div>`;
            };
            renderTimes();
            item.querySelector('.add-time-btn').onclick = () => { sch.cron = sch.cron || []; sch.cron.push("0 12 * * *"); renderTimes(); };

            // Groups
            const tagContainer = item.querySelector('.grp-container');
            const renderTags = () => {
                if(!sch.groups || sch.groups.length === 0) {
                    tagContainer.innerHTML = `<div class="text-center text-gray-400 text-xs py-4 italic">${t('no_groups_selected')}</div>`;
                    return;
                }
                tagContainer.innerHTML = `<div class="flex flex-wrap gap-1.5">${sch.groups.map((g, gi) => `
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium rounded-md border border-blue-100 dark:border-blue-800/30">
                        ${g} <i class="ri-close-line cursor-pointer hover:text-red-500 transition-colors" data-idx="${gi}"></i>
                    </span>
                `).join('')}</div>`;
                tagContainer.querySelectorAll('.ri-close-line').forEach(el => {
                    el.onclick = () => { sch.groups.splice(el.dataset.idx, 1); renderSchedules(schedules); };
                });
            };
            renderTags();
            item.querySelector('.add-grp-btn').onclick = () => window.openGroupSelector(g => { if(!sch.groups) sch.groups = []; if(!sch.groups.includes(g)) { sch.groups.push(g); renderSchedules(schedules); } });

            visualContainer.appendChild(item);
        });
    }

    // 3. Simple List
    function renderSimpleList(list, label) {
        const wrapper = create(`
            <div>
                <div class="flex gap-2 mb-4">
                    <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-select">
                        <i class="ri-whatsapp-line mr-1"></i> ${t('from_whatsapp')}
                    </button>
                    <div class="flex-1 flex gap-2">
                        <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" placeholder="${t('or_type_manual')}" id="inp-manual">
                        <button class="px-4 py-2 bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-600 text-sm font-medium" id="btn-add">${t('add')}</button>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2" id="tags-area"></div>
            </div>
        `);
        visualContainer.appendChild(wrapper);

        const area = wrapper.querySelector('#tags-area');
        const input = wrapper.querySelector('#inp-manual');
        const render = () => {
            area.innerHTML = list.map((item, i) => `
                <div class="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-dark-card border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm text-sm text-gray-700 dark:text-gray-200">
                    <span>${item}</span>
                    <button class="text-gray-400 hover:text-red-500 transition-colors" data-idx="${i}"><i class="ri-close-line"></i></button>
                </div>
            `).join('');
            area.querySelectorAll('button').forEach(b => {
                b.onclick = () => { list.splice(b.dataset.idx, 1); render(); };
            });
        };
        render();

        wrapper.querySelector('#btn-select').onclick = () => window.openGroupSelector(g => { if(!list.includes(g)) { list.push(g); render(); } });
        wrapper.querySelector('#btn-add').onclick = () => { const v = input.value.trim(); if(v && !list.includes(v)) { list.push(v); input.value=''; render(); } };
    }

    // 4. Single Input
    function renderSingleInput(list, label) {
        const val = list[0] || '';
        const wrapper = create(`
            <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">${t('target_groups_label')}</label>
                <div class="flex gap-2">
                    <button class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 text-sm font-medium shadow-sm transition-colors" id="btn-sel">${t('select_group')}</button>
                    <input type="text" class="flex-1 bg-white dark:bg-dark-card border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary" value="${val}" id="inp-single">
                </div>
            </div>
        `);
        visualContainer.appendChild(wrapper);
        const inp = wrapper.querySelector('#inp-single');
        inp.oninput = (e) => currentData = [e.target.value];
        wrapper.querySelector('#btn-sel').onclick = () => window.openGroupSelector(g => { inp.value = g; currentData = [g]; });
    }
