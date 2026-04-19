const RefreshService = require("../models/RefreshService");

async function refreshNumberWithService(bot, phoneNumber, prefix = null) {
    try {
        let query = { botId: bot._mongoId, enabled: true };
        if (prefix) {
            query.prefix = prefix;
        }
        
        bot.log("info", `🔍 Searching for service with query: botId=${bot._mongoId}, prefix="${prefix}"`);
        
        const service = await RefreshService.findOne(query);
        if (!service) {
            bot.log("warn", `❌ No refresh service found for prefix: "${prefix}"`);
            // Debug: show all services for this bot
            const allServices = await RefreshService.find({ botId: bot._mongoId });
            if (allServices.length > 0) {
                bot.log("info", `Available services: ${allServices.map(s => `${s.name}(${s.prefix})`).join(', ')}`);
            } else {
                bot.log("warn", `No services found at all for this bot`);
            }
            return { success: null, message: 'Service not configured' }; // Service not configured
        }

        bot.log("info", `✅ Using refresh service: ${service.name} (prefix: ${service.prefix})`);

        const fetch = (await import('node-fetch')).default;
        
        let fetchOptions = {
            method: service.method || 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                ...service.headers
            }
        };

        let url = service.url;
        if (service.method === 'POST') {
            const body = new URLSearchParams();
            body.append(service.phoneField || 'phone_number', phoneNumber);
            fetchOptions.body = body;
        } else {
            const urlObj = new URL(service.url);
            urlObj.searchParams.append(service.phoneField || 'phone_number', phoneNumber);
            url = urlObj.toString();
        }

        const response = await fetch(url, fetchOptions);
        const responseText = await response.text();
        
        bot.log("info", `📊 ${service.name} Response: ${responseText}`);
        
        // Try to parse JSON response
        let responseData = null;
        try {
            responseData = JSON.parse(responseText);
        } catch (e) {
            // Not JSON, check for success keyword in raw text
            const isSuccess = responseText.includes(service.successKeyword || '"status":true');
            if (isSuccess) {
                bot.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
            } else {
                bot.log("warn", `⚠️ Failed to refresh with ${service.name}: ${phoneNumber}`);
                return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
            }
        }
        
        // Handle JSON response
        if (responseData) {
            // For Aloha service - check specific responses
            if (service.name === 'Aloha' || service.name === 'aloha') {
                if (responseData.status === true) {
                    bot.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                    return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
                } else if (responseData.status === false) {
                    // Check the message to determine the reason
                    const msg = (responseData.message || '').toLowerCase();
                    if (msg.includes('last') && msg.includes('6') && msg.includes('hour')) {
                        bot.log("warn", `⚠️ ${service.name}: Number was updated in past 6 hours`);
                        return { success: false, message: `تم تحديث الرقم ${phoneNumber} في الساعات الـ 6 الماضية، يرجى الانتظار قبل المحاولة مرة أخرى` };
                    } else if (msg.includes('invalid') || msg.includes('not found') || msg.includes('not in') || msg.includes('system') || msg.includes('wrong')) {
                        bot.log("warn", `⚠️ ${service.name}: Invalid number`);
                        return { success: false, message: `الرقم ${phoneNumber} غير موجود في النظام أو غير صحيح` };
                    } else {
                        bot.log("warn", `⚠️ Failed to refresh with ${service.name}: ${responseData.message}`);
                        return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}: ${responseData.message}` };
                    }
                }
            }
            
            // Generic JSON handler - check success keyword
            const isSuccess = responseText.includes(service.successKeyword || '"status":true');
            if (isSuccess) {
                bot.log("info", `✅ Refreshed ${service.name}: ${phoneNumber}`);
                return { success: true, message: `تم تحديث الرقم ${phoneNumber} بنجاح` };
            } else {
                bot.log("warn", `⚠️ Failed to refresh with ${service.name}: ${phoneNumber}`);
                return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
            }
        }
        
        return { success: false, message: `تعذر تحديث الرقم ${phoneNumber}` };
    } catch (err) {
        bot.log("warn", `Refresh service error for ${phoneNumber}: ${err.message}`);
        return { success: false, message: `خطأ في خدمة التحديث: ${err.message}` };
    }
}

async function initializeDefaultRefreshServices(bot) {
    try {
        const existing = await RefreshService.countDocuments({ botId: bot._mongoId });
        if (existing > 0) {
            bot.log("info", `Refresh services already exist (${existing} found), skipping defaults`);
            return;
        }

        // Add SmileSIM with ! prefix
        const smilesim = await RefreshService.create({
            botId: bot._mongoId,
            name: 'SmileSIM',
            prefix: '!',
            url: 'https://smilesim.co.il/api/refresh',
            phoneField: 'phone',
            method: 'POST',
            successKeyword: '"success":true',
            headers: {},
            enabled: true
        });
        bot.log("info", `✅ Created SmileSIM service: ${smilesim._id}`);

        // Add Aloha with !! prefix
        const aloha = await RefreshService.create({
            botId: bot._mongoId,
            name: 'Aloha',
            prefix: '!!',
            url: 'https://refresh.telecom.co.il/home/refreshNumber',
            phoneField: 'phone_number',
            method: 'POST',
            successKeyword: '"status":false',
            headers: {
                'accept': 'application/json',
                'cache-control': 'no-cache'
            },
            enabled: true
        });
        bot.log("info", `✅ Created Aloha service: ${aloha._id}`);
        
        bot.log("info", "✅ Default refresh services initialized successfully");
    } catch (err) {
        bot.log("warn", `Failed to initialize default refresh services: ${err.message}`);
    }
}

module.exports = {
    refreshNumberWithService,
    initializeDefaultRefreshServices
};
