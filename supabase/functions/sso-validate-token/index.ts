import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function verifySignedToken(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    // Reconstruct signature for verification
    const expectedKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const expectedSig = await crypto.subtle.sign("HMAC", expectedKey, encoder.encode(`${header}.${body}`));
    const expectedSigStr = btoa(String.fromCharCode(...new Uint8Array(expectedSig))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

    if (sig !== expectedSigStr) return null;

    const payload = JSON.parse(atob(body + "=".repeat((4 - body.length % 4) % 4)));
    
    // Check expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const signingSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const { access_token } = await req.json();

    if (!access_token) {
      return new Response(
        JSON.stringify({ valid: false, error: "access_token is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify JWT signature and expiration
    const payload = await verifySignedToken(access_token, signingSecret);
    if (!payload) {
      return new Response(
        JSON.stringify({ valid: false, error: "Invalid or expired token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify token exists in database and is not revoked
    const tokenHash = await hashToken(access_token);
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const { data: tokenRecord } = await adminClient
      .from("sso_tokens")
      .select("*, sso_applications(application_name, client_id)")
      .eq("token_hash", tokenHash)
      .eq("revoked", false)
      .single();

    if (!tokenRecord) {
      return new Response(
        JSON.stringify({ valid: false, error: "Token revoked or not found" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get fresh user data
    const { data: profile } = await adminClient
      .from("profiles")
      .select("*")
      .eq("user_id", payload.sub as string)
      .single();

    const { data: roles } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", payload.sub as string);

    return new Response(
      JSON.stringify({
        valid: true,
        user: {
          id: payload.sub,
          email: profile?.email || payload.email,
          name: profile?.full_name || payload.name,
          roles: roles?.map((r: any) => r.role) || payload.roles,
          scopes: payload.scopes,
        },
        token: {
          issued_at: payload.iat,
          expires_at: payload.exp,
          issuer: payload.iss,
          audience: payload.aud,
          session_id: payload.session_id,
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ valid: false, error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
