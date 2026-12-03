# PHOENIX AI

PHOENIX AI is a cloud-connected personal AI workspace designed to preserve the original 3D black-hole interface.

## Cloud foundation deployed
- Supabase Auth email/password sign-in foundation
- Cloud conversations and message history schema
- Private user memory tables
- Row Level Security on all user-data tables
- Authenticated `phoenix-chat` Edge Function (JWT verification enabled)
- Gemini 3.8 Flash provider adapter (requires a server-side API key)

## Security
The browser uses only the Supabase publishable key. Never commit Gemini API keys or Supabase secret/service-role keys. Gemini must be configured as the `GEMINI_API_KEY` Edge Function secret. See the Supabase dashboard's Edge Function Secrets page.

## Cost policy
Supabase organization is on the Free plan. Do not enable paid add-ons or upgrades without explicit review. Gemini free-tier availability and quotas are subject to Google's terms and may change.

## Frontend status
The cloud-ready black-hole frontend has been prepared in the downloadable PHOENIX AI Cloud Foundation package. Its complete source and assets still need to be committed before creating the Vercel website deployment. No incomplete website deployment is configured.
