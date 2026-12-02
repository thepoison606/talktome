// Press and release of one Companion key arrive as separate HTTP requests.
// When the release overtakes its press (for example because the press was
// delayed by a slow name lookup), the client ignores the release for a key it
// does not hold yet and the late press then keeps talk open indefinitely.
// This guard remembers such early releases and drops the matching late press.

// Companion gives up on a request after 5 s, so a press older than that can no
// longer arrive.
const EARLY_RELEASE_WINDOW_MS = 5000;

function createTalkInputOrderGuard({ windowMs = EARLY_RELEASE_WINDOW_MS, now = () => Date.now() } = {}) {
  const heldInputs = new Set();
  const earlyReleases = new Map();

  function pruneEarlyReleases(at) {
    for (const [key, releasedAt] of earlyReleases) {
      if (at - releasedAt > windowMs) earlyReleases.delete(key);
    }
  }

  return {
    /**
     * Records a talk command and returns whether it should reach the client.
     * Only `press` and `release` with an `inputKey` are tracked; everything
     * else is always dispatched. A release is always dispatched.
     */
    shouldDispatch(userId, action, inputKey) {
      if (typeof inputKey !== "string" || !inputKey) return true;
      if (action !== "press" && action !== "release") return true;
      const at = now();
      pruneEarlyReleases(at);
      const key = `${userId}\u0000${inputKey}`;

      if (action === "press") {
        if (earlyReleases.delete(key)) return false;
        heldInputs.add(key);
        return true;
      }

      if (!heldInputs.delete(key)) earlyReleases.set(key, at);
      return true;
    },
  };
}

module.exports = { createTalkInputOrderGuard, EARLY_RELEASE_WINDOW_MS };
