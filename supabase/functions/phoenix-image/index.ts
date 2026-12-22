import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

const STOP_WORDS = new Set([
  "find","show","search","internet","image","images","photo","photos",
  "photograph","photographs","picture","pictures","illustration","illustrations",
  "wallpaper","wallpapers","logo","logos","portrait","portraits","artwork",
  "give","get","fetch","look","please","some","many","me","my","the","a","an",
  "of","for","with","and","or","to","in","on","at","from","online","real","actual",
  "high","quality","best","free","hd","4k","do","not","avoid","exclude","without","unrelated","generic",
  "more","can","you","could","would","want","need","any","other","another","again","here","there","please","showing","random"
]);

function words(value: unknown): string[] {
  return String(value ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function tokenSet(value: unknown): Set<string> {
  // Preserve original words. Automatically stripping a trailing "s" creates
  // false matches for names such as "Modi" -> "MODIS".
  return new Set(words(value));
}

function matchesTerm(tokens: Set<string>, term: string): boolean {
  if (tokens.has(term)) return true;
  // Match ordinary plural variants without stemming unrelated proper nouns.
  if (term.length > 4 && term.endsWith("ies") && tokens.has(term.slice(0, -3) + "y")) return true;
  if (tokens.has(term + "s")) return true;
  if (term.length > 3 && term.endsWith("s") && tokens.has(term.slice(0, -1))) return true;
  return false;
}


function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

async function verifyImageRelevance(items: any[], query: string, isBlackHoleQuery: boolean): Promise<Set<string>> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    console.warn("PHOENIX_IMAGE_VISUAL_CHECK_SKIPPED: GEMINI_API_KEY is not configured; using strict metadata relevance filtering.");
    return new Set(items.slice(0, 12).map((item: any) => String(item?.id || "")).filter(Boolean));
  }

  const fetchDiagnostics: Array<{id:string;attempts:number;outcome:string}> = [];
  const fetched = await Promise.all(items.slice(0, 12).map(async (item: any, index: number) => {
    const id = String(item?.id || "");
    const urls = [...new Set([item?.thumbnail, item?.url].filter((value): value is string =>
      typeof value === "string" && /^https:\/\//i.test(value)
    ))];
    let outcome = "no_https_image_url";
    for (const imageUrl of urls) {
      try {
        const response = await fetch(imageUrl, {
          headers: {
            "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            "User-Agent": "Mozilla/5.0 (compatible; PHOENIX-AI/1.0; +https://phoenix-ai-black.vercel.app)"
          },
          redirect: "follow",
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) { outcome = "http_" + response.status; continue; }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (!bytes.length) { outcome = "empty_body"; continue; }
        if (bytes.length > 4000000) { outcome = "too_large_" + bytes.length; continue; }
        const mimeHeader = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        let mimeType = "";
        if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) mimeType = "image/jpeg";
        else if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) mimeType = "image/png";
        else if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") mimeType = "image/webp";
        else { outcome = "unsupported_image_bytes_" + (mimeHeader || "no_content_type"); continue; }
        fetchDiagnostics.push({ id, attempts: urls.indexOf(imageUrl) + 1, outcome: "ok_" + mimeType });
        return { id, number: index + 1, mimeType, data: bytesToBase64(bytes) };
      } catch (error) {
        outcome = error instanceof Error ? error.name : "fetch_error";
      }
    }
    fetchDiagnostics.push({ id, attempts: urls.length, outcome });
    return null;
  }));

  const available = fetched.filter(Boolean) as Array<{id:string;number:number;mimeType:string;data:string}>;
  console.log("PHOENIX_IMAGE_THUMBNAILS", JSON.stringify({ requested: Math.min(items.length, 12), fetched: available.length, ids: available.map(image => image.id), diagnostics: fetchDiagnostics }));
  if (!available.length) return new Set<string>();

  const visualPrompt = isBlackHoleQuery
    ? "The exact requested subject is a BLACK HOLE. Approve only visible images depicting a black hole itself: a dark central shadow with a luminous accretion disk/ring, photon ring, event-horizon visualization, or clearly labelled scientific black-hole diagram. Reject ordinary galaxies, nebulae, star fields, planets, generic space scenes, and artwork with merely a black centre."
    : "The exact requested subject is: " + JSON.stringify(query) + ". Approve only images whose visible pixels clearly depict this requested subject. Reject unrelated subjects, generic stock imagery, decorative backgrounds, and images that merely contain a keyword in text or metadata.";
  const parts: any[] = [{
    text: "You are PHOENIX AI's strict visual relevance checker. Judge image pixels, not titles, tags, captions, or filenames. " + visualPrompt + " If the query includes a specific model, species, person, place, or object, check that the visible subject matches as closely as the image allows. Do not infer a match from surrounding context. Be conservative but do not reject a clear visual match. Return ONLY valid JSON in this exact shape: {\\\"approved\\\":[1,2]}. The numbers refer to candidate labels immediately before each image. If no image clearly matches, return {\\\"approved\\\":[]}."
  }];

  for (const image of available) {
    parts.push({ text: "Candidate image " + image.number + "." });
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }

  const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0, maxOutputTokens: 256, responseMimeType: "application/json" }
      }),
      signal: AbortSignal.timeout(25000)
    }
  );
  if (!response.ok) {
    console.error("PHOENIX_IMAGE_VISION_ERROR", response.status);
    throw new Error("Visual image verification failed.");
  }

  const payload = await response.json().catch(() => ({}));
  const answer = payload?.candidates?.[0]?.content?.parts
    ?.map((part: any) => typeof part?.text === "string" ? part.text : "")
    .join("").trim() || "";
  console.log("PHOENIX_IMAGE_GEMINI_VERDICT", answer.slice(0, 1200));
  let parsed: any;
  try { parsed = JSON.parse(answer); }
  catch { throw new Error("Visual image verification returned an invalid result."); }

  const approved = new Set<number>(
    Array.isArray(parsed?.approved)
      ? parsed.approved.map((value: any) => Number(value)).filter((value: number) => Number.isInteger(value))
      : []
  );
  return new Set(available.filter(image => approved.has(image.number)).map(image => image.id));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  const authorization = req.headers.get("Authorization");

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || (() => {
    try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""; }
    catch { return ""; }
  })();
  if (!supabaseUrl || !publishableKey) {
    return json({ error: "SUPABASE_NOT_CONFIGURED" }, 503);
  }

  const bearer = authorization?.startsWith("Bearer ") ? authorization : "Bearer " + publishableKey;
  const supabase = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: bearer } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let userId: string | null = null;
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser(bearer.slice(7));
    if (!authError && authData.user) userId = authData.user.id;
  } catch (error) {
    console.warn("PHOENIX_IMAGE_GUEST_AUTH_CHECK", String(error).slice(0, 180));
  }

  let body: { prompt?: unknown; conversation_id?: unknown };
  try { body = await req.json(); }
  catch { return json({ error: "INVALID_JSON" }, 400); }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return json({ error: "PROMPT_REQUIRED" }, 422);
  if (prompt.length > 200) return json({ error: "PROMPT_TOO_LONG", limit: 200 }, 413);

  const terms = words(prompt).filter(word => !STOP_WORDS.has(word));
  if (!terms.length) {
    return json({ reply: "Please specify the subject of the images you want.", results: [] });
  }

  const isBlackHoleQuery = terms.includes("black") && terms.includes("hole");
  const searchQuery = terms.join(" ");
  // Black-hole searches must remain specific; do not broaden them to generic space imagery.
  let searchResponse: Response;
  try {
    const url = new URL("https://api.openverse.org/v1/images/");
    url.searchParams.set("q", isBlackHoleQuery ? "black hole" : searchQuery);
    url.searchParams.set("page_size", "20");
    url.searchParams.set("mature", "false");
    searchResponse = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "PHOENIX-AI/1.0 (relevant internet image search)"
      },
      signal: AbortSignal.timeout(25000)
    });
  } catch (error) {
    console.error("PHOENIX_OPENVERSE_NETWORK_ERROR", String(error).slice(0, 300));
    return json({
      error: "IMAGE_SEARCH_UNAVAILABLE",
      message: "The internet image search service could not be reached. Please retry."
    }, 502);
  }

  if (!searchResponse.ok) {
    console.error("PHOENIX_OPENVERSE_ERROR", searchResponse.status);
    return json({
      error: "IMAGE_SEARCH_FAILED",
      message: "The internet image search service returned an error (" + searchResponse.status + "). Please retry shortly."
    }, 502);
  }

  const payload = await searchResponse.json().catch(() => ({}));
  const openverseCandidates = Array.isArray(payload?.results) ? payload.results : [];
  let wikimediaCandidates: any[] = [];
  try {
    const wikiUrl = new URL("https://commons.wikimedia.org/w/api.php");
    wikiUrl.searchParams.set("action", "query");
    wikiUrl.searchParams.set("generator", "search");
    wikiUrl.searchParams.set("gsrsearch", "filetype:bitmap " + searchQuery);
    wikiUrl.searchParams.set("gsrnamespace", "6");
    wikiUrl.searchParams.set("gsrlimit", "20");
    wikiUrl.searchParams.set("prop", "imageinfo");
    wikiUrl.searchParams.set("iiprop", "url|mime");
    wikiUrl.searchParams.set("iiurlwidth", "900");
    wikiUrl.searchParams.set("format", "json");
    wikiUrl.searchParams.set("origin", "*");
    const wikiResponse = await fetch(wikiUrl, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "PHOENIX-AI/1.0 (image search; https://phoenix-ai-black.vercel.app)"
      },
      signal: AbortSignal.timeout(18000)
    });
    if (wikiResponse.ok) {
      const wikiPayload = await wikiResponse.json().catch(() => ({}));
      wikimediaCandidates = Object.values(wikiPayload?.query?.pages || {}).map((page: any) => {
        const info = page?.imageinfo?.[0] || {};
        const imageUrl = info.thumburl || info.url;
        return {
          id: "wikimedia:" + String(page?.pageid || ""),
          title: String(page?.title || "").replace(/^File:/i, ""),
          url: imageUrl,
          thumbnail: imageUrl,
          foreign_landing_url: page?.canonicalurl || ("https://commons.wikimedia.org/?curid=" + page?.pageid),
          creator: "",
          creator_url: "",
          license: "",
          license_url: "",
          provider: "Wikimedia Commons",
          tags: []
        };
      }).filter((item: any) => typeof item.url === "string" && /^https:\/\//i.test(item.url));
    } else {
      console.warn("PHOENIX_WIKIMEDIA_ERROR", wikiResponse.status);
    }
  } catch (error) {
    console.warn("PHOENIX_WIKIMEDIA_UNAVAILABLE", String(error).slice(0, 180));
  }
  const candidates = [
    ...openverseCandidates.map((item: any) => ({ ...item, provider: item.provider || "Openverse" })),
    ...wikimediaCandidates
  ];
  const scored = candidates.map((item: any, index: number) => {
    const tags = Array.isArray(item.tags)
      ? item.tags.map((tag: any) => typeof tag === "string" ? tag : tag?.name || "")
      : [];
    const titleTokens = tokenSet(item.title);
    const tagTokens = tokenSet(tags.join(" "));
    const searchableTokens = new Set([...titleTokens, ...tagTokens]);
    const matchedTerms = terms.filter(term => matchesTerm(searchableTokens, term));
    const anchor = terms[0];
    const anchorMatched = matchesTerm(titleTokens, anchor) || matchesTerm(tagTokens, anchor);
    // Short, specific queries must match every meaningful term; longer prompts
    // may omit one descriptive modifier, but never pass on a single broad keyword.
    const threshold = terms.length <= 3
      ? terms.length
      : Math.max(2, Math.ceil(terms.length * 0.75));
    const metadataText = [item?.title || "", item?.description || "", ...tags]
      .join(" ").normalize("NFKD").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").trim();
    // A black-hole request must explicitly identify a black hole or a defining feature.
    // Generic galaxy/nebula/space metadata alone is never enough to pass this filter.
    const blackHoleSpecific = /(^| )(black hole|event horizon|accretion disk|photon ring|black hole shadow|singularity)( |$)/.test(metadataText);
    const validUrl = typeof item?.url === "string" && /^https:\/\//i.test(item.url);
    const validThumbnail = typeof (item?.thumbnail || item?.url) === "string"
      && /^https:\/\//i.test(item.thumbnail || item.url);
    const score = isBlackHoleQuery
      ? (blackHoleSpecific ? 100 : 0) + (matchesTerm(titleTokens, "black") ? 5 : 0) + (matchesTerm(titleTokens, "hole") ? 5 : 0)
      : terms.reduce((sum, term) =>
          sum + (matchesTerm(titleTokens, term) ? 3 : matchesTerm(tagTokens, term) ? 2 : 0), 0);
    const matched = isBlackHoleQuery
      ? blackHoleSpecific && validUrl && validThumbnail
      : anchorMatched && matchedTerms.length >= threshold && validUrl && validThumbnail;
    return { item, index, score, matched };
  });

  console.log("PHOENIX_IMAGE_SEARCH_COUNTS", JSON.stringify({ query: searchQuery, blackHole: isBlackHoleQuery, providerCount: candidates.length, openverseCount: openverseCandidates.length, wikimediaCount: wikimediaCandidates.length, matchedCount: scored.filter(entry => entry.matched).length, candidates: scored.slice(0, 20).map(entry => ({ id: entry.item?.id, title: entry.item?.title, tags: (entry.item?.tags || []).slice(0, 5).map((tag: any) => typeof tag === "string" ? tag : tag?.name) })) }));

  let selected = scored
    .filter(entry => entry.matched)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, isBlackHoleQuery ? 12 : 8);

  if (selected.length) {
    try {
      const approvedIds = await verifyImageRelevance(selected.map(entry => entry.item), searchQuery, isBlackHoleQuery);
      selected = selected.filter(entry => approvedIds.has(String(entry.item.id || ""))).slice(0, 8);
      console.log("PHOENIX_IMAGE_VISUAL_COUNTS", JSON.stringify({
        query: searchQuery,
        blackHole: isBlackHoleQuery,
        submitted: Math.min(scored.filter(entry => entry.matched).length, 12),
        approved: selected.length
      }));
    } catch (error) {
      // Keep the strict title/tag relevance filter as a fallback if the optional
      // visual-verification provider is temporarily unavailable.
      console.warn("PHOENIX_IMAGE_VISUAL_CHECK_FALLBACK", String(error).slice(0, 300));
    }
  }

  const results = selected
    .map(({ item }: { item: any }) => ({
      id: String(item.id || ""),
      title: String(item.title || "Untitled image").slice(0, 180),
      url: item.url,
      thumbnail: item.thumbnail || item.url,
      source_url: item.foreign_landing_url || item.detail_url || "https://openverse.org/",
      creator: String(item.creator || "Creator not listed").slice(0, 120),
      creator_url: item.creator_url || "",
      license: String(item.license || "License details unavailable").toUpperCase(),
      license_url: item.license_url || "",
      provider: String(item.provider || item.source || "Openverse"),
      attribution: String(item.attribution || "")
    }));

  if (!results.length) {
    return json({ reply: "No matching images found.", results: [] });
  }

  // Public image search works without a separate PHOENIX AI login. Only signed-in
  // users get cloud conversation persistence; guest results are returned directly.
  if (!userId) {
    return json({
      reply: "Here are real images I found online for: " + searchQuery,
      results,
      total: Number(payload?.result_count || results.length),
      provider: "Openverse",
      guest: true
    });
  }

  let conversationId = typeof body.conversation_id === "string" ? body.conversation_id : null;
  if (conversationId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId)) {
    conversationId = null;
  }

  if (conversationId) {
    const { data: existing, error } = await supabase.from("conversations")
      .select("id").eq("id", conversationId).eq("user_id", userId).maybeSingle();
    if (error) return json({ error: "CONVERSATION_LOOKUP_FAILED", message: "Images were found, but the chat could not be checked." }, 500);
    if (!existing) conversationId = null;
  }

  if (!conversationId) {
    const { data: created, error } = await supabase.from("conversations")
      .insert({ user_id: userId, title: ("Images: " + searchQuery).slice(0, 72) })
      .select("id").single();
    if (error || !created) {
      return json({ error: "CONVERSATION_CREATE_FAILED", message: "Images were found, but the conversation could not be saved." }, 500);
    }
    conversationId = created.id;
  }

  const { error: userSaveError } = await supabase.from("messages").insert({
    conversation_id: conversationId, user_id: userId, role: "user", content: "Find internet images: " + prompt
  });
  if (userSaveError) {
    return json({ error: "MESSAGE_SAVE_FAILED", message: "Images were found, but the request could not be saved." }, 500);
  }

  const marker = "[[PHOENIX_INTERNET_IMAGES:" + JSON.stringify(results) + "]]";
  const { error: assistantSaveError } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    user_id: userId,
    role: "assistant",
    content: "Here are real images I found online for: " + searchQuery + "\n\n" + marker
  });
  if (assistantSaveError) {
    return json({ error: "IMAGE_SAVE_FAILED", message: "Images were found, but could not be saved to chat history." }, 500);
  }

  await supabase.from("conversations").update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId).eq("user_id", userId);

  return json({
    conversation_id: conversationId,
    reply: "Here are real images I found online for: " + searchQuery,
    results,
    total: Number(payload?.result_count || results.length),
    provider: "Openverse"
  });
});