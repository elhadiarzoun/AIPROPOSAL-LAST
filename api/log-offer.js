js
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

    const webhookUrl = body.webhookUrl ? String(body.webhookUrl).trim() : "";
    const offer = body.offer;

    if (!webhookUrl || !offer) {
      return res
        .status(400)
        .json({ error: "webhookUrl and offer payload are required." });
    }

    const parsed = new URL(webhookUrl);
    const host = parsed.hostname.toLowerCase();

    if (
      parsed.protocol !== "https:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
    ) {
      return res
        .status(400)
        .json({ error: "Only public HTTPS webhook URLs are allowed." });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const r = await fetch(webhookUrl, {
      method: "POST",
      redirect: "follow",
      signal: controller.signal,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(offer),
    });

    clearTimeout(timer);

    const responseText = await r.text();
    const sample = responseText.trimStart().slice(0, 120).toLowerCase();

    if (!r.ok || sample.startsWith("<!doctype") || sample.startsWith("<html")) {
      return res.status(400).json({
        error:
          "Google Apps Script returned an error or permission page. Make sure deployment access is set to 'Anyone'.",
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res
      .status(500)
      .json({ error: "Failed to log offer to Google Sheet." });
  }
};
