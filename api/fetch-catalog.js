module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const rawUrl = body.url ? String(body.url).trim() : "";

    if (!rawUrl) {
      return res
        .status(400)
        .json({ error: "Google Sheet or Script URL is required." });
    }

    const parsed = new URL(rawUrl);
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
        .json({ error: "Only public HTTPS URLs are allowed." });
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
        const gid = parsed.searchParams.get("gid") || "0";
        targetUrl = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const r = await fetch(targetUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: { Accept: "application/json,text/csv,text/plain,*/*" },
    });

    clearTimeout(timer);

    if (!r.ok) {
      return res
        .status(400)
        .json({ error: `HTTP ${r.status} fetching Google Sheet.` });
    }

    const text = await r.text();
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
          return res.status(400).json({ error: json.error });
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
    return res
      .status(500)
      .json({ error: "Failed to fetch catalog from Google." });
  }
};
