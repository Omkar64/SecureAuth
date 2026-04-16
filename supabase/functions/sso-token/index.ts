import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Simple JWT-like token creation using HMAC
async function createSignedToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" })).replace(/=/g, "");
  const body = btoa(JSON.stringify(payload)).replace(/=/g, "");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${header}.${body}`));
  const sig = btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${header}.${body}.${sig}`;
}

async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const signingSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; // Use as signing key

    const { grant_type, code, client_id, client_secret, redirect_uri } = await req.json();

    if (grant_type !== "authorization_code") {
      return new Response(
        JSON.stringify({ error: "unsupported_grant_type" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!code || !client_id || !client_secret) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Validate application credentials
    const { data: app, error: appError } = await adminClient
      .from("sso_applications")
      .select("*")
      .eq("client_id", client_id)
      .eq("client_secret", client_secret)
      .eq("is_active", true)
      .single();

    if (appError || !app) {
      return new Response(
        JSON.stringify({ error: "invalid_client" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Find and validate authorization code
    const { data: authCode, error: codeError } = await adminClient
      .from("sso_authorization_codes")
      .select("*")
      .eq("code", code)
      .eq("application_id", app.id)
      .eq("used", false)
      .single();

    if (codeError || !authCode) {
      return new Response(
        JSON.stringify({ error: "invalid_grant" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check expiration
    if (new Date(authCode.expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ error: "authorization_code_expired" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Mark code as used
    await adminClient
      .from("sso_authorization_codes")
      .update({ used: true })
      .eq("id", authCode.id);

    // Get user profile and roles
    const { data: profile } = await adminClient
      .from("profiles")
      .select("*")
      .eq("user_id", authCode.user_id)
      .single();

    const { data: roles } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", authCode.user_id);

    const userRoles = roles?.map((r: any) => r.role) || ["user"];

    // Create signed JWT access token
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = 3600; // 1 hour
    const tokenPayload = {
      sub: authCode.user_id,
      iss: "secureauth-idp",
      aud: client_id,
      iat: now,
      exp: now + expiresIn,
      email: profile?.email,
      name: profile?.full_name,
      roles: userRoles,
      scopes: authCode.scopes,
      session_id: crypto.randomUUID(),
    };

    const accessToken = await createSignedToken(tokenPayload, signingSecret);
    const tokenHash = await hashToken(accessToken);

    // Store token record
    await adminClient.from("sso_tokens").insert({
      token_hash: tokenHash,
      user_id: authCode.user_id,
      application_id: app.id,
      scopes: authCode.scopes,
      expires_at: new Date((now + expiresIn) * 1000).toISOString(),
    });

    // Update app session
    await adminClient.from("sso_app_sessions").upsert(
      {
        user_id: authCode.user_id,
        application_id: app.id,
        is_active: true,
        last_accessed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,application_id" }
    );

    return new Response(
      JSON.stringify({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: expiresIn,
        scope: authCode.scopes.join(" "),
        user: {
          id: authCode.user_id,
          email: profile?.email,
          name: profile?.full_name,
          roles: userRoles,
        },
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
