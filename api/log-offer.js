const { checkRateLimit } = require("../lib/rate-limit");
const { withAppsScriptToken } = require("../lib/apps-script-token");

const ALLOWED_HOSTS = [
  "script.google.com",
  "script.googleusercontent.com",
  "googleusercontent.com",
];
const MAX_OFFER_BYTES = 50 * 1024;

function isAllowedHost(host) {
  return ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!(await checkRateLimit(req, res, "log", 20))) return;

  let timer;
  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

    const webhookUrl = body.webhookUrl ? String(body.webhookUrl).trim() : "";
    const offer = body.offer;

    if (!webhookUrl || !offer || typeof offer !== "object" || Array.isArray(offer)) {
      return res
        .status(400)
        .json({ error: "webhookUrl and offer payload are required." });
    }

    const offerJson = JSON.stringify(offer);
    if (Buffer.byteLength(offerJson, "utf8") > MAX_OFFER_BYTES) {
      return res.status(400).json({ error: "Offer payload is too large." });
    }

    let parsed;
    try {
      parsed = new URL(webhookUrl);
    } catch {
      return res.status(400).json({ error: "Invalid webhook URL." });
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || !isAllowedHost(host)) {
      return res
        .status(400)
        .json({ error: "Only Google Apps Script HTTPS webhook URLs are allowed." });
    }

    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), 15000);

    const r = await fetch(withAppsScriptToken(webhookUrl), {
      method: "POST",
      redirect: "follow",
      signal: controller.signal,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: offerJson,
    });

    const finalHost = new URL(r.url || webhookUrl).hostname.toLowerCase();
    if (!isAllowedHost(finalHost)) {
      console.error("log-offer redirected to a non-Google host:", finalHost);
      return res.status(400).json({ error: "The webhook redirected to a disallowed address." });
    }

    const responseText = await r.text();
    const sample = responseText.trimStart().slice(0, 120).toLowerCase();

    let appsScriptError = "";
    if (sample.startsWith("{")) {
      try {
        appsScriptError = JSON.parse(responseText).error || "";
      } catch {
        appsScriptError = "";
      }
    }
    if (appsScriptError) {
      console.error("log-offer Apps Script error:", appsScriptError);
      return res.status(400).json({ error: "Google Apps Script rejected the offer log. Check the APPS_SCRIPT_TOKEN and API_TOKEN values." });
    }

    if (!r.ok || sample.startsWith("<!doctype") || sample.startsWith("<html")) {
      console.error("log-offer webhook returned status", r.status);
      return res.status(400).json({
        error:
          "Google Apps Script returned an error or permission page. Make sure deployment access is set to 'Anyone'.",
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("log-offer failed:", err && err.message ? err.message : err);
    return res
      .status(500)
      .json({ error: "Failed to log offer to Google Sheet." });
  } finally {
    if (timer) clearTimeout(timer);
  }
};
