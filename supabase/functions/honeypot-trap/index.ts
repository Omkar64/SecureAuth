import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Honeypot endpoint — when accessed, logs the access as a critical event,
// records the IP, and (if authenticated) flags the user. Auto-blocks the IP
// after access since legitimate users have no reason to hit this.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || req.headers.get("cf-connecting-ip") || "unknown";
    const userAgent = req.headers.get("user-agent") || "";

    let body: any = {};
    try { body = await req.json(); } catch { /* no body */ }
    const { path_accessed, device_fingerprint } = body;

    // Try to identify user
    let userId: string | null = null;
    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      try {
        const supabaseUser = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
        });
        const { data: { user } } = await supabaseUser.auth.getUser();
        if (user) userId = user.id;
      } catch { /* unauthenticated honeypot hit */ }
    }

    // Log honeypot access
    await supabaseAdmin.from("honeypot_access_logs").insert({
      ip_address: clientIp,
      user_agent: userAgent,
      path_accessed: path_accessed || "unknown",
      user_id: userId,
      device_fingerprint: device_fingerprint || null,
      metadata: { headers: { "user-agent": userAgent } },
    });

    // Critical security alert
    await supabaseAdmin.from("security_alerts").insert({
      user_id: userId,
      alert_type: "honeypot_triggered",
      severity: "critical",
      message: `Honeypot triggered at "${path_accessed}" from IP ${clientIp}. Likely intrusion attempt.`,
      metadata: { ip: clientIp, path: path_accessed, user_agent: userAgent },
    });

    // Auto-block the IP
    await supabaseAdmin.from("blocked_ips").upsert(
      {
        ip_address: clientIp,
        reason: `Honeypot trigger at ${path_accessed}`,
      },
      { onConflict: "ip_address" }
    );

    // If user authenticated, lock account
    if (userId) {
      await supabaseAdmin.from("profiles").update({
        is_locked: true,
        locked_until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }).eq("user_id", userId);

      await supabaseAdmin.from("active_sessions").update({
        is_active: false,
      }).eq("user_id", userId);
    }

    await supabaseAdmin.from("security_audit_logs").insert({
      user_id: userId,
      action: "honeypot_triggered",
      ip_address: clientIp,
      device: userAgent,
      metadata: { path: path_accessed, auto_blocked: true },
    });

    // Return generic 404 to not reveal honeypot
    return new Response(JSON.stringify({ error: "Not Found" }),
      { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("Honeypot error:", err);
    return new Response(JSON.stringify({ error: "Not Found" }),
      { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
