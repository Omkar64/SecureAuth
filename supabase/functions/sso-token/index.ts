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
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY")!;
    const signingSecret = supabaseServiceKey;

    const body = await req.json().catch(() => ({}));
    const { grant_type, code, client_id, client_secret } = body as Record<string, string>;

    if (grant_type !== "authorization_code") {
      return new Response(
        JSON.stringify({ error: "unsupported_grant_type" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!code) {
      return new Response(
        JSON.stringify({ error: "Missing authorization code" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Look up the authorization code first (it tells us which application)
    const { data: authCode, error: codeError } = await adminClient
      .from("sso_authorization_codes")
      .select("*")
      .eq("code", code)
      .maybeSingle();

    if (codeError || !authCode) {
      return new Response(
        JSON.stringify({ error: "invalid_grant", details: "Authorization code not found" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (authCode.used) {
      return new Response(
        JSON.stringify({ error: "invalid_grant", details: "Authorization code already used" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new Date(authCode.expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ error: "invalid_grant", details: "Authorization code expired" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Load the application
    const { data: app, error: appError } = await adminClient
      .from("sso_applications")
      .select("*")
      .eq("id", authCode.application_id)
      .eq("is_active", true)
      .single();

    if (appError || !app) {
      return new Response(
        JSON.stringify({ error: "invalid_client", details: "Application not active" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // AUTHENTICATION:
    // - Server-to-server: client_id + client_secret (standard OAuth2)
    // - Browser flow (internal demo): bearer token of the user who authorized,
    //   AND the user must match authCode.user_id
    let authenticated = false;

    if (client_id && client_secret) {
      if (client_id === app.client_id && client_secret === app.client_secret) {
        authenticated = true;
      }
    }

    if (!authenticated) {
      const authHeader = req.headers.get("Authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const userClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
        });
        const { data: { user }, error: userErr } = await userClient.auth.getUser();
        if (!userErr && user && user.id === authCode.user_id) {
          authenticated = true;
        }
      }
    }

    if (!authenticated) {
      return new Response(
        JSON.stringify({ error: "invalid_client", details: "Provide client_secret or a valid bearer token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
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
      aud: app.client_id,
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

    // Audit
    await adminClient.from("security_audit_logs").insert({
      user_id: authCode.user_id,
      action: "sso_token_issued",
      metadata: { application_name: app.application_name, client_id: app.client_id },
    });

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
    console.error("sso-token error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message || "internal_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
