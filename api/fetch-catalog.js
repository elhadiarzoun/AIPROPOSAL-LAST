const { checkRateLimit } = require("../lib/rate-limit");
const { withAppsScriptToken } = require("../lib/apps-script-token");

const ALLOWED_HOSTS = [
  "docs.google.com",
  "script.google.com",
  "script.googleusercontent.com",
  "googleusercontent.com",
];
const MAX_RESPONSE_CHARS = 5 * 1024 * 1024;

function isAllowedHost(host) {
  return ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!(await checkRateLimit(req, res, "catalog", 30))) return;

  let timer;
  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const rawUrl = body.url ? String(body.url).trim() : "";

    if (!rawUrl) {
      return res
        .status(400)
        .json({ error: "Google Sheet or Script URL is required." });
    }

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: "Invalid URL." });
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || !isAllowedHost(host)) {
      return res
        .status(400)
        .json({ error: "Only Google Sheet or Google Apps Script HTTPS URLs are allowed." });
    }

    let targetUrl = rawUrl;
    if (
      host === "docs.google.com" &&
      parsed.pathname.includes("/spreadsheets/d/") &&
      !parsed.pathname.includes("/pub") &&
      !parsed.searchParams.get("output")
    ) {
      const m = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (m && m[1]) {
        const gid = encodeURIComponent(parsed.searchParams.get("gid") || "0");
        targetUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(m[1])}/export?format=csv&gid=${gid}`;
      }
    }

    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), 15000);

    const r = await fetch(withAppsScriptToken(targetUrl), {
      redirect: "follow",
      signal: controller.signal,
      headers: { Accept: "application/json,text/csv,text/plain,*/*" },
    });

    // Redirects can land anywhere, so check the final host too.
    const finalHost = new URL(r.url || targetUrl).hostname.toLowerCase();
    if (!isAllowedHost(finalHost)) {
      console.error("fetch-catalog redirected to a non-Google host:", finalHost);
      return res.status(400).json({ error: "The sheet redirected to a disallowed address." });
    }

    if (!r.ok) {
      return res
        .status(400)
        .json({ error: `HTTP ${r.status} fetching Google Sheet.` });
    }

    const text = await r.text();
    if (text.length > MAX_RESPONSE_CHARS) {
      return res.status(400).json({ error: "The catalog is too large (max 5 MB)." });
    }

    const sample = text.trimStart().slice(0, 150).toLowerCase();

    if (sample.startsWith("<!doctype html") || sample.startsWith("<html")) {
      return res.status(400).json({
        error:
          "Google returned an HTML sign-in/error page. Use Google Apps Script Web App URL for private Drive sheets.",
      });
    }

    if (text.trimStart().startsWith("{")) {
      try {
        const json = JSON.parse(text);
        if (json.error) {
          return res.status(400).json({ error: String(json.error) });
        }
        if (Array.isArray(json.items)) {
          return res.status(200).json({ items: json.items });
        }
      } catch {
        // Fall through to CSV
      }
    }

    return res.status(200).json({ csvText: text });
  } catch (err) {
    console.error("fetch-catalog failed:", err && err.message ? err.message : err);
    return res
      .status(500)
      .json({ error: "Failed to fetch catalog from Google." });
  } finally {
    if (timer) clearTimeout(timer);
  }
};
