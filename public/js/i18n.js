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
        restart_system: "Restart System",
        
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
        stats_schedules: "Active Schedules",
        stats_groups: "Target Groups",
        stats_excluded: "Excluded Members",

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
        restart_system: "إعادة تشغيل النظام",
        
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
        stats_schedules: "الجداول النشطة",
        stats_groups: "المجموعات المستهدفة",
        stats_excluded: "الأعضاء المستبعدين",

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

// Helper to get cookie
function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
}

// Init: Prefer Cookie (Server State) > LocalStorage > Default
let currentLang = getCookie('lang') || localStorage.getItem('lang') || 'en';

// Ensure consistency
if (getCookie('lang') !== currentLang) {
    document.cookie = `lang=${currentLang}; path=/; max-age=31536000`;
}

window.t = (key) => TRANSLATIONS[currentLang][key] || key;

function setLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('lang', lang);
    document.cookie = `lang=${lang}; path=/; max-age=31536000`;
    
    // Update direction immediately for visual feedback before reload
    document.body.dir = lang === 'ar' ? 'rtl' : 'ltr';
    
    window.location.reload();
}

if(langToggle) {
    langToggle.onclick = () => setLanguage(currentLang === 'en' ? 'ar' : 'en');
    // langToggle.textContent = currentLang.toUpperCase(); // Removed to preserve icon structure
}
if(mobLangToggle) {
    mobLangToggle.onclick = () => setLanguage(currentLang === 'en' ? 'ar' : 'en');
    mobLangToggle.textContent = currentLang.toUpperCase();
}
