# PHOENIX AI

PHOENIX AI is a cloud-connected personal AI workspace with a 3D black-hole interface.

## Frontend
- `index.html`: main interface and chat workspace
- `phoenix-config.js`: public Supabase URL and publishable key
- `phoenix-features.js`: chat enhancements, web research, image search, attachments and voice features
- `blackhole-v2.html`: standalone black-hole visual

## Supabase Edge Functions
- `phoenix-chat`: authenticated AI chat and private memory context
- `phoenix-research`: web research using free public search endpoints and Gemini synthesis
- `phoenix-image`: Openverse and Wikimedia image search with relevance filtering

Function source is tracked under `supabase/functions/`. Deployments are made to the PHOENIX-AI Supabase project.

## Security
The browser uses only the Supabase publishable key. Never commit Gemini API keys or Supabase secret/service-role keys. Gemini must be configured as the server-side `GEMINI_API_KEY` Edge Function secret.

## Cost policy
Keep the project on free tiers wherever available. Do not enable paid add-ons, paid API fallback, or billing upgrades without explicit review. Free provider quotas and availability can change.

## Current scope
- Web research and image search are supported.
- AI video generation is postponed.
- Image search returns real internet images, not newly generated AI artwork.
