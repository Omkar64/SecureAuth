import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Verifies the 6-digit OTP code we generated and stored hashed in otp_codes.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { code } = await req.json();
    if (!code || typeof code !== "string" || code.length !== 6) {
      return new Response(
        JSON.stringify({ error: "Invalid code format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabaseUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user } } = await supabaseUser.auth.getUser();
    if (!user || !user.email) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Hash the submitted code
    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(code));
    const codeHash = Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

    // Find the most recent unused OTP for this user
    const { data: otpRow, error: lookupErr } = await supabaseAdmin
      .from("otp_codes")
      .select("*")
      .eq("user_id", user.id)
      .eq("used", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupErr || !otpRow) {
      await supabaseAdmin.from("login_logs").insert({
        user_id: user.id,
        email: user.email,
        status: "otp_failed",
        failure_reason: "No active OTP — request a new code",
        user_agent: req.headers.get("user-agent") || "",
      });
      return new Response(
        JSON.stringify({ error: "Code expired or not found. Please request a new one." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Lockout: max 5 attempts
    if ((otpRow.attempts ?? 0) >= 5) {
      await supabaseAdmin.from("otp_codes").update({ used: true }).eq("id", otpRow.id);
      return new Response(
        JSON.stringify({ error: "Too many attempts. Please request a new code." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Compare hashes
    if (otpRow.code !== codeHash) {
      await supabaseAdmin
        .from("otp_codes")
        .update({ attempts: (otpRow.attempts ?? 0) + 1 })
        .eq("id", otpRow.id);

      await supabaseAdmin.from("login_logs").insert({
        user_id: user.id,
        email: user.email,
        status: "otp_failed",
        failure_reason: "Invalid code",
        user_agent: req.headers.get("user-agent") || "",
      });

      return new Response(
        JSON.stringify({ error: "Invalid verification code" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Mark code used
    await supabaseAdmin.from("otp_codes").update({ used: true }).eq("id", otpRow.id);

    // Log success
    await supabaseAdmin.from("login_logs").insert({
      user_id: user.id,
      email: user.email,
      status: "otp_verified",
      user_agent: req.headers.get("user-agent") || "",
    });

    await supabaseAdmin.from("security_audit_logs").insert({
      user_id: user.id,
      action: "otp_verified",
      device: req.headers.get("user-agent") || "",
      metadata: { method: "email_otp" },
    });

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
