import https from "https";
import logger from "./logger";

export type RefreshStatus = "SUCCESS" | "WAIT" | "BLOCKED" | "HTTP_ERROR";
export interface RefreshResult {
    status: RefreshStatus;
    http_status?: number;
    message?: string;
}

function extractCardMessage(html: string, cardClass: string): string | null {
    const regex = new RegExp(`<div[^>]*class="[^"]*\\b${cardClass}\\b[^"]*"[^>]*>[\\s\\S]*?<p>(.*?)<\\/p>`, "i");
    const match = html.match(regex);
    if (!match) return null;
    return match[1].replace(/\s+/g, " ").trim();
}

export async function refreshPhoneNumber(phone: string, baseUrl: string): Promise<RefreshResult> {
    return new Promise<RefreshResult>((resolve) => {
        try {
            const body = "captcha=&phoneNumber=" + encodeURIComponent(phone);

            let hostname = "rn.smilesim.net";
            try {
                if (baseUrl) hostname = new URL(baseUrl).hostname;
            } catch { /* keep default */ }

            const options = {
                hostname,
                port: 443,
                path: "/",
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Origin": baseUrl || `https://${hostname}`,
                    "Referer": baseUrl || `https://${hostname}/`,
                    "Upgrade-Insecure-Requests": "1",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
                    "sec-ch-ua": '"Not:A-Brand";v="99", "Google Chrome";v="145", "Chromium";v="145"',
                    "sec-ch-ua-mobile": "?0",
                    "sec-ch-ua-platform": '"Windows"',
                    "Content-Length": Buffer.byteLength(body),
                },
                timeout: 10000,
            };

            const req = https.request(options, (res) => {
                let data = "";
                res.on("data", (chunk) => (data += chunk));
                res.on("end", () => {
                    const statusCode = res.statusCode || 0;
                    if (statusCode >= 200 && statusCode < 400) {
                        const successMsg = extractCardMessage(data, "success-card");
                        if (successMsg) return resolve({ status: "SUCCESS", message: successMsg });

                        const warningMsg = extractCardMessage(data, "warning-card");
                        if (warningMsg) return resolve({ status: "WAIT", message: warningMsg });

                        if (data.toLowerCase().includes("wait") || data.toLowerCase().includes("too many")) {
                            return resolve({ status: "WAIT", message: "الرجاء الانتظار ثم المحاولة مرة أخرى." });
                        }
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

            req.on("error", (e) => {
                logger.error("Refresh Error: " + e.message);
                resolve({ status: "HTTP_ERROR", http_status: 500 });
            });
            req.on("timeout", () => {
                req.destroy();
                resolve({ status: "HTTP_ERROR", http_status: 408 });
            });

            req.write(body);
            req.end();
        } catch (e) {
            logger.error("Refresh Setup Error: " + (e as Error).message);
            resolve({ status: "HTTP_ERROR", http_status: 500 });
        }
    });
}

module.exports = { refreshPhoneNumber };
