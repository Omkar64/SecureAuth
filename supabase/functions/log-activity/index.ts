import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_THRESHOLD = 100;     // 100 req/min triggers IDS alert

// Logs a user activity event (page view, action, API call, etc.) and runs
// rule-based intrusion detection. Called from the React app whenever the user
// performs a tracked action.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabaseUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user } } = await supabaseUser.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json();
    const { action_type, request_path, device_fingerprint, metadata } = body;

    if (!action_type || typeof action_type !== "string") {
      return new Response(JSON.stringify({ error: "Missing action_type" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || req.headers.get("cf-connecting-ip") || "unknown";

    // Insert activity log
    await supabaseAdmin.from("user_activity_logs").insert({
      user_id: user.id,
      ip_address: clientIp,
      device_fingerprint: device_fingerprint || null,
      action_type,
      request_path: request_path || null,
      metadata: metadata || {},
    });

    // ── IDS RULE 1: Rate limit / DoS detection (>100 req/min from this user)
    const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
    const { count: recentCount } = await supabaseAdmin
      .from("user_activity_logs")
      .select("id", { count: "exact" })
      .eq("user_id", user.id)
      .gte("created_at", windowStart);

    if (recentCount !== null && recentCount >= RATE_LIMIT_THRESHOLD) {
      // Check if we already alerted in this window to avoid spam
      const { count: existingAlert } = await supabaseAdmin
        .from("security_alerts")
        .select("id", { count: "exact" })
        .eq("user_id", user.id)
        .eq("alert_type", "rate_limit_exceeded")
        .gte("created_at", windowStart);

      if (!existingAlert || existingAlert === 0) {
        await supabaseAdmin.from("security_alerts").insert({
          user_id: user.id,
          alert_type: "rate_limit_exceeded",
          severity: "high",
          message: `Rate limit exceeded: ${recentCount} actions in 1 minute from IP ${clientIp}`,
          metadata: { count: recentCount, ip: clientIp, threshold: RATE_LIMIT_THRESHOLD },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        rate_limited: true,
        message: "Activity rate limit exceeded",
      }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("log-activity error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
