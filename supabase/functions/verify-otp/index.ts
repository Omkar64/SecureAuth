import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Verifies a Supabase Auth email OTP and logs the verification event.
// The user must already be logged in (we identify them via their bearer token);
// we then call Supabase's verifyOtp with type='email' to validate the code.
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

    // Verify the OTP using Supabase Auth (type=email for signInWithOtp codes)
    const verifyClient = createClient(supabaseUrl, anonKey);
    const { data, error } = await verifyClient.auth.verifyOtp({
      email: user.email,
      token: code,
      type: "email",
    });

    if (error || !data?.user) {
      // Log failed attempt
      await supabaseAdmin.from("login_logs").insert({
        user_id: user.id,
        email: user.email,
        status: "otp_failed",
        failure_reason: error?.message || "Invalid OTP",
        user_agent: req.headers.get("user-agent") || "",
      });

      return new Response(
        JSON.stringify({ error: "Invalid or expired verification code" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log successful verification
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
