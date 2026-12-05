import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://phoenix-ai-black.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://localhost",
  "capacitor://localhost",
  "ionic://localhost"
]);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://phoenix-ai-black.vercel.app";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}

function json(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json({ error: "ORIGIN_NOT_ALLOWED" }, 403, origin);
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405, origin);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return json({ error: "AUTH_REQUIRED", message: "Sign in to PHOENIX AI before generating an image." }, 401, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || (() => {
    try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""; }
    catch { return ""; }
  })();
  if (!supabaseUrl || !supabaseKey) {
    return json({ error: "SUPABASE_NOT_CONFIGURED" }, 503, origin);
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(authorization.slice(7));
  if (authError || !authData.user) {
    return json({ error: "INVALID_SESSION", message: "Your session expired. Sign in again." }, 401, origin);
  }

  let body: { prompt?: unknown };
  try { body = await req.json(); }
  catch { return json({ error: "INVALID_JSON" }, 400, origin); }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return json({ error: "PROMPT_REQUIRED", message: "Describe the image you want to create." }, 422, origin);
  if (prompt.length > 1800) return json({ error: "PROMPT_TOO_LONG", limit: 1800 }, 413, origin);

  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  const apiToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
  if (!accountId || !apiToken) {
    return json({
      error: "IMAGE_PROVIDER_NOT_CONFIGURED",
      message: "Image generation is prepared but needs the Cloudflare Workers AI credentials added securely in Supabase."
    }, 503, origin);
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("phoenix_image_generation_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", authData.user.id)
    .gte("created_at", since);
  if (countError) {
    console.error("PHOENIX_IMAGE_USAGE_CHECK_FAILED", countError.message);
    return json({ error: "USAGE_CHECK_FAILED", message: "Could not verify your image-generation limit. Please retry." }, 503, origin);
  }
  if ((count || 0) >= 5) {
    return json({ error: "DAILY_LIMIT_REACHED", message: "You have reached the PHOENIX limit of 5 generated images in 24 hours. Try again later." }, 429, origin);
  }

  const { error: usageError } = await supabase.from("phoenix_image_generation_usage").insert({
    user_id: authData.user.id
  });
  if (usageError) {
    console.error("PHOENIX_IMAGE_USAGE_RECORD_FAILED", usageError.message);
    return json({ error: "USAGE_RECORD_FAILED", message: "Could not reserve an image-generation request. Please retry." }, 503, origin);
  }

  let providerResponse: Response;
  try {
    providerResponse = await fetch(
      "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/ai/run/@cf/black-forest-labs/flux-1-schnell",
      {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + apiToken,
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ prompt, steps: 4 }),
        signal: AbortSignal.timeout(90000)
      }
    );
  } catch (error) {
    console.error("PHOENIX_CLOUDFLARE_NETWORK_ERROR", error instanceof Error ? error.name : "network_error");
    return json({ error: "IMAGE_PROVIDER_UNAVAILABLE", message: "The image model is temporarily unavailable. Please try again later." }, 502, origin);
  }

  if (!providerResponse.ok) {
    console.error("PHOENIX_CLOUDFLARE_ERROR", providerResponse.status);
    if (providerResponse.status === 429) {
      return json({ error: "PROVIDER_LIMIT_REACHED", message: "The free image-generation quota or provider capacity is temporarily exhausted. Please try again after the quota resets." }, 429, origin);
    }
    return json({ error: "IMAGE_PROVIDER_FAILED", message: "The image provider could not complete this request. Please try again later." }, 502, origin);
  }

  const payload = await providerResponse.json().catch(() => null);
  const image = payload?.result?.image;
  if (typeof image !== "string" || image.length < 1000 || image.length > 8_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    console.error("PHOENIX_IMAGE_INVALID_PROVIDER_RESPONSE");
    return json({ error: "INVALID_IMAGE_RESPONSE", message: "The image provider returned an invalid image. Please retry." }, 502, origin);
  }

  return json({
    image,
    mime_type: "image/jpeg",
    model: "FLUX.1 schnell",
    provider: "Cloudflare Workers AI"
  }, 200, origin);
});