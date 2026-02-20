const translations = {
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
        migration_history: "Migration History",
        toggle_theme: "Toggle Theme",
        restart_bot: "Restart Bot",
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
        export_members: "Export All Members",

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
        enable_dm_refresh: "Enable DM Refresh",
        dm_refresh_desc: "Allow users to refresh numbers via Direct Messages.",
        advanced_config: "Advanced Config",
        migration_schedule: "Migration Schedule",
        max_daily: "Max Daily Additions",
        timezone: "Timezone",
        timezone_desc: "Set the local time for cron schedules.",
        ignore_first_n: "Ignore First N Members",
        ignore_first_n_desc: "Skip the first N members of each source group (admins/known contacts).",
        migration_equal_dist_desc: "Members are automatically distributed equally across the remaining scheduled runs of the day.",
        save_settings: "Save Settings",
        auto_backup: "Auto-Backup",
        backup_schedule: "Backup Schedule",
        backup_number: "Backup Destination Number",
        trigger_backup: "Trigger Backup Now",
        
        // Migration Schedule Presets
        every_hour: "Every Hour",
        every_6_hours: "Every 6 Hours",
        every_12_hours: "Every 12 Hours",
        daily_midnight: "Daily at Midnight",
        custom_schedule: "Custom (Cron Expression)",

        // Editors
        file_editor: "File Editor",
        editor_desc: "Manage bot configurations, broadcasts, and excluded members.",
        save_changes: "Save Changes",
        saved: "Saved",
        saving: "Saving...",
        error: "Error",
        
        // Specific Pages
        manage_schedules: "Manage Schedules",
        manage_schedules_desc: "Set up automated broadcast times and their target groups.",
        manage_groups: "Manage Groups",
        manage_groups_desc: "Edit the list of WhatsApp groups.",
        manage_target_group: "Target Group",
        manage_target_group_desc: "Select the single destination group for member migration.",
        manage_excluded: "Excluded Members",
        manage_excluded_desc: "Prevent specific users from being migrated.",
        migration_history_desc: "View history of all members added to target groups.",
        no_history_found: "No migration history found.",
        history_member: "Member",
        history_date: "Added On",
        clear_history: "Clear History",
        edit_message: "Edit Message",
        edit_message_desc: "Content to be sent during broadcasts.",

        // Actions / Labels
        add_schedule: "Add Schedule",
        add_time: "Add Time",
        select_groups: "Select Groups",
        schedule_name: "Schedule Name",
        broadcast_times: "Broadcast Times",
        target_groups_label: "Target Groups",
        no_times_set: "No times set",
        no_groups_selected: "No groups selected",
        delete_confirm: "Are you sure?",
        
        add_member: "Add Member",
        search_placeholder: "Search...",
        phone_number: "Phone Number",
        custom_name: "Custom Name",
        sync: "Sync",
        remove: "Remove",
        no_members: "No members found.",
        
        from_whatsapp: "From WhatsApp",
        add_manual: "Add Manually",
        add: "Add",
        select_group: "Select Group",
        current_selection: "Current Selection",
        no_selection: "No group selected",

        // Modal
        loading_groups: "Loading groups...",
        all_groups_wildcard: "* (All Groups)",
        failed_load_groups: "Failed to load groups",
        create_bot_btn: "Create New Bot",
        manage_users: "Manage Users",
        admin_users_title: "User Management",
        admin_users_desc: "Manage system access and users",
        add_user_btn: "Add New User",
        edit_user_title: "Edit User",
        create_user_title: "Create User",
        role: "Role",
        max_bots: "Max Bots",
        created_at: "Created At",
        actions: "Actions",
        edit: "Edit",
        delete: "Delete",
        cancel: "Cancel",
        save: "Save",
        create: "Create",
        update_success: "User updated successfully",
        delete_success: "User deleted",
        delete_confirm_user: "Are you sure you want to delete this user?",
        password_placeholder_edit: "Leave blank to keep current password",

        // No Bot Page
        welcome_user: "Welcome, %s!",
        no_bot_desc: "You haven't selected a bot yet. To get started, please create a new bot.",
        create_first_bot: "Create First Bot",
        select_bot: "Select Bot"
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
        migration_history: "سجل النقل",
        toggle_theme: "تغيير المظهر",
        restart_bot: "إعادة تشغيل البوت",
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
        export_members: "تصدير جميع الأعضاء",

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
        enable_dm_refresh: "تفعيل التحديث في الخاص",
        dm_refresh_desc: "السماح للمستخدمين بتحديث الأرقام عبر الرسائل الخاصة.",
        advanced_config: "إعدادات متقدمة",
        migration_schedule: "جدول النقل",
        max_daily: "الحد الأقصى للإضافات اليومية",
        timezone: "المنطقة الزمنية",
        timezone_desc: "ضبط الوقت المحلي للجداول الزمنية.",
        ignore_first_n: "تجاهل أول N أعضاء",
        ignore_first_n_desc: "تخطي أول N عضو من كل مجموعة مصدر (مثل المشرفين أو جهات الاتصال المعروفة).",
        migration_equal_dist_desc: "يتم توزيع الأعضاء تلقائياً بالتساوي على فترات التشغيل المتبقية اليوم.",
        save_settings: "حفظ الإعدادات",
        auto_backup: "النسخ الاحتياطي التلقائي",
        backup_schedule: "جدول النسخ الاحتياطي",
        backup_number: "رقم استقبال النسخة",
        trigger_backup: "بدء النسخ الآن",

        // Migration Schedule Presets
        every_hour: "كل ساعة",
        every_6_hours: "كل 6 ساعات",
        every_12_hours: "كل 12 ساعة",
        daily_midnight: "يومياً عند منتصف الليل",
        custom_schedule: "مخصص (Cron Expression)",

        // Editors
        file_editor: "محرر الملفات",
        editor_desc: "إدارة إعدادات البوت، قوائم النشر، والأعضاء المستبعدين.",
        save_changes: "حفظ التغييرات",
        saved: "تم الحفظ",
        saving: "جاري الحفظ...",
        error: "خطأ",
        
        // Specific Pages
        manage_schedules: "إدارة الجداول",
        manage_schedules_desc: "إعداد أوقات النشر الآلي والمجموعات المستهدفة.",
        manage_groups: "إدارة المجموعات",
        manage_groups_desc: "تعديل قائمة مجموعات الواتساب.",
        manage_target_group: "المجموعة الهدف",
        manage_target_group_desc: "تحديد المجموعة الواحدة لاستقبال الأعضاء المنقولين.",
        manage_excluded: "الأعضاء المستبعدين",
        manage_excluded_desc: "منع أعضاء محددين من النقل.",
        migration_history_desc: "عرض سجل جميع الأعضاء الذين تمت إضافتهم للمجموعات المستهدفة.",
        no_history_found: "لا يوجد سجل عمليات نقل.",
        history_member: "العضو",
        history_date: "تاريخ الإضافة",
        clear_history: "مسح السجل",
        edit_message: "تعديل الرسالة",
        edit_message_desc: "المحتوى الذي سيتم إرساله أثناء النشر.",

        // Actions
        add_schedule: "إضافة جدول",
        add_time: "إضافة وقت",
        select_groups: "تحديد المجموعات",
        schedule_name: "اسم الجدول",
        broadcast_times: "أوقات النشر",
        target_groups_label: "المجموعات المستهدفة",
        no_times_set: "لم يتم تحديد أوقات",
        no_groups_selected: "لم يتم تحديد مجموعات",
        delete_confirm: "هل أنت متأكد؟",

        add_member: "إضافة عضو",
        search_placeholder: "بحث...",
        phone_number: "رقم الهاتف",
        custom_name: "اسم مخصص",
        sync: "تحديث",
        remove: "حذف",
        no_members: "لا يوجد أعضاء.",

        from_whatsapp: "من واتساب",
        add_manual: "إضافة يدوية",
        add: "إضافة",
        select_group: "اختر مجموعة",
        current_selection: "الاختيار الحالي",
        no_selection: "لم يتم اختيار مجموعة",

        // Modal
        loading_groups: "جاري تحميل المجموعات...",
        all_groups_wildcard: "* (كل المجموعات)",
        failed_load_groups: "فشل تحميل المجموعات",
        
        // Login / Auth
        login_title: "تسجيل الدخول",
        login_desc: "قم بتسجيل الدخول لإدارة البوتات الخاصة بك",
        username: "اسم المستخدم",
        password: "كلمة المرور",
        sign_in: "دخول",
        dont_have_account: "ليس لديك حساب؟",
        contact_admin: "تواصل مع الإدارة",
        create_bot_btn: "إنشاء بوت جديد",
        manage_users: "إدارة المستخدمين",
        admin_users_title: "إدارة المستخدمين",
        admin_users_desc: "إدارة الوصول والمستخدمين في النظام",
        add_user_btn: "إضافة مستخدم جديد",
        edit_user_title: "تعديل المستخدم",
        create_user_title: "إنشاء مستخدم",
        role: "الدور",
        max_bots: "الحد الأقصى للبوتات",
        created_at: "تاريخ الإنشاء",
        actions: "إجراءات",
        edit: "تعديل",
        delete: "حذف",
        cancel: "إلغاء",
        save: "حفظ",
        create: "إنشاء",
        create: "إنشاء",
        update_success: "تم تحديث المستخدم بنجاح",
        delete_success: "تم حذف المستخدم",
        delete_confirm_user: "هل أنت متأكد من حذف هذا المستخدم؟",
        password_placeholder_edit: "اتركه فارغاً للاحتفاظ بكلمة المرور الحالية",
        
        // No Bot Page
        welcome_user: "مرحباً، %s!",
        no_bot_desc: "لم يتم تحديد أي بوت بعد. للبدء، يرجى إنشاء بوت جديد.",
        create_first_bot: "إنشاء البوت الأول",
        select_bot: "اختر بوت"
    }
};

module.exports = {
    get: (lang, key) => {
        return (translations[lang] && translations[lang][key]) || translations['en'][key] || key;
    },
    middleware: (req, res, next) => {
        let lang = 'en';
        if (req.headers.cookie) {
            const match = req.headers.cookie.match(/lang=([^;]+)/);
            if (match) lang = match[1];
        }
        
        req.lang = lang === 'ar' ? 'ar' : 'en';
        res.locals.lang = req.lang;
        res.locals.dir = req.lang === 'ar' ? 'rtl' : 'ltr';
        res.locals.t = (key) => (translations[req.lang] && translations[req.lang][key]) || translations['en'][key] || key;
        res.locals.version = Date.now();
        next();
    }
};