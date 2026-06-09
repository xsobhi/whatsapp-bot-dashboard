// FIFO queue with single-worker concurrency, a minimum interval between
// sends, and a max queue depth so a stuck bot doesn't accumulate unbounded
// outbound messages.

interface QueueTask<T = unknown> {
    task: () => Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
}

export class SendQueue {
    minIntervalMs: number;
    maxDepth: number;
    queue: QueueTask[];
    running: boolean;
    lastSendAt: number;
    dropped: number;

    constructor(minIntervalMs = 1500, maxDepth = 500) {
        this.minIntervalMs = minIntervalMs;
        this.maxDepth = maxDepth;
        this.queue = [];
        this.running = false;
        this.lastSendAt = 0;
        this.dropped = 0;
    }

    enqueue<T>(task: () => Promise<T>): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            if (this.queue.length >= this.maxDepth) {
                this.dropped++;
                reject(new Error(`Send queue full (${this.maxDepth} pending); dropping message`));
                return;
            }
            this.queue.push({ task, resolve: resolve as (v: unknown) => void, reject });
            this._tick();
        });
    }

    private async _tick(): Promise<void> {
        if (this.running) return;
        this.running = true;
        try {
            while (this.queue.length > 0) {
                const elapsed = Date.now() - this.lastSendAt;
                if (elapsed < this.minIntervalMs) {
                    await new Promise<void>((r) => setTimeout(r, this.minIntervalMs - elapsed));
                }
                const { task, resolve, reject } = this.queue.shift()!;
                try {
                    const result = await task();
                    this.lastSendAt = Date.now();
                    resolve(result);
                } catch (e) {
                    this.lastSendAt = Date.now();
                    reject(e);
                }
            }
        } finally {
            this.running = false;
        }
    }

    size(): number {
        return this.queue.length;
    }

    stats(): { pending: number; dropped: number; running: boolean } {
        return { pending: this.queue.length, dropped: this.dropped, running: this.running };
    }
}

module.exports = { SendQueue };
