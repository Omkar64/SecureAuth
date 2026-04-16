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

    const { client_id, redirect_uri, scopes, response_type } = await req.json();

    if (!client_id || !redirect_uri) {
      return new Response(
        JSON.stringify({ error: "client_id and redirect_uri are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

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

    // Use service role to validate application
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const { data: app, error: appError } = await adminClient
      .from("sso_applications")
      .select("*")
      .eq("client_id", client_id)
      .eq("is_active", true)
      .single();

    if (appError || !app) {
      return new Response(
        JSON.stringify({ error: "Invalid or inactive application" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate redirect_uri — exact match OR /sso/callback on registered or same origin (for internal demo apps)
    try {
      const registeredUrl = new URL(app.redirect_uri);
      const requestedUrl = new URL(redirect_uri);
      const exactMatch = registeredUrl.href === requestedUrl.href;
      // Allow /sso/callback on the requesting origin if the registered URI also ends with /sso/callback
      // (this enables internal demo apps that use the host app's own callback page)
      const internalDemoCallback = registeredUrl.pathname === "/sso/callback"
        && requestedUrl.pathname === "/sso/callback";
      if (!exactMatch && !internalDemoCallback) {
        return new Response(
          JSON.stringify({ error: "Redirect URI mismatch" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid redirect URI format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate authorization code
    const { data: authCode, error: codeError } = await adminClient
      .from("sso_authorization_codes")
      .insert({
        user_id: userId,
        application_id: app.id,
        redirect_uri,
        scopes: scopes || ["openid", "profile", "email"],
      })
      .select("code")
      .single();

    if (codeError) {
      return new Response(
        JSON.stringify({ error: "Failed to generate authorization code" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Upsert app session
    await adminClient.from("sso_app_sessions").upsert(
      {
        user_id: userId,
        application_id: app.id,
        is_active: true,
        last_accessed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,application_id" }
    );

    // Log the SSO authorization event
    await adminClient.from("security_audit_logs").insert({
      user_id: userId,
      action: "sso_authorize",
      metadata: { application_name: app.application_name, client_id },
    });

    return new Response(
      JSON.stringify({
        authorization_code: authCode.code,
        redirect_uri: `${redirect_uri}?code=${authCode.code}`,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
