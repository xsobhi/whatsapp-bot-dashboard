const https = require("https");
const logger = require("./logger");

/**
 * Refreshes a phone number using the external Smilesim API.
 * @param {string} phone The phone number to refresh
 * @param {string} baseUrl The base URL of the API (to mimic origin/referer)
 * @returns {Promise<{status: string, http_status?: number}>}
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
                    
                    if (statusCode === 200) {
                        // Assuming 200 means SUCCESS based on the user's Twilio code logic
                        // If there is specific body parsing needed, it can be added here
                        resolve({ status: "SUCCESS" });
                    } else if (statusCode === 429 || statusCode === 403 || data.toLowerCase().includes("wait") || data.toLowerCase().includes("too many")) {
                        resolve({ status: "WAIT" });
                    } else if (statusCode >= 400 && statusCode < 500) {
                         resolve({ status: "BLOCKED" });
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
