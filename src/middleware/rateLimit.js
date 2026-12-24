import { TooManyRequestsError } from '../utils/errors.js';

/**
 * Fixed-window rate limiter keyed by client IP + bucket.
 */
export class RateLimiter {
  /**
   * @param {{ windowMs?: number, maxRequests?: number }} [options]
   */
  constructor({ windowMs = 60_000, maxRequests = 120 } = {}) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    /** @type {Map<string, { count: number, resetAt: number }>} */
    this.buckets = new Map();
  }

  /**
   * Checks and consumes one request slot for the given key.
   * @param {string} key
   * @param {number} [limitOverride]
   */
  check(key, limitOverride) {
    const now = Date.now();
    const limit = typeof limitOverride === 'number' ? limitOverride : this.maxRequests;
    let entry = this.buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, entry);
    }

    entry.count += 1;

    // Opportunistic pruning to prevent unbounded memory growth
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAt <= now) {
          this.buckets.delete(k);
        }
      }
    }

    if (entry.count > limit) {
      throw new TooManyRequestsError();
    }
  }
}
