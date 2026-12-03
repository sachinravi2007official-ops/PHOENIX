# PHOENIX Agent Core smoke-test plan

Before preview testing, add the exact branch preview origin https://phoenix-ai-git-jarvis-agent-ba87f6-sachinravi2007official-1916.vercel.app/ to Supabase Authentication → URL Configuration → Redirect URLs. The frontend now redirects to window.location.origin, so production continues using its production domain and the preview returns to its own origin. Then run these tests after signing in with Google:

1. Basic chat: "Explain what a black hole is." Expect a saved user + assistant pair.
2. Calculator: "Calculate (125 * 8) / 4." Expect 250 and calculate in tool metadata.
3. Time: "What time is it in Chennai?" Expect Asia/Kolkata local time and get_current_time.
4. Web: "Find the latest official Supabase Edge Functions changelog." Expect source URLs and search_web.
5. Memory: "What PHOENIX AI setup details have I saved?" Expect only the signed-in user's memories and search_memory.
6. Conversation continuity: ask a follow-up in the same conversation; expect prior context to be retained.
7. History: reopen the conversation; expect tool labels to remain visible.
8. Invalid session: sign out and invoke the function; expect HTTP 401.
9. Oversize input: submit more than 12,000 characters; expect HTTP 413.
10. Provider outage: simulate Gemini 503 in a non-production test; expect model fallback, then a clear error if all models fail.

Do not mark voice, computer control, or external side effects as implemented based on these tests.
