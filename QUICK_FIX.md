# Quick Fix: Run PM2 Outside Systemd

The Chromium snap confinement issue can be bypassed by running PM2 as a user process instead of a systemd service.

## Why This Works
- User processes don't create the `/system.slice/pm2-ubuntu.service` cgroup conflict
- Chromium snap will be able to access its required cgroup tags
- Bots will connect successfully

## Steps (Run These Commands)

### 1. Stop PM2 Systemd Service
```bash
sudo systemctl stop pm2-ubuntu
sudo systemctl disable pm2-ubuntu
```

### 2. Kill All PM2 Processes
```bash
pm2 kill
```

### 3. Restart PM2 Daemon (User-level)
```bash
pm2 start /home/ubuntu/whatsapp-bot/index.js
```

### 4. Save PM2 Config
```bash
pm2 save
pm2 startup
```

### 5. Verify It's Working
```bash
pm2 status
pm2 logs 9  # Check whatsapp-auto-sender logs
```

## Expected Result
Within 5-30 seconds, you should see:
```
[INFO] [for Ultra] Status change: loading -> authenticated
[SUCCESS] [for Ultra] Ready!
```

The bots will now connect properly without the snap cgroup error.

## If This Doesn't Work

Check if the process is still trying to use the chromium-browser wrapper:
```bash
ps aux | grep chromium
```

If it's stuck, verify the wrapper script is correct:
```bash
cat /usr/local/bin/chromium-wrapper.sh
```

Should show:
```bash
#!/bin/bash
# Wrapper to launch snap chromium with proper flags to bypass cgroup issues
exec /snap/bin/chromium "$@" --no-sandbox --disable-setuid-sandbox --disable-seccomp-filter-sandbox
```

## System Reboot Considerations

When you run `pm2 startup`, it will:
1. Create a systemd service to auto-start PM2
2. This service will run as your user (ubuntu)
3. Not create the problematic `/system.slice/pm2-ubuntu.service` cgroup

If you need PM2 to start on system reboot, the `pm2 startup` command handles this.

## Testing the Fix

1. **Check bot status**:
   ```bash
   pm2 status
   ```

2. **Check logs for authentication**:
   ```bash
   tail -50 /home/ubuntu/.pm2/logs/whatsapp-auto-sender-out.log | grep -E "Ready|authenticated"
   ```

3. **Test WhatsApp message**:
   Send a test message to the WhatsApp bot and verify it responds

## Long-term Solution

For a more permanent fix, consider:
1. Installing Debian Chromium instead of snap version
2. Using Puppeteer's bundled Chromium
3. Setting up a separate container/VM for the bots

See `CHROMIUM_FIX_SUMMARY.md` for details on these options.
