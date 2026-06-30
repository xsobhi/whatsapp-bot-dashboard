@echo off
echo Installing dependencies...
echo Skipping Chromium download to prevent network errors...

@REM set PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=false
npm install whatsapp-web.js qrcode-terminal node-cron dotenv

echo.
echo Installation Complete!
pause