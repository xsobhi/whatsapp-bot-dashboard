#!/bin/bash
# Script to fix Chromium snap confinement issue by installing Deb version

set -e

echo "🔧 WhatsApp Bot Chromium Fix Script"
echo "===================================="
echo ""
echo "This script will:"
echo "1. Remove snap Chromium"
echo "2. Install Debian Chromium from Google's official repository"  
echo "3. Restart the WhatsApp bot"
echo ""
echo "The bot should connect within 30 seconds after restart."
echo ""
read -p "Continue? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Cancelled."
    exit 1
fi

echo ""
echo "📦 Step 1: Removing snap Chromium..."
sudo snap remove chromium 2>/dev/null || echo "  (Chromium snap not installed or already removed)"

echo ""
echo "📦 Step 2: Adding Google Chrome repository..."
wget -q -O - https://dl-ssl.google.com/linux/linux_signing_key.pub | sudo apt-key add - 2>/dev/null || echo "  (Key already installed)"

# Detect architecture
ARCH=$(uname -m)
if [ "$ARCH" = "aarch64" ]; then
    REPO_ARCH="arm64"
elif [ "$ARCH" = "x86_64" ]; then
    REPO_ARCH="amd64"
else
    REPO_ARCH="$ARCH"
fi

echo "deb [arch=$REPO_ARCH] http://dl.google.com/linux/chrome/deb/ stable main" | sudo tee /etc/apt/sources.list.d/google-chrome.list > /dev/null

echo ""
echo "📦 Step 3: Updating package list..."
sudo apt-get update -qq

echo ""
echo "📦 Step 4: Installing Google Chrome..."
sudo apt-get install -y --no-install-recommends google-chrome-stable

echo ""
echo "✅ Google Chrome installed successfully!"
echo ""
echo "📝 Step 5: Verifying installation..."
google-chrome --version

echo ""
echo "🚀 Step 6: Restarting WhatsApp bot..."
cd /home/ubuntu/whatsapp-bot
pm2 restart 9

echo ""
echo "✨ Setup complete! Waiting for bot to connect..."
sleep 5

echo ""
echo "📊 Checking bot status..."
pm2 status | grep whatsapp-auto

echo ""
echo "📋 Checking for successful connection (this may take 10-30 seconds)..."
echo "Use this command to monitor:"
echo ""
echo "  tail -f /home/ubuntu/.pm2/logs/whatsapp-auto-sender-out.log | grep -E 'Ready|authenticated|SUCCESS|Client Init Error'"
echo ""
echo "You should see 'Ready!' or 'authenticated' messages within the next minute."
