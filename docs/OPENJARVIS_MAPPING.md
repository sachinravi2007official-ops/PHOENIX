# PHOENIX AI — OpenJarvis architecture mapping

## Why not install OpenJarvis wholesale?

OpenJarvis is a local-first agent framework with agents, tools/skills, memory and orchestration. Its package metadata requires Python >=3.11,<3.14. The existing PHOENIX workstation has an 8 GB RAM Intel i3 laptop and the installed Python version is 3.15. Installing the full framework directly would introduce a Python-version mismatch and unnecessary local runtime weight.

PHOENIX adopts the architecture while keeping its cloud-first Supabase + Gemini architecture and existing black-hole interface.

## Current PHOENIX capabilities

- Authenticated cloud chat and conversation history
- Private memory retrieval and explicit/stable memory capture
- File attachment analysis and code/build responses through the existing specialist chat function
- Web research through phoenix-research
- Image search through phoenix-image
- Browser speech recognition and speech synthesis in the frontend
- User settings stored in Supabase

## New agent/tool layer

The phoenix-agent Edge Function exposes an allow-listed tool registry to Gemini function calling:

| Tool | Access | Purpose |
|---|---|---|
| calculate | Local/read-only | Exact arithmetic via a safe parser |
| get_current_time | Local/read-only | Timezone-aware current time |
| search_web | Public/read-only | Free DuckDuckGo search; source URLs are returned |
| search_memory | Private/read-only | Search the authenticated user's memory entries under RLS |

The model chooses tools; the server validates arguments and executes only known tool names. Tool calls are capped per request. Tool outputs and web pages are treated as untrusted data. The server returns a final natural-language answer and stores tool names in message metadata.

## Permission boundary

Phase 1 intentionally does not expose computer control, shell execution, file-system writes, sending email/messages, purchases, or account changes. Future side-effecting tools must use explicit per-action confirmation and an auditable permission layer.

## Remaining phases

1. Agent orchestration and safe read-only tools — implemented in this branch.
2. Specialist-agent routing and skill registry — next.
3. Persistent cross-device user preferences and scheduled tasks — requires careful schema/retention design.
4. Secure Android and Windows wrappers with voice continuity.
5. Optional desktop companion for user-approved local actions; never run arbitrary model-generated shell commands.

## Preview authentication note

The OAuth redirect now follows `window.location.origin` so the same build works on production and Vercel previews. Supabase Auth must explicitly allow the exact preview URL in its Redirect URLs list before preview Google sign-in can return to the preview. The production URL remains the existing `https://phoenix-ai-black.vercel.app/` origin.

## Verification

- Source code syntax-transpiled successfully before deployment.
- Supabase function deployed as phoenix-agent, version 1, status ACTIVE, JWT verification enabled.
- Real signed-in chat/tool execution still needs a browser test because the connected environment cannot impersonate the user's Google/Supabase session.
