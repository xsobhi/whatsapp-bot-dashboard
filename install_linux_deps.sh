# 1. Overwrite the script with the fixed Ubuntu 24.04 version
cat << 'EOF' > install_linux_deps.sh
#!/bin/bash
echo "Updating package lists..."
sudo apt-get update

echo "Installing libraries required for Puppeteer/Chromium (Ubuntu 24.04 Compatible)..."

# Installs the correct versions for modern Ubuntu (t64 suffixes)
sudo apt-get install -y \
    ca-certificates \
    fonts-liberation \
    libasound2t64 \
    libatk-bridge2.0-0t64 \
    libatk1.0-0t64 \
    libc6 \
    libcairo2 \
    libcups2t64 \
    libdbus-1-3 \
    libexpat1 \
    libfontconfig1 \
    libgbm1 \
    libgcc-s1 \
    libglib2.0-0t64 \
    libgtk-3-0t64 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0t64 \
    libpangocairo-1.0-0t64 \
    libstdc++6 \
    libx11-6 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrandr2 \
    libxrender1 \
    libxss1 \
    libxtst6 \
    lsb-release \
    wget \
    xdg-utils

echo "Dependencies installed!"
echo "Restarting whatsapp-auto-sender..."
pm2 restart whatsapp-auto-sender
EOF

# 2. Make executable and run
chmod +x install_linux_deps.sh
./install_linux_deps.sh