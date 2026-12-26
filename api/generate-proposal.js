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
      language = "en",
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
      return res.status(200).json({ fallback: true, source: "fallback" });
    }

    const relevant = catalogItems.filter(
      (i) => String(i.Sector).toLowerCase() === String(sector).toLowerCase()
    );
    const contextRows = (relevant.length ? relevant : catalogItems).map(
      (item) => ({
        Item_Code: item.Item_Code,
        Company_Name: item.Company_Name || companyName,
        Item_Name:
          language === "ar" && item.Item_Name_AR
            ? item.Item_Name_AR
            : item.Item_Name,
        Unit: language === "ar" && item.Unit_AR ? item.Unit_AR : item.Unit,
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
        Standard_Scope_Note:
          language === "ar" && item.Standard_Scope_Note_AR
            ? item.Standard_Scope_Note_AR
            : item.Standard_Scope_Note,
      })
    );

    const baseUrl = (
      process.env.LLM_BASE_URL || "https://api.openai.com/v1"
    ).replace(/\/+$/, "");
    const model = process.env.LLM_MODEL || "gpt-4o-mini";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    const langInstruction =
      language === "ar"
        ? "Write ALL output text fields (executiveSummary, scopeOfWork, lineItems[].item, lineItems[].unit, timelineSummary, termsAndConditions) in clear, professional business Arabic."
        : "Write ALL output text fields in clear, professional business English.";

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
            }". ${langInstruction} Return ONLY valid JSON with keys: executiveSummary (string), scopeOfWork (string[]), lineItems ([{item, qty, unit, unitPrice, timeframeDays}]), timelineSummary (string), termsAndConditions (string[]). Match unit prices in ${currency} from the catalog.`,
          },
          {
            role: "user",
            content: `Client: ${clientName}\nSector: ${sector}\nCurrency: ${currency}\nLanguage: ${language}\nInquiry:\n${rawInquiry}\n\nCatalog:\n${JSON.stringify(
              contextRows
            )}`,
          },
        ],
      }),
    });

    clearTimeout(timer);

    if (!llmRes.ok) {
      return res.status(200).json({ fallback: true, source: "fallback" });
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
    return res.status(200).json({ fallback: true, source: "fallback" });
  }
};
