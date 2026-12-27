// Fixed-window per-IP rate limit for Vercel functions.
// Uses Upstash Redis (shared across instances) when UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN are set. Otherwise it falls back to a per-instance
// memory counter, which is only a rough guard.

const WINDOW_SECONDS = 60;
const memory = new Map();

function clientIp(req) {
  const xff = req.headers && req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return (req.socket && req.socket.remoteAddress) || "unknown";
}

function memoryIncr(key) {
  const now = Date.now();
  if (memory.size > 10000) memory.clear();
  const entry = memory.get(key);
  if (!entry || entry.reset < now) {
    memory.set(key, { count: 1, reset: now + WINDOW_SECONDS * 1000 });
    return 1;
  }
  entry.count += 1;
  return entry.count;
}

async function upstashIncr(key) {
  const base = process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, "");
  const r = await fetch(`${base}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", key],
      ["EXPIRE", key, WINDOW_SECONDS],
    ]),
    signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`rate-limit store HTTP ${r.status}`);
  const data = await r.json();
  return Number(data[0].result);
}

// Returns true if the request may continue. Otherwise it sends 429 and returns false.
async function checkRateLimit(req, res, name, limit) {
  const key = `rl:${name}:${clientIp(req)}`;
  let count;
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      count = await upstashIncr(key);
    } catch (err) {
      console.error("rate-limit store unavailable, using memory:", err.message);
      count = memoryIncr(key);
    }
  } else {
    count = memoryIncr(key);
  }

  if (count > limit) {
    res.setHeader("Retry-After", String(WINDOW_SECONDS));
    res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
    return false;
  }
  return true;
}

module.exports = { checkRateLimit };
