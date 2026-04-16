import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_LOCK_DURATION_MINUTES = 15;
const RAPID_LOGIN_WINDOW_MS = 60_000;
const RAPID_LOGIN_THRESHOLD = 3;
const UNUSUAL_HOURS_START = 2;
const UNUSUAL_HOURS_END = 5;

interface AnomalyResult {
  isSuspicious: boolean;
  reasons: string[];
  severity: "low" | "medium" | "high" | "critical";
  forceOtp: boolean;
  riskScore: number;
}

interface GeoData {
  city: string | null;
  country: string | null;
  lat: number | null;
  lon: number | null;
}

async function getGeoLocation(ip: string): Promise<GeoData> {
  const empty: GeoData = { city: null, country: null, lat: null, lon: null };
  if (!ip || ip === "unknown" || ip.startsWith("127.") || ip.startsWith("192.168.") || ip.startsWith("10.")) {
    return empty;
  }
  try {
    const res = await fetch(`http://ip-api.com/json/${ip}?fields=status,city,country,lat,lon`, {
      signal: AbortSignal.timeout(3000),
    });
    const data = await res.json();
    if (data.status === "success") {
      return { city: data.city, country: data.country, lat: data.lat, lon: data.lon };
    }
  } catch (e) {
    console.error("Geo lookup failed:", e);
  }
  return empty;
}

async function loadPolicies(supabaseAdmin: any): Promise<Record<string, string>> {
  const { data } = await supabaseAdmin.from("security_policies").select("policy_key, policy_value");
  const policies: Record<string, string> = {};
  if (data) {
    for (const row of data) policies[row.policy_key] = row.policy_value;
  }
  return policies;
}

function getPolicy(policies: Record<string, string>, key: string, defaultVal: number): number {
  const v = policies[key];
  return v ? parseInt(v, 10) || defaultVal : defaultVal;
}

