const fs = require("fs");
const path = require("path");

function getListFromFile(filename) {
  try {
    if (!fs.existsSync(filename)) return [];
    const data = fs.readFileSync(filename, "utf8");
    return data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch (error) {
    console.error(`Error reading ${filename}:`, error.message);
    return [];
  }
}

function getSingleLineFromFile(filename) {
  try {
    if (!fs.existsSync(filename)) return null;
    const data = fs.readFileSync(filename, "utf8");
    const lines = data
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    return lines.length > 0 ? lines[0] : null;
  } catch (error) {
    console.error(`Error reading ${filename}:`, error.message);
    return null;
  }
}

function getFileContent(filename) {
    try {
        if (!fs.existsSync(filename)) return "";
        return fs.readFileSync(filename, "utf8");
    } catch (error) {
        console.error(`Error reading content of ${filename}:`, error.message);
        return "";
    }
}

function saveFileContent(filename, content) {
    try {
        fs.writeFileSync(filename, content, "utf8");
        return true;
    } catch (error) {
        console.error(`Error writing to ${filename}:`, error.message);
        return false;
    }
}

function getMigrationState(stateFile) {
  try {
    if (!fs.existsSync(stateFile)) {
      return { processedIds: [], lastRun: null, dailyCount: 0 };
    }
    const data = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (!data.dailyCount) data.dailyCount = 0;
    return data;
  } catch (err) {
    console.error("Error reading migration state:", err);
    return { processedIds: [], lastRun: null };
  }
}

function saveMigrationState(stateFile, state) {
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

function getRemainingRunsToday(cronString) {
  try {
    const parts = cronString.trim().split(/\s+/);
    if (parts.length < 5) return 1;
    // Standard cron (5 parts): min hour day month day-of-week
    // Node-cron (6 parts): sec min hour day month day-of-week
    const hourPart = parts.length === 6 ? parts[2] : parts[1];
    const now = new Date();
    const currentHour = now.getHours();
    
    let hours = [];
    if (hourPart === '*') {
      for (let i = 0; i < 24; i++) hours.push(i);
    } else if (hourPart.startsWith('*/')) {
      const interval = parseInt(hourPart.substring(2));
      if (isNaN(interval) || interval <= 0) return 1;
      for (let i = 0; i < 24; i += interval) hours.push(i);
    } else if (hourPart.includes(',') || !isNaN(parseInt(hourPart))) {
      hours = hourPart.split(',').map(h => parseInt(h.trim())).filter(h => !isNaN(h));
    } else {
      return 1;
    }
    
    if (hours.length === 0) return 1;
    hours.sort((a, b) => a - b);
    
    const remaining = hours.filter(h => h >= currentHour).length;
    return Math.max(1, remaining);
  } catch (e) {
    return 1;
  }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = {
  getListFromFile,
  getSingleLineFromFile,
  getFileContent,
  saveFileContent,
  getMigrationState,
  saveMigrationState,
  getRemainingRunsToday,
  getJsonFile,
  saveJsonFile,
  delay
};

function getJsonFile(filename) {
    try {
        if (!fs.existsSync(filename)) return null;
        return JSON.parse(fs.readFileSync(filename, "utf8"));
    } catch (error) {
        console.error(`Error reading JSON ${filename}:`, error.message);
        return null;
    }
}

function saveJsonFile(filename, data) {
    try {
        fs.writeFileSync(filename, JSON.stringify(data, null, 2), "utf8");
        return true;
    } catch (error) {
        console.error(`Error writing JSON to ${filename}:`, error.message);
        return false;
    }
}
