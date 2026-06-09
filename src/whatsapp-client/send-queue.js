// FIFO queue with single-worker concurrency, a minimum interval between
// sends, and a max queue depth so a stuck bot doesn't accumulate unbounded
// outbound messages.
class SendQueue {
    constructor(minIntervalMs = 1500, maxDepth = 500) {
        this.minIntervalMs = minIntervalMs;
        this.maxDepth = maxDepth;
        this.queue = [];
        this.running = false;
        this.lastSendAt = 0;
        this.dropped = 0;
    }

    enqueue(task) {
        return new Promise((resolve, reject) => {
            if (this.queue.length >= this.maxDepth) {
                this.dropped++;
                reject(new Error(`Send queue full (${this.maxDepth} pending); dropping message`));
                return;
            }
            this.queue.push({ task, resolve, reject });
            this._tick();
        });
    }

    async _tick() {
        if (this.running) return;
        this.running = true;
        try {
            while (this.queue.length > 0) {
                const elapsed = Date.now() - this.lastSendAt;
                if (elapsed < this.minIntervalMs) {
                    await new Promise((r) => setTimeout(r, this.minIntervalMs - elapsed));
                }
                const { task, resolve, reject } = this.queue.shift();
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

    size() {
        return this.queue.length;
    }

    stats() {
        return { pending: this.queue.length, dropped: this.dropped, running: this.running };
    }
}

module.exports = { SendQueue };
