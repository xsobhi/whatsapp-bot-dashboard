const https = require("https");
const logger = require("./logger");

/**
 * Extracts the primary text message from a response HTML card div.
 * @param {string} html 
 * @param {string} cardClass success-card or warning-card
 * @returns {string|null}
 */
function extractCardMessage(html, cardClass) {
    // Look for <div class="... cardClass ..."> ... <p>message</p>
    const regex = new RegExp(`<div[^>]*class="[^"]*\\b${cardClass}\\b[^"]*"[^>]*>[\\s\\S]*?<p>(.*?)<\/p>`, "i");
    const match = html.match(regex);
    if (!match) return null;
    
    // Clean up whitespace and HTML entities
    let msg = match[1].replace(/\s+/g, ' ').trim();
    return msg;
}

/**
 * Refreshes a phone number using the external Smilesim API.
 * @param {string} phone The phone number to refresh
 * @param {string} baseUrl The base URL of the API (to mimic origin/referer)
 * @returns {Promise<{status: string, http_status?: number, message?: string}>}
 */
async function refreshPhoneNumber(phone, baseUrl) {
    return new Promise((resolve) => {
        try {
            const body = "captcha=&phoneNumber=" + encodeURIComponent(phone);
            
            // Extract hostname from baseUrl
            let hostname = "rn.smilesim.net";
            try {
                if (baseUrl) {
                    const urlObj = new URL(baseUrl);
                    hostname = urlObj.hostname;
                }
            } catch (e) {
                // Ignore parse error and keep default
            }

            const options = {
                hostname: hostname,
                port: 443,
                path: '/',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': baseUrl || `https://${hostname}`,
                    'Referer': baseUrl || `https://${hostname}/`,
                    'Upgrade-Insecure-Requests': '1',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
                    'sec-ch-ua': '"Not:A-Brand";v="99", "Google Chrome";v="145", "Chromium";v="145"',
                    'sec-ch-ua-mobile': '?0',
                    'sec-ch-ua-platform': '"Windows"',
                    'Content-Length': Buffer.byteLength(body)
                },
                timeout: 10000 // 10 seconds timeout
            };

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    const statusCode = res.statusCode;
                    
                    if (statusCode >= 200 && statusCode < 400) {
                        const successMsg = extractCardMessage(data, "success-card");
                        if (successMsg) {
                            return resolve({ status: "SUCCESS", message: successMsg });
                        }

                        const warningMsg = extractCardMessage(data, "warning-card");
                        if (warningMsg) {
                            return resolve({ status: "WAIT", message: warningMsg });
                        }
                        
                        // Fallbacks if HTML format changed but status is OK
                        if (data.toLowerCase().includes("wait") || data.toLowerCase().includes("too many")) {
                            return resolve({ status: "WAIT", message: "الرجاء الانتظار ثم المحاولة مرة أخرى." });
                        }

                        // We got a 200 but didn't find the known cards. Return a generic success or unknown.
                        return resolve({ status: "SUCCESS", message: "تم إرسال طلب التحديث بنجاح." });
                        
                    } else if (statusCode === 429 || statusCode === 403) {
                        resolve({ status: "WAIT", message: "تم حظر الطلب مؤقتاً بسبب كثرة المحاولات (429/403)." });
                    } else if (statusCode >= 400 && statusCode < 500) {
                         resolve({ status: "BLOCKED", message: "تم حظر الطلب من قبل جدار الحماية للموقع." });
                    } else {
                        resolve({ status: "HTTP_ERROR", http_status: statusCode });
                    }
                });
            });

            req.on('error', (e) => {
                logger.error("Refresh Error: " + e.message);
                resolve({ status: "HTTP_ERROR", http_status: 500 });
            });
            
            req.on('timeout', () => {
                req.destroy();
                resolve({ status: "HTTP_ERROR", http_status: 408 });
            });

            req.write(body);
            req.end();
            
        } catch(e) {
            logger.error("Refresh Setup Error: " + e.message);
            resolve({ status: "HTTP_ERROR", http_status: 500 });
        }
    });
}

module.exports = { refreshPhoneNumber };
