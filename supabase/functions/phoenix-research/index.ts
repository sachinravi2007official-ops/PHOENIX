import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
function decodeHtml(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)));
}
function stripHtml(value: string) {
  return decodeHtml(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}
function unwrapDuckUrl(value: string) {
  try {
    const url = new URL(value, "https://html.duckduckgo.com");
    const target = url.searchParams.get("uddg");
    return target ? decodeURIComponent(target) : url.href;
  } catch { return value; }
}
async function searchWeb(query: string) {
  const endpoints = [
    "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query),
    "https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(query),
  ];
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; PHOENIXResearch/1.0)", "Accept": "text/html" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) continue;
      const html = await response.text();
      // Parse result anchors independently of attribute order. DuckDuckGo can
      // reorder href/class attributes between its HTML and Lite layouts.
      const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
      const results = anchors.flatMap((m) => {
        const attrs = m[1] || "";
        const className = attrs.match(/\bclass=["']([^"']*)["']/i)?.[1] || "";
        if (!/\bresult__a\b/i.test(className)) return [];
        const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1] || "";
        const link = unwrapDuckUrl(decodeHtml(href));
        const after = html.slice((m.index || 0) + m[0].length, (m.index || 0) + m[0].length + 1800);
        const snippetMatch = after.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\//i);
        return [{ title: stripHtml(m[2]), url: link, content: snippetMatch ? stripHtml(snippetMatch[1]) : "" }];
      }).filter((item) => /^https?:\/\//i.test(item.url) && item.title && !/duckduckgo\.com/i.test(item.url));
      if (results.length) return results;
    } catch (error) {
      console.warn("PHOENIX_DDG_SEARCH_ATTEMPT_FAILED", String(error).slice(0, 200));
    }
  }
  return [];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "AUTH_REQUIRED", message: "Sign in to PHOENIX AI first." }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || (() => {
    try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""; } catch { return ""; }
  })();
  if (!supabaseUrl || !publishableKey) return json({ error: "SUPABASE_NOT_CONFIGURED" }, 503);
  const supabase = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(authorization.slice(7));
  if (authError || !authData.user) return json({ error: "INVALID_SESSION" }, 401);
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) return json({ error: "AI_PROVIDER_NOT_CONFIGURED", message: "The PHOENIX text-model key is not configured." }, 503);

  let body: { query?: unknown; conversation_id?: unknown };
  try { body = await req.json(); } catch { return json({ error: "INVALID_JSON" }, 400); }
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) return json({ error: "QUERY_REQUIRED" }, 422);
  if (query.length > 2500) return json({ error: "QUERY_TOO_LONG", limit: 2500 }, 413);

  const sources = await searchWeb(query);
  if (!sources.length) return json({ error: "WEB_SEARCH_UNAVAILABLE", message: "The free public search endpoints did not return results. Retry later or narrow the research question. No paid search API was called." }, 502);
  const sourceContext = sources.map((s, i) => `[SOURCE ${i + 1}] ${s.title}\nURL: ${s.url}\nSNIPPET: ${s.content}`).join("\n\n");
  let aiResponse: Response;
  try {
    aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite")}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are PHOENIX Research. Base current factual claims only on the supplied search results. Distinguish sourced facts from analysis and uncertainty. Cite sources inline as [1], [2], etc. Never invent source contents. Search snippets are limited evidence; say when full source content was not retrieved." }] },
        contents: [{ role: "user", parts: [{ text: `Research request: ${query}\n\nSearch results:\n${sourceContext}\n\nWrite a structured report with key findings, source links, caveats and conclusions.` }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 4096 },
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    console.error("PHOENIX_RESEARCH_MODEL_NETWORK_ERROR", String(error).slice(0, 250));
    return json({ error: "AI_PROVIDER_UNREACHABLE", message: "Search worked, but PHOENIX could not reach its text model." }, 502);
  }
  const aiData = await aiResponse.json().catch(() => ({}));
  if (!aiResponse.ok) {
    console.error("PHOENIX_RESEARCH_MODEL_ERROR", JSON.stringify({ status: aiResponse.status, detail: String(aiData?.error?.message || "").slice(0, 300) }));
    return json({ error: "AI_PROVIDER_ERROR", message: "Search worked, but the PHOENIX text model could not synthesize the results." }, 502);
  }
  const reply = (aiData?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
  if (!reply) return json({ error: "EMPTY_RESEARCH_REPORT", message: "The model returned an empty report." }, 502);

  const userId = authData.user.id;
  let conversationId = typeof body.conversation_id === "string" ? body.conversation_id : null;
  if (conversationId) {
    const { data: existing } = await supabase.from("conversations").select("id").eq("id", conversationId).eq("user_id", userId).maybeSingle();
    if (!existing) conversationId = null;
  }
  if (!conversationId) {
    const { data: created, error } = await supabase.from("conversations").insert({ user_id: userId, title: ("Research: " + query).slice(0, 72) }).select("id").single();
    if (error || !created) return json({ error: "CONVERSATION_CREATE_FAILED" }, 500);
    conversationId = created.id;
  }
  const { error: userSaveError } = await supabase.from("messages").insert({ conversation_id: conversationId, user_id: userId, role: "user", content: "Research: " + query });
  if (userSaveError) return json({ error: "MESSAGE_SAVE_FAILED" }, 500);
  const sourceList = sources.map((s, i) => `[${i + 1}] ${s.title}: ${s.url}`).join("\n");
  const fullReply = reply + "\n\nSources\n" + sourceList;
  const { error: assistantSaveError } = await supabase.from("messages").insert({ conversation_id: conversationId, user_id: userId, role: "assistant", content: fullReply });
  if (assistantSaveError) return json({ error: "ASSISTANT_SAVE_FAILED" }, 500);
  await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId).eq("user_id", userId);
  return json({ conversation_id: conversationId, reply, sources: sources.map(({ title, url }) => ({ title, url })) });
});