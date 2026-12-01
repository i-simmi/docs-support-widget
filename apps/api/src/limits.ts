// In-memory limits. They reset on restart and are per process, which is enough for one
// small site on one instance. A shared store (Redis) would be needed to scale out.

export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Counts one request for `key`. Returns false once the key has used its allowance for the window. */
  allow(key: string): boolean {
    const time = this.now();
    const current = this.windows.get(key);
    if (!current || current.resetAt <= time) {
      this.windows.set(key, { count: 1, resetAt: time + this.windowMs });
      this.sweep(time);
      return true;
    }
    current.count += 1;
    return current.count <= this.limit;
  }

  // Without this the map grows by one entry per distinct client forever.
  private sweep(time: number): void {
    if (this.windows.size < 10_000) return;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= time) this.windows.delete(key);
    }
  }
}

export class SpendTracker {
  private day = "";
  private spent = 0;

  constructor(
    private readonly capUsd: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** The total for today (UTC). Resets when the UTC date changes. */
  get spentToday(): number {
    this.rollOver();
    return this.spent;
  }

  get exhausted(): boolean {
    return this.spentToday >= this.capUsd;
  }

  record(usd: number): void {
    this.rollOver();
    this.spent += usd;
  }

  private rollOver(): void {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.spent = 0;
    }
  }
}
