/**
 * Lightweight in-memory Server-Sent Events (SSE) event bus keyed by user ID.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<import('node:http').ServerResponse>>} */
    this.clients = new Map();
  }

  /**
   * Registers an SSE response stream for a user and returns an unsubscribe callback.
   * @param {string} userId
   * @param {import('node:http').ServerResponse} res
   * @returns {() => void}
   */
  subscribe(userId, res) {
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set());
    }
    const userSet = this.clients.get(userId);
    // Cap concurrent SSE streams per user to prevent resource exhaustion
    if (userSet.size >= 10) {
      const oldest = userSet.values().next().value;
      if (oldest && !oldest.writableEnded) {
        oldest.end();
      }
      userSet.delete(oldest);
    }
    userSet.add(res);

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 25_000);

    return () => {
      clearInterval(heartbeat);
      const set = this.clients.get(userId);
      if (set) {
        set.delete(res);
        if (set.size === 0) {
          this.clients.delete(userId);
        }
      }
    };
  }

  /**
   * Sends a named SSE event to all active connections for a user.
   * @param {string} userId
   * @param {string} eventName
   * @param {unknown} payload
   */
  publish(userId, eventName, payload) {
    const set = this.clients.get(userId);
    if (!set || set.size === 0) {
      return;
    }
    const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of set) {
      if (!res.writableEnded) {
        res.write(serialized);
      }
    }
  }
}
