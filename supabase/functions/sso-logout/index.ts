import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify the user is authenticated
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Authentication required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ error: "Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const userId = claimsData.claims.sub;

    const { application_id, logout_all } = await req.json();
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    if (logout_all) {
      // Revoke all tokens for user
      await adminClient
        .from("sso_tokens")
        .update({ revoked: true })
        .eq("user_id", userId);

      // Deactivate all app sessions
      await adminClient
        .from("sso_app_sessions")
        .update({ is_active: false })
        .eq("user_id", userId);

      // Log
      await adminClient.from("security_audit_logs").insert({
        user_id: userId,
        action: "sso_logout_all",
        metadata: {},
      });

      return new Response(
        JSON.stringify({ success: true, message: "Logged out from all applications" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!application_id) {
      return new Response(
        JSON.stringify({ error: "application_id required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Revoke tokens for specific app
    await adminClient
      .from("sso_tokens")
      .update({ revoked: true })
      .eq("user_id", userId)
      .eq("application_id", application_id);

    // Deactivate app session
    await adminClient
      .from("sso_app_sessions")
      .update({ is_active: false })
      .eq("user_id", userId)
      .eq("application_id", application_id);

    // Get app name for logging
    const { data: app } = await adminClient
      .from("sso_applications")
      .select("application_name")
      .eq("id", application_id)
      .single();

    await adminClient.from("security_audit_logs").insert({
      user_id: userId,
      action: "sso_logout_app",
      metadata: { application_name: app?.application_name, application_id },
    });

    return new Response(
      JSON.stringify({ success: true, message: `Logged out from ${app?.application_name || "application"}` }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