async function detectAnomalies(
  supabaseAdmin: any,
  profile: any,
  clientIp: string,
  userAgent: string,
  deviceFingerprint: string | null,
  geo: GeoData,
): Promise<AnomalyResult> {
  const anomalies: string[] = [];
  let forceOtp = false;
  let riskScore = 0;

  // 1. New device detection
  if (deviceFingerprint) {
    const { data: trustedDevice } = await supabaseAdmin
      .from("trusted_devices").select("id")
      .eq("user_id", profile.user_id).eq("device_fingerprint", deviceFingerprint).maybeSingle();
    if (!trustedDevice) {
      const { data: anyDevices } = await supabaseAdmin
        .from("trusted_devices").select("id").eq("user_id", profile.user_id).limit(1);
      if (anyDevices && anyDevices.length > 0) {
        anomalies.push("Login from unrecognized device");
        forceOtp = true;
        riskScore += 20;
      }
    } else {
      riskScore -= 20; // trusted device bonus
    }
  }

  // 2. New IP / location detection
  const { data: recentIpLogs } = await supabaseAdmin
    .from("login_logs").select("id")
    .eq("user_id", profile.user_id).eq("ip_address", clientIp).eq("status", "success").limit(1);

  if (!recentIpLogs || recentIpLogs.length === 0) {
    const { data: anyLogs } = await supabaseAdmin
      .from("login_logs").select("id").eq("user_id", profile.user_id).eq("status", "success").limit(1);
    if (anyLogs && anyLogs.length > 0) {
      anomalies.push(`Login from new IP address: ${clientIp}`);
      forceOtp = true;
      riskScore += 15;
    }
  }

  // 3. Geo-location anomaly — different country from recent logins
  if (geo.country) {
    const { data: recentGeo } = await supabaseAdmin
      .from("login_logs").select("geo_country")
      .eq("user_id", profile.user_id).eq("status", "success")
      .not("geo_country", "is", null)
      .order("created_at", { ascending: false }).limit(5);
    if (recentGeo && recentGeo.length > 0) {
      const knownCountries = [...new Set(recentGeo.map((r: any) => r.geo_country))];
      if (!knownCountries.includes(geo.country)) {
        anomalies.push(`Login from new country: ${geo.country} (${geo.city || "unknown city"})`);
        forceOtp = true;
        riskScore += 30;
      }
    }
  }

  // 4. Unusual login time
  const currentHour = new Date().getUTCHours();
  if (currentHour >= UNUSUAL_HOURS_START && currentHour < UNUSUAL_HOURS_END) {
    anomalies.push(`Login at unusual hour (${currentHour}:00 UTC)`);
    riskScore += 10;
  }

  // 5. Rapid login attempts
  const windowStart = new Date(Date.now() - RAPID_LOGIN_WINDOW_MS).toISOString();
  const { count: rapidCount } = await supabaseAdmin
    .from("login_logs").select("id", { count: "exact" })
    .eq("email", profile.email).gte("created_at", windowStart);
  if (rapidCount !== null && rapidCount >= RAPID_LOGIN_THRESHOLD) {
    anomalies.push(`Rapid login attempts: ${rapidCount} in the last minute`);
    forceOtp = true;
    riskScore += 40;
  }

  // 6. Different user-agent
  if (userAgent) {
    const { data: recentLogins } = await supabaseAdmin
      .from("login_logs").select("user_agent")
      .eq("user_id", profile.user_id).eq("status", "success")
      .order("created_at", { ascending: false }).limit(5);
    if (recentLogins && recentLogins.length > 0) {
      const knownAgents = recentLogins.map((l: any) => l.user_agent).filter(Boolean);
      if (knownAgents.length > 0 && !knownAgents.includes(userAgent)) {
        anomalies.push("Login from new browser/user-agent");
        riskScore += 10;
      }
    }
  }

  // Clamp risk score
  riskScore = Math.max(0, Math.min(100, riskScore));

  let severity: AnomalyResult["severity"] = "low";
  if (anomalies.length >= 3 || riskScore >= 70) severity = "critical";
  else if (anomalies.length === 2 || riskScore >= 50) severity = "high";
  else if (anomalies.length === 1 || riskScore >= 30) severity = "medium";

  return { isSuspicious: anomalies.length > 0, reasons: anomalies, severity, forceOtp, riskScore };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, action, ip_address, device_fingerprint } = await req.json();
    if (!email || !action) {
      return new Response(JSON.stringify({ error: "Missing email or action" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Load dynamic policies
    const policies = await loadPolicies(supabaseAdmin);
    const MAX_ATTEMPTS = getPolicy(policies, "max_login_attempts", DEFAULT_MAX_ATTEMPTS);
    const LOCK_DURATION_MINUTES = getPolicy(policies, "lock_duration_minutes", DEFAULT_LOCK_DURATION_MINUTES);

    const clientIp = ip_address || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("cf-connecting-ip") || "unknown";
    const userAgent = req.headers.get("user-agent") || "";

    // ── Check if IP is blocked ──
    const { data: blockedIp } = await supabaseAdmin
      .from("blocked_ips").select("id, reason").eq("ip_address", clientIp).maybeSingle();

    if (blockedIp) {
      await supabaseAdmin.from("security_audit_logs").insert({
        action: "login_blocked_ip", ip_address: clientIp, device: userAgent,
        metadata: { email, reason: blockedIp.reason },
      });
      const { data: blockedProfile } = await supabaseAdmin
        .from("profiles").select("user_id").eq("email", email).maybeSingle();
      if (blockedProfile) {
        await supabaseAdmin.from("security_alerts").insert({
          user_id: blockedProfile.user_id, alert_type: "blocked_ip_login", severity: "high",
          message: `Login attempt from blocked IP ${clientIp}. Reason: ${blockedIp.reason}`,
          metadata: { ip: clientIp, email },
        });
      }
      return new Response(JSON.stringify({ blocked: true, message: "Access denied from this IP address." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Rate limiting per IP ──
    const rateLimitPerMinute = getPolicy(policies, "rate_limit_per_minute", 10);
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const { count: ipAttempts } = await supabaseAdmin
      .from("login_logs").select("id", { count: "exact" })
      .eq("ip_address", clientIp).gte("created_at", oneMinAgo);

    if (ipAttempts !== null && ipAttempts >= rateLimitPerMinute) {
      await supabaseAdmin.from("security_audit_logs").insert({
        action: "rate_limit_exceeded", ip_address: clientIp, device: userAgent,
        metadata: { email, attempts: ipAttempts, limit: rateLimitPerMinute },
      });
      return new Response(JSON.stringify({
        blocked: true, rateLimited: true,
        message: `Too many requests from this IP. Please wait before trying again.`,
      }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Find profile ──
    const { data: profile } = await supabaseAdmin
      .from("profiles").select("*").eq("email", email).single();

    if (!profile) {
      return new Response(JSON.stringify({ locked: false, attemptsLeft: MAX_ATTEMPTS }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Auto-unlock expired locks ──
    if (profile.is_locked && profile.locked_until) {
      const lockExpiry = new Date(profile.locked_until);
      if (new Date() > lockExpiry) {
        await supabaseAdmin.from("profiles")
          .update({ is_locked: false, failed_login_attempts: 0, locked_until: null })
          .eq("id", profile.id);
        await supabaseAdmin.from("security_audit_logs").insert({
          user_id: profile.user_id, action: "account_unlocked", ip_address: clientIp,
          device: userAgent, metadata: { reason: "auto_unlock_timeout" },
        });
        if (action === "check") {
          return new Response(JSON.stringify({ locked: false, attemptsLeft: MAX_ATTEMPTS }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    }

    // ═══ ACTION: CHECK ═══
    if (action === "check") {
      if (profile.is_locked) {
        const remainingMs = profile.locked_until
          ? new Date(profile.locked_until).getTime() - Date.now() : 0;
        const remainingMinutes = Math.max(0, Math.ceil(remainingMs / 60000));
        return new Response(JSON.stringify({
          locked: true, remainingMinutes,
          message: `Account locked. Try again in ${remainingMinutes} minute${remainingMinutes !== 1 ? "s" : ""}.`,
        }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Check if CAPTCHA should be required
      const captchaThreshold = getPolicy(policies, "captcha_threshold", 3);
      const requireCaptcha = profile.failed_login_attempts >= captchaThreshold;

      return new Response(JSON.stringify({
        locked: false,
        attemptsLeft: MAX_ATTEMPTS - profile.failed_login_attempts,
        requireCaptcha,
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ═══ ACTION: FAILED ═══
    if (action === "failed") {
      const newAttempts = profile.failed_login_attempts + 1;
      const shouldLock = newAttempts >= MAX_ATTEMPTS;

      const updateData: Record<string, unknown> = { failed_login_attempts: newAttempts };
      if (shouldLock) {
        updateData.is_locked = true;
        updateData.locked_until = new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000).toISOString();
      }

      await supabaseAdmin.from("profiles").update(updateData).eq("id", profile.id);

      const isSuspicious = newAttempts >= 3;
      const riskScore = Math.min(100, newAttempts * 20);

      await supabaseAdmin.from("login_logs").insert({
        user_id: profile.user_id, email,
        status: shouldLock ? "blocked" : "failed",
        failure_reason: shouldLock
          ? `Account locked after ${MAX_ATTEMPTS} failed attempts`
          : `Failed attempt ${newAttempts}/${MAX_ATTEMPTS}`,
        is_suspicious: isSuspicious, user_agent: userAgent, ip_address: clientIp,
        risk_score: riskScore, device_fingerprint: device_fingerprint || null,
      });

      await supabaseAdmin.from("security_audit_logs").insert({
        user_id: profile.user_id,
        action: shouldLock ? "account_locked" : "login_failure",
        ip_address: clientIp, device: userAgent,
        metadata: { attempts: newAttempts, email },
      });

      if (isSuspicious) {
        await supabaseAdmin.from("security_alerts").insert({
          user_id: profile.user_id,
          alert_type: shouldLock ? "brute_force_detected" : "suspicious_login",
          severity: shouldLock ? "critical" : "high",
          message: shouldLock
            ? `Brute force attack detected: Account locked after ${MAX_ATTEMPTS} failed attempts from IP ${clientIp}`
            : `Suspicious login activity: ${newAttempts} failed attempts from IP ${clientIp}`,
          metadata: { ip: clientIp, attempts: newAttempts, email },
        });
      }

      const scorePenalty = shouldLock ? -30 : (isSuspicious ? -10 : -5);
      const newScore = Math.max(0, Math.min(100, (profile.security_score || 50) + scorePenalty));
      await supabaseAdmin.from("profiles").update({ security_score: newScore }).eq("id", profile.id);

      // Check if CAPTCHA should now be required
      const captchaThreshold = getPolicy(policies, "captcha_threshold", 3);
      const requireCaptcha = newAttempts >= captchaThreshold;

      if (shouldLock) {
        return new Response(JSON.stringify({
          locked: true, remainingMinutes: LOCK_DURATION_MINUTES, requireCaptcha,
          message: `Account locked after ${MAX_ATTEMPTS} failed attempts. Try again in ${LOCK_DURATION_MINUTES} minutes.`,
        }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      return new Response(JSON.stringify({
        locked: false, attemptsLeft: MAX_ATTEMPTS - newAttempts, requireCaptcha,
        message: `${MAX_ATTEMPTS - newAttempts} attempt${MAX_ATTEMPTS - newAttempts !== 1 ? "s" : ""} remaining before lockout.`,
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ═══ ACTION: SUCCESS ═══
    if (action === "success") {
      await supabaseAdmin.from("profiles")
        .update({ failed_login_attempts: 0, last_login_at: new Date().toISOString() })
        .eq("id", profile.id);

      // Geo-location enrichment
      const geo = await getGeoLocation(clientIp);

      // Run anomaly detection
      const anomaly = await detectAnomalies(
        supabaseAdmin, profile, clientIp, userAgent, device_fingerprint || null, geo
      );

      // Log the login with geo data and risk score
      await supabaseAdmin.from("login_logs").insert({
        user_id: profile.user_id, email, status: "success",
        is_suspicious: anomaly.isSuspicious,
        failure_reason: anomaly.isSuspicious ? `Anomalies: ${anomaly.reasons.join("; ")}` : null,
        user_agent: userAgent, ip_address: clientIp,
        geo_city: geo.city, geo_country: geo.country, geo_lat: geo.lat, geo_lon: geo.lon,
        risk_score: anomaly.riskScore, device_fingerprint: device_fingerprint || null,
      });

      await supabaseAdmin.from("security_audit_logs").insert({
        user_id: profile.user_id,
        action: anomaly.isSuspicious ? "suspicious_login_detected" : "login_success",
        ip_address: clientIp, device: userAgent,
        metadata: {
          email, device_fingerprint, geo,
          anomalies: anomaly.reasons, anomaly_severity: anomaly.severity,
          risk_score: anomaly.riskScore,
        },
      });

      if (anomaly.isSuspicious) {
        await supabaseAdmin.from("security_alerts").insert({
          user_id: profile.user_id, alert_type: "login_anomaly_detected",
          severity: anomaly.severity,
          message: `Login anomaly detected: ${anomaly.reasons.join(". ")}. IP: ${clientIp}`,
          metadata: {
            ip: clientIp, anomalies: anomaly.reasons,
            device_fingerprint, user_agent: userAgent, geo, risk_score: anomaly.riskScore,
          },
        });
        const penalty = anomaly.severity === "critical" ? -20 : anomaly.severity === "high" ? -10 : -5;
        const newScore = Math.max(0, Math.min(100, (profile.security_score || 50) + penalty));
        await supabaseAdmin.from("profiles").update({ security_score: newScore }).eq("id", profile.id);
      } else {
        const newScore = Math.min(100, (profile.security_score || 50) + 2);
        await supabaseAdmin.from("profiles").update({ security_score: newScore }).eq("id", profile.id);
      }

      return new Response(JSON.stringify({
        locked: false, attemptsLeft: MAX_ATTEMPTS,
        anomaly: anomaly.isSuspicious ? {
          detected: true, reasons: anomaly.reasons,
          severity: anomaly.severity, forceOtp: anomaly.forceOtp,
          riskScore: anomaly.riskScore,
        } : null,
        geo,
        clientIp,
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
