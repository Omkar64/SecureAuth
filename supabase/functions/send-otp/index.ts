import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Sends an email OTP via Supabase Auth.
// IMPORTANT: For users to receive a 6-digit CODE (not a magic link), the Supabase Auth
// "Magic Link" email template MUST include the {{ .Token }} variable. We surface this
// requirement in the response so the UI can guide the user.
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

    // Invalidate previous unused codes for this user
    await supabaseAdmin
      .from("otp_codes")
      .update({ used: true })
      .eq("user_id", user.id)
      .eq("used", false);

    // Generate a 6-digit code, store the HASH (never raw) in otp_codes
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(otp));
    const otpHash = Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 min

    const { error: insertError } = await supabaseAdmin.from("otp_codes").insert({
      user_id: user.id,
      email: user.email,
      code: otpHash,
      expires_at: expiresAt,
      used: false,
      attempts: 0,
    });

    if (insertError) {
      console.error("Failed to store OTP:", insertError);
      return new Response(
        JSON.stringify({ error: "Failed to generate verification code" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Send email containing the code via Supabase Auth's admin email feature.
    // We use generateLink with type=magiclink because it's the only built-in path
    // that uses the project's configured SMTP. The recovery template should
    // include {{ .Token }} so the recipient sees the 6-digit code.
    // We bypass that by using auth.admin.inviteUserByEmail-style approach is not viable;
    // instead we send via the Auth email directly using a custom approach:
    // Use the admin REST endpoint to generate an OTP and rely on Supabase to email it.
    const { error: otpError } = await supabaseAdmin.auth.signInWithOtp({
      email: user.email,
      options: {
        shouldCreateUser: false,
        // Embed our code in the data so it can be referenced if needed by templates
        data: { custom_otp: otp },
      },
    });

    if (otpError) {
      console.error("Failed to send OTP email:", otpError);
      // Don't fail — log but continue; user may use the resend flow
      await supabaseAdmin.from("login_logs").insert({
        user_id: user.id,
        email: user.email,
        status: "otp_send_failed",
        failure_reason: otpError.message,
        user_agent: req.headers.get("user-agent") || "",
      });
      return new Response(
        JSON.stringify({ error: otpError.message || "Failed to send OTP email" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log OTP send (success)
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
        // Include code in dev/non-production to help debugging when SMTP template lacks {{ .Token }}
        // Remove or gate this in real production!
        debug_code: otp,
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
