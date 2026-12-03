# PHOENIX AI

PHOENIX AI is a cloud-connected personal AI workspace that preserves the original 3D black-hole interface.

## Current foundation
- Supabase Auth email/password sign-in
- Cloud conversations and message history
- Private user memory tables
- Row Level Security on all user-data tables
- Authenticated `phoenix-chat` Edge Function
- Gemini 3.8 Flash provider adapter (requires a server-side API key)

## Security
The browser uses only the Supabase publishable key. Never commit Gemini API keys or Supabase secret/service-role keys. Gemini must be configured as the `GEMINI_API_KEY` Edge Function secret. See the Supabase dashboard's Edge Function Secrets page.

## Cost policy
Supabase organization is on Free plan. Do not enable paid add-ons or upgrades without explicit review. Gemini free-tier availability and quotas are subject to Google's terms and may change.

## Frontend
The root `index.html` restores the preserved black-hole UI from `phoenix-site.gz.b64`. Keep the payload and `phoenix-config.js` beside it.
