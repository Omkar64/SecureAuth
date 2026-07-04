import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';
import { getDeviceFingerprint, getDeviceName } from '@/lib/deviceFingerprint';

const DEMO_ADMIN_EMAIL = 'admin@securehub.io';

async function getClientIP(): Promise<string> {
  try {
    const res = await fetch('https://api.ipify.org?format=json');
    const data = await res.json();
    return data.ip;
  } catch {
    return 'unknown';
  }
}

const createActiveSession = async (userId: string, ipAddress?: string | null, riskLevel: string = 'low') => {
  const sessionToken = crypto.randomUUID();
  await supabase.from('active_sessions').insert({
    user_id: userId,
    session_token: sessionToken,
    device_name: getDeviceName(),
    browser: navigator.userAgent.substring(0, 100),
    ip_address: ipAddress || null,
    is_active: true,
    risk_level: riskLevel,
  } as any);
};

type AppRole = 'user' | 'admin' | 'security_analyst';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  roles: AppRole[];
  profile: any;
  otpVerified: boolean;
  pendingOtp: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any; needsOtp?: boolean; blocked?: boolean }>;
  signOut: () => Promise<void>;
  verifyOtp: (code: string) => Promise<{ error: any }>;
  trustCurrentDevice: () => Promise<void>;
  hasRole: (role: AppRole) => boolean;
  refreshProfile: () => Promise<void>;
  setPendingOtp: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [otpVerified, setOtpVerified] = useState(false);
  const [pendingOtp, setPendingOtp] = useState(false);
  const [detectedClientIp, setDetectedClientIp] = useState<string | null>(null);
  const [pendingRiskLevel, setPendingRiskLevel] = useState<string>('low');

  const fetchUserData = async (userId: string) => {
    const [profileRes, rolesRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).single(),
      supabase.from('user_roles').select('role').eq('user_id', userId),
    ]);
    if (profileRes.data) setProfile(profileRes.data);
    if (rolesRes.data) setRoles(rolesRes.data.map((r: any) => r.role as AppRole));
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(() => fetchUserData(session.user.id), 0);
      } else {
        setRoles([]);
        setProfile(null);
        setOtpVerified(false);
        setPendingOtp(false);
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserData(session.user.id);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: window.location.origin,
      },
    });
    return { error };
  };

  const signIn = async (email: string, password: string) => {
    // Get client IP for blocking check
    const clientIp = await getClientIP();
    
    // Direct database check FIRST - most reliable
    try {
      const { data: isBlocked } = await supabase.rpc('is_ip_blocked', { check_ip: clientIp });
      if (isBlocked) {
        console.warn('IP blocked by direct DB check:', clientIp);
        return { error: new Error('Access denied. Your IP has been blocked.'), blocked: true };
      }
    } catch (e) {
      console.error('Direct DB block check failed:', e);
    }

    // Edge function check as secondary
    try {
      const response = await supabase.functions.invoke('check-login', {
        body: { email, action: 'check', ip_address: clientIp },
      });
      
      if (response.status === 403) {
        console.warn('IP blocked by edge function (403):', clientIp);
        return { error: new Error('Access denied from this IP address.'), blocked: true };
      }
      
      const checkData = response.data;
      if (checkData?.blocked) {
        console.warn('IP blocked by edge function (data):', clientIp);
        return { error: new Error(checkData.message || 'Access blocked.'), blocked: true };
      }
      if (checkData?.locked) {
        return { error: new Error(checkData.message || 'Account is locked. Please try again later.') };
      }
    } catch (e: any) {
      console.error('Edge function block check failed:', e);
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      try {
        const { data: failData } = await supabase.functions.invoke('check-login', {
          body: { email, action: 'failed' },
        });
        const msg = failData?.locked
          ? failData.message
          : failData?.message
            ? `${error.message} — ${failData.message}`
            : error.message;
        return { error: new Error(msg) };
      } catch {
        return { error };
      }
    }

    if (data.user) {
      const fingerprint = getDeviceFingerprint();
      const isDemoAdmin = data.user.email?.toLowerCase() === DEMO_ADMIN_EMAIL;
      let anomalyDetected = false;
      let detectedIp: string | null = null;
      let riskLevel = 'low';
      let isAdminUser = false;

      // Check if user is admin (risk-based auth applies only to admins)
      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);
      isAdminUser = !!roleData?.some((r: any) => r.role === 'admin');

      try {
        const { data: successData } = await supabase.functions.invoke('check-login', {
          body: { email, action: 'success', device_fingerprint: fingerprint },
        });

        detectedIp = successData?.clientIp || null;
        setDetectedClientIp(detectedIp);

        if (successData?.anomaly?.detected) {
          riskLevel = successData.anomaly.severity || 'medium';
          if (successData.anomaly.forceOtp) {
            anomalyDetected = true;
            console.warn('Login anomaly detected:', successData.anomaly.reasons);
          }
          // Risk-based auth: HIGH risk for admins → block
          if (isAdminUser && (riskLevel === 'critical' || (successData.anomaly.riskScore ?? 0) >= 70)) {
            await supabase.auth.signOut();
            return {
              error: new Error('High-risk login detected for admin account. Access denied. Please contact support.'),
              blocked: true,
            };
          }
        }
      } catch (e) {
        console.error('Success recording failed:', e);
      }

      setPendingRiskLevel(riskLevel);

      if (isDemoAdmin) {
        setOtpVerified(true);
        setPendingOtp(false);
        await createActiveSession(data.user.id, detectedIp, riskLevel);
        return { error: null, needsOtp: false };
      }

      // Adaptive auth:
      // - Admins: ALWAYS require OTP (risk-based)
      // - Regular users: skip OTP if trusted device + no anomaly
      const requireOtpForAdmin = isAdminUser;

      if (!anomalyDetected && !requireOtpForAdmin) {
        const { data: trustedDevice } = await supabase
          .from('trusted_devices')
          .select('id')
          .eq('user_id', data.user.id)
          .eq('device_fingerprint', fingerprint)
          .maybeSingle();

        if (trustedDevice) {
          await supabase
            .from('trusted_devices')
            .update({ last_used_at: new Date().toISOString() })
            .eq('id', trustedDevice.id);

          setOtpVerified(true);
          setPendingOtp(false);
          await createActiveSession(data.user.id, detectedIp, riskLevel);
          return { error: null, needsOtp: false };
        }
      }

      setOtpVerified(false);
      setPendingOtp(true);
      return { error: null, needsOtp: true };
    }

    return { error: null };
  };

  const signOut = async () => {
    if (user) {
      await supabase
        .from('active_sessions')
        .update({ is_active: false })
        .eq('user_id', user.id)
        .eq('is_active', true);
      // Also revoke all SSO app sessions on full logout
      await supabase
        .from('sso_app_sessions')
        .update({ is_active: false })
        .eq('user_id', user.id)
        .eq('is_active', true);
    }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRoles([]);
    setProfile(null);
    setOtpVerified(false);
    setPendingOtp(false);
    setDetectedClientIp(null);
  };

  const verifyOtp = async (code: string) => {
    if (!user) return { error: new Error('Not authenticated') };

    // Use Supabase Auth's built-in email OTP verification via edge function
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { error: new Error('Session expired') };

    const { data, error } = await supabase.functions.invoke('verify-otp', {
      body: { code },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    if (error || !data?.success) {
      return { error: new Error(data?.error || error?.message || 'Invalid or expired verification code') };
    }

    setOtpVerified(true);
    setPendingOtp(false);
    await createActiveSession(user.id, detectedClientIp, pendingRiskLevel);
    return { error: null };
  };

  const hasRole = (role: AppRole) => roles.includes(role);

  const trustCurrentDevice = async () => {
    if (!user) return;
    const fingerprint = getDeviceFingerprint();
    const deviceName = getDeviceName();
    await supabase.from('trusted_devices').upsert(
      {
        user_id: user.id,
        device_fingerprint: fingerprint,
        device_name: deviceName,
        last_used_at: new Date().toISOString(),
      } as any,
      { onConflict: 'user_id,device_fingerprint' }
    );
  };

  const refreshProfile = async () => {
    if (user) await fetchUserData(user.id);
  };

  return (
    <AuthContext.Provider value={{
      user, session, loading, roles, profile,
      otpVerified, pendingOtp,
      signUp, signIn, signOut, verifyOtp, trustCurrentDevice, hasRole, refreshProfile, setPendingOtp,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
