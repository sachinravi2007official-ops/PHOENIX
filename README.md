# PHOENIX AI

PHOENIX AI is a cloud-connected, JARVIS-inspired personal AI workspace. It preserves the original 3D black-hole / liquid-glass interface and uses Supabase as its authenticated cloud backend.

## Current production architecture

- Website: https://phoenix-ai-black.vercel.app
- GitHub source: https://github.com/sachinravi2007official-ops/PHOENIX
- Supabase project: `uyndcnvjsoepgrnzgqul` (Free plan)
- Vercel project: `phoenix-ai` (production deployment READY)
- Authentication: Supabase Auth with Google OAuth
- Database: Postgres tables for profiles, conversations, messages, memory entries and user settings; Row Level Security enabled on all five inspected tables
- Chat: authenticated `phoenix-agent` Edge Function (JWT verification enabled)
- Existing specialist functions: `phoenix-chat` (file/build flows), `phoenix-research`, and `phoenix-image`
- AI provider: Gemini API; the server-side `GEMINI_API_KEY` is stored as a Supabase Edge Function secret

## JARVIS-style agent layer

The new `phoenix-agent` function adds a safe tool-calling loop inspired by OpenJarvis concepts:

- `calculate` — exact basic arithmetic, parsed without eval
- `get_current_time` — timezone-aware current date/time
- `search_web` — free DuckDuckGo search with source URLs
- `search_memory` — searches only the signed-in user's private memory under RLS

Tool use is limited to these read-only capabilities. The function does not control the user's computer or phone, send messages, purchase items, or change external accounts. The browser shows which tools were used in the chat message metadata.

## OpenJarvis reference

OpenJarvis is used as an architectural reference for agents, tools/skills, memory and orchestration. PHOENIX does not install the entire OpenJarvis stack because its current Python package requires Python 3.11–3.13, while this project is cloud-first and should not burden the user's 8 GB laptop with local model hosting.

## Security

- Browser code contains only the Supabase publishable key. Never commit Gemini API keys or Supabase secret/service-role keys.
- Edge Functions verify the signed-in user's JWT and use the user's RLS context for private database operations.
- The agent tool set is allow-listed. Do not add file-system, shell, messaging, payment, or device-control tools without explicit user approval, permission prompts, and separate security review.
- Memory capture excludes common sensitive-data categories. Users can review and delete saved memory in the Memory page.
- Google Gemini free-tier data-use terms may allow submitted content to be used to improve Google's products. Do not send passwords, payment details, or sensitive personal documents through a free-tier key.

## Cost policy

Supabase organization is on the Free plan. Keep the system on free tiers where possible. Gemini free-tier availability, model names, data-use terms and quotas can change; verify them in Google AI Studio before relying on a particular model. The agent has a model fallback chain to reduce temporary model unavailability.

## Deployment notes

The website is deployed through Vercel from the GitHub repository. The Supabase Edge Function source for `phoenix-agent` is version-controlled at `supabase/functions/phoenix-agent/index.ts`. The frontend selects it through `phoenix-config.js`. The original `phoenix-chat`, `phoenix-research`, and `phoenix-image` functions remain available for existing specialist flows.
