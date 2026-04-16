import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Sends a real email OTP via Supabase Auth's built-in OTP system.
// Uses the user's existing authenticated session to look up their email,
// then triggers Supabase to email a 6-digit code (template managed by Supabase).
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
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

    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user || !user.email) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Check lock
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("is_locked, email")
      .eq("user_id", user.id)
      .single();

    if (profile?.is_locked) {
      return new Response(
        JSON.stringify({ error: "Account is locked" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limit: only one OTP send per 30s per user
    const thirtySecAgo = new Date(Date.now() - 30_000).toISOString();
    const { count: recentSends } = await supabaseAdmin
      .from("login_logs")
      .select("id", { count: "exact" })
      .eq("user_id", user.id)
      .eq("status", "otp_sent")
      .gte("created_at", thirtySecAgo);

    if (recentSends !== null && recentSends >= 1) {
      return new Response(
        JSON.stringify({ error: "Please wait before requesting another code" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Use Supabase Auth's built-in email OTP — sends real email via Supabase
    const { error: otpError } = await supabaseAdmin.auth.signInWithOtp({
      email: user.email,
      options: {
        shouldCreateUser: false,
      },
    });

    if (otpError) {
      console.error("Failed to send OTP:", otpError);
      return new Response(
        JSON.stringify({ error: otpError.message || "Failed to send OTP" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log OTP send
    await supabaseAdmin.from("login_logs").insert({
      user_id: user.id,
      email: user.email,
      status: "otp_sent",
      user_agent: req.headers.get("user-agent") || "",
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: "Verification code sent to your email",
      }),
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
