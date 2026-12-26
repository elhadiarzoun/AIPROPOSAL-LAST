module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

    const {
      companyName = "",
      clientName = "Valued Client",
      sector = "Smart Home & Lighting",
      currency = "EGP",
      rawInquiry = "",
      catalogItems = [],
    } = body;

    if (!String(rawInquiry).trim()) {
      return res.status(400).json({ error: "Inquiry is required" });
    }

    const apiKey = process.env.OPENAI_API_KEY
      ? process.env.OPENAI_API_KEY.trim()
      : "";

    if (!apiKey) {
      return res
        .status(503)
        .json({ error: "No API key configured; client fallback active" });
    }

    const relevant = catalogItems.filter(
      (i) => String(i.Sector).toLowerCase() === String(sector).toLowerCase()
    );
    const contextRows = (relevant.length ? relevant : catalogItems).map(
      (item) => ({
        Item_Code: item.Item_Code,
        Item_Name: item.Item_Name,
        Unit: item.Unit,
        Unit_Price:
          currency === "USD"
            ? item.Unit_Price_USD
            : currency === "SAR"
            ? item.Unit_Price_SAR
            : currency === "AED"
            ? item.Unit_Price_AED
            : item.Unit_Price_EGP,
        Currency: currency,
        Timeframe_Days: item.Timeframe_Days,
        Standard_Scope_Note: item.Standard_Scope_Note,
      })
    );

    const baseUrl = (
      process.env.LLM_BASE_URL || "https://api.openai.com/v1"
    ).replace(/\/+$/, "");
    const model = process.env.LLM_MODEL || "gpt-4o-mini";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    const llmRes = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You are a senior technical pre-sales engineer for "${
              companyName || "our contracting company"
            }". Return ONLY valid JSON with keys: executiveSummary (string), scopeOfWork (string[]), lineItems ([{item, qty, unit, unitPrice, timeframeDays}]), timelineSummary (string), termsAndConditions (string[]). Match unit prices in ${currency} from the catalog.`,
          },
          {
            role: "user",
            content: `Client: ${clientName}\nSector: ${sector}\nCurrency: ${currency}\nInquiry:\n${rawInquiry}\n\nCatalog:\n${JSON.stringify(
              contextRows
            )}`,
          },
        ],
      }),
    });

    clearTimeout(timer);

    if (!llmRes.ok) {
      return res.status(502).json({ error: "Upstream LLM error" });
    }

    const data = await llmRes.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const cleaned = content
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const proposal = JSON.parse(cleaned);

    return res.status(200).json({ proposal, source: "llm" });
  } catch (err) {
    return res.status(500).json({ error: "Generation failed" });
  }
};
