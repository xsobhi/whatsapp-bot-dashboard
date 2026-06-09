import fs from "fs";

export function getListFromFile(filename: string): string[] {
    try {
        if (!fs.existsSync(filename)) return [];
        return fs.readFileSync(filename, "utf8")
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0);
    } catch (error) {
        console.error(`Error reading ${filename}:`, (error as Error).message);
        return [];
    }
}

export function getSingleLineFromFile(filename: string): string | null {
    try {
        if (!fs.existsSync(filename)) return null;
        const lines = fs.readFileSync(filename, "utf8")
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        return lines.length > 0 ? lines[0] : null;
    } catch (error) {
        console.error(`Error reading ${filename}:`, (error as Error).message);
        return null;
    }
}

export function getFileContent(filename: string): string {
    try {
        if (!fs.existsSync(filename)) return "";
        return fs.readFileSync(filename, "utf8");
    } catch (error) {
        console.error(`Error reading content of ${filename}:`, (error as Error).message);
        return "";
    }
}

export function saveFileContent(filename: string, content: string): boolean {
    try {
        fs.writeFileSync(filename, content, "utf8");
        return true;
    } catch (error) {
        console.error(`Error writing to ${filename}:`, (error as Error).message);
        return false;
    }
}

export function getJsonFile<T = unknown>(filename: string): T | null {
    try {
        if (!fs.existsSync(filename)) return null;
        return JSON.parse(fs.readFileSync(filename, "utf8")) as T;
    } catch (error) {
        console.error(`Error reading JSON ${filename}:`, (error as Error).message);
        return null;
    }
}

export function saveJsonFile(filename: string, data: unknown): boolean {
    try {
        fs.writeFileSync(filename, JSON.stringify(data, null, 2), "utf8");
        return true;
    } catch (error) {
        console.error(`Error writing JSON to ${filename}:`, (error as Error).message);
        return false;
    }
}

export type MigrationStateLike = { processedIds: string[]; lastRun: string | null; dailyCount: number };

export function getMigrationState(stateFile: string): MigrationStateLike {
    try {
        if (!fs.existsSync(stateFile)) return { processedIds: [], lastRun: null, dailyCount: 0 };
        const data = JSON.parse(fs.readFileSync(stateFile, "utf8")) as MigrationStateLike;
        if (!data.dailyCount) data.dailyCount = 0;
        return data;
    } catch (err) {
        console.error("Error reading migration state:", err);
        return { processedIds: [], lastRun: null, dailyCount: 0 };
    }
}

export function saveMigrationState(stateFile: string, state: MigrationStateLike): void {
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

// Heuristic: given a cron string, how many more runs fit in today (after now)?
// Used by the migration loop to size the per-run batch.
export function getRemainingRunsToday(cronString: string): number {
    try {
        const parts = cronString.trim().split(/\s+/);
        if (parts.length < 5) return 1;
        const hourPart = parts.length === 6 ? parts[2] : parts[1];
        const currentHour = new Date().getHours();

        let hours: number[] = [];
        if (hourPart === "*") {
            for (let i = 0; i < 24; i++) hours.push(i);
        } else if (hourPart.startsWith("*/")) {
            const interval = parseInt(hourPart.substring(2), 10);
            if (isNaN(interval) || interval <= 0) return 1;
            for (let i = 0; i < 24; i += interval) hours.push(i);
        } else if (hourPart.includes(",") || !isNaN(parseInt(hourPart, 10))) {
            hours = hourPart.split(",").map((h) => parseInt(h.trim(), 10)).filter((h) => !isNaN(h));
        } else {
            return 1;
        }

        if (hours.length === 0) return 1;
        hours.sort((a, b) => a - b);
        const remaining = hours.filter((h) => h >= currentHour).length;
        return Math.max(1, remaining);
    } catch {
        return 1;
    }
}

export const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function extractPhone(input: string): string | undefined {
    return input.match(/\b0?\d{8,10}\b/)?.[0];
}

// Keep CommonJS interop for the existing JS callers during migration.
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
    delay,
    extractPhone,
};
