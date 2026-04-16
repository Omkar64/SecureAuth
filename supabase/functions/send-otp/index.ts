import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function generateOTP(): string {
  const digits = "0123456789";
  let otp = "";
  for (let i = 0; i < 6; i++) {
    otp += digits[Math.floor(Math.random() * 10)];
  }
  return otp;
}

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
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");

    if (!anonKey) {
      return new Response(
        JSON.stringify({ error: "Server configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Check if account is locked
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

    // Invalidate existing unused OTPs
    await supabaseAdmin
      .from("otp_codes")
      .update({ used: true })
      .eq("user_id", user.id)
      .eq("used", false);

    // Generate new OTP
    const code = generateOTP();
    const expiresAt = new Date(Date.now() + 60 * 1000).toISOString();

    const { error: insertError } = await supabaseAdmin
      .from("otp_codes")
      .insert({ user_id: user.id, code, expires_at: expiresAt });

    if (insertError) {
      console.error("Failed to insert OTP:", insertError);
      return new Response(
        JSON.stringify({ error: "Failed to generate OTP" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log OTP request
    await supabaseAdmin.from("login_logs").insert({
      user_id: user.id,
      email: user.email,
      status: "otp_required",
      user_agent: req.headers.get("user-agent") || "",
    });

    // Try Resend first
    const resendKey = Deno.env.get("RESEND_API_KEY");
    let emailSent = false;
    let emailError = "";

    if (resendKey && user.email) {
      try {
        const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "SecureAuth <onboarding@resend.dev>";
        console.log(`Sending OTP email to ${user.email} from ${fromEmail}`);

        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [user.email],
            subject: `Your SecureAuth verification code: ${code}`,
            html: `
              <div style="font-family: 'Segoe UI', Arial, sans-serif; background: #0f1219; color: #e0e7ef; padding: 40px; border-radius: 12px; max-width: 480px; margin: 0 auto;">
                <div style="text-align: center; margin-bottom: 32px;">
                  <h1 style="color: #00e699; font-size: 28px; margin: 0; letter-spacing: 2px;">🔐 SecureAuth</h1>
                  <p style="color: #7a8599; font-size: 12px; text-transform: uppercase; letter-spacing: 3px; margin-top: 8px;">Verification Code</p>
                </div>
                <div style="background: #1a1f2e; border: 1px solid #00e699; border-radius: 12px; padding: 32px; text-align: center; margin-bottom: 24px;">
                  <p style="color: #7a8599; font-size: 14px; margin: 0 0 12px;">Your one-time verification code is:</p>
                  <div style="font-size: 42px; letter-spacing: 12px; color: #00e699; font-weight: bold; font-family: 'Courier New', monospace; padding: 12px 0;">${code}</div>
                </div>
                <div style="text-align: center;">
                  <p style="color: #7a8599; font-size: 13px; margin: 0 0 8px;">⏱ This code expires in <strong style="color: #e0e7ef;">60 seconds</strong></p>
                  <p style="color: #555; font-size: 11px; margin: 16px 0 0;">If you didn't request this code, please secure your account immediately.</p>
                </div>
              </div>
            `,
          }),
        });

        const emailBody = await emailRes.text();
        console.log(`Resend response status: ${emailRes.status}, body: ${emailBody}`);

        if (emailRes.ok) {
          emailSent = true;
        } else {
          emailError = emailBody;
          console.error("Resend API error:", emailBody);
        }
      } catch (e) {
        emailError = String(e);
        console.error("Email send exception:", e);
      }
    } else {
      emailError = !resendKey ? "RESEND_API_KEY not configured" : "No user email";
      console.log(`Email not sent: ${emailError}`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        emailSent,
        expiresAt,
        // Show code for testing if email wasn't sent
        ...(emailSent ? {} : { 
          code, 
          message: `Email not sent: ${emailError}. OTP shown for testing.` 
        }),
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
