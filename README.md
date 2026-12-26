# AI-Proposal

B2B SaaS AI Proposal Generator for Smart Home, HVAC, Fire Safety, IT & Software, and General Contracting teams.

## Features
- 19-item built-in catalog across 5 sectors (EGP, SAR, AED, USD)
- Live Google Sheets CSV catalog sync (`/api/fetch-catalog`)
- Secure server-side LLM proposal drafting (`/api/generate-proposal`) with automatic deterministic fallback
- Inline-editable commercial offer table, WhatsApp/Email copy formatter, and clean Print/PDF export
- Browser `localStorage` persistence for Company Name, Catalog URL, and Saved Proposals

## Environment Variables (Optional in Vercel)
- `OPENAI_API_KEY`: Your LLM API key (if omitted, the deterministic catalog matcher runs automatically)
- `LLM_BASE_URL`: Defaults to `https://api.openai.com/v1`
- `LLM_MODEL`: Defaults to `gpt-4o-mini`
