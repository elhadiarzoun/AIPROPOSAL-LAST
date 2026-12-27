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
- `APPS_SCRIPT_TOKEN`: Shared secret sent to the Google Apps Script web app. Must match the `API_TOKEN` script property (see `apps-script/SETUP.md`).
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (optional): Shared store for per-IP rate limits across Vercel instances. Without them, the limit is only a per-instance guard.

## Rate limits (per IP, per minute)
- `/api/generate-proposal`: 10 requests (each one costs LLM tokens)
- `/api/fetch-catalog`: 30 requests
- `/api/log-offer`: 20 requests

Also set a monthly spending limit in your OpenAI account, so a bug or abuse cannot run up an unlimited bill.
