import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';
import { getDeviceFingerprint, getDeviceName } from '@/lib/deviceFingerprint';

const createActiveSession = async (userId: string, ipAddress?: string | null) => {
  const sessionToken = crypto.randomUUID();
  await supabase.from('active_sessions').insert({
    user_id: userId,
    session_token: sessionToken,
    device_name: getDeviceName(),
    browser: navigator.userAgent.substring(0, 100),
    ip_address: ipAddress || null,
    is_active: true,
  });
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
  signIn: (email: string, password: string) => Promise<{ error: any; needsOtp?: boolean }>;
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
    // Pre-login: check if account is locked
    try {
      const { data: checkData } = await supabase.functions.invoke('check-login', {
        body: { email, action: 'check' },
      });
      if (checkData?.locked) {
        return { error: new Error(checkData.message || 'Account is locked. Please try again later.') };
      }
    } catch (e) {
      console.error('Lock check failed:', e);
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) {
      // Record failed attempt server-side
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
      // Record success and run anomaly detection
      const fingerprint = getDeviceFingerprint();
      let anomalyDetected = false;
      let detectedIp: string | null = null;

      try {
        const { data: successData } = await supabase.functions.invoke('check-login', {
          body: { email, action: 'success', device_fingerprint: fingerprint },
        });

        detectedIp = successData?.clientIp || null;
        setDetectedClientIp(detectedIp);

        // Check if anomaly detection flagged this login
        if (successData?.anomaly?.detected && successData.anomaly.forceOtp) {
          anomalyDetected = true;
          console.warn('Login anomaly detected:', successData.anomaly.reasons);
        }
      } catch (e) {
        console.error('Success recording failed:', e);
      }

      // Check if this is a trusted device (skip OTP unless anomaly forces it)
      if (!anomalyDetected) {
        const { data: trustedDevice } = await supabase
          .from('trusted_devices')
          .select('id')
          .eq('user_id', data.user.id)
          .eq('device_fingerprint', fingerprint)
          .maybeSingle();

        if (trustedDevice) {
          // Trusted device — update last_used and skip OTP
          await supabase
            .from('trusted_devices')
            .update({ last_used_at: new Date().toISOString() })
            .eq('id', trustedDevice.id);

          setOtpVerified(true);
          setPendingOtp(false);
          await createActiveSession(data.user.id, detectedIp);
          return { error: null, needsOtp: false };
        }
      }

      // Require OTP — either new device, anomaly detected, or not trusted
      setOtpVerified(false);
      setPendingOtp(true);
      return { error: null, needsOtp: true };
    }

    return { error: null };
  };

  const signOut = async () => {
    // Deactivate all active sessions for this user before signing out
    if (user) {
      await supabase
        .from('active_sessions')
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
    
    const { data, error } = await supabase
      .from('otp_codes')
      .select('*')
      .eq('user_id', user.id)
      .eq('code', code)
      .eq('used', false)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      return { error: new Error('Invalid or expired OTP code') };
    }

    await supabase
      .from('otp_codes')
      .update({ used: true })
      .eq('id', data.id);

    // Log OTP verification
    await supabase.from('login_logs').insert({
      user_id: user.id,
      email: user.email,
      status: 'otp_verified',
      user_agent: navigator.userAgent,
    } as any);

    setOtpVerified(true);
    setPendingOtp(false);
    await createActiveSession(user.id, detectedClientIp);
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
