const https = require('https');

async function test() {
    try {
        const body = "captcha=&phoneNumber=0555023351";
        const options = {
            hostname: 'rn.smilesim.net',
            port: 443,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
                'Content-Length': Buffer.byteLength(body)
            }
        };

        const req = https.request(options, (res) => {
            console.log('Status:', res.statusCode);
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => console.log('Data:', data.substring(0, 1000)));
        });

        req.on('error', (e) => console.error(e));
        req.write(body);
        req.end();
    } catch(e) {
        console.error(e.message);
    }
}
test();
