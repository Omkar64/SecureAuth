
-- Create app_role enum
CREATE TYPE public.app_role AS ENUM ('user', 'admin', 'security_analyst');

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  is_locked BOOLEAN NOT NULL DEFAULT false,
  locked_until TIMESTAMP WITH TIME ZONE,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  last_login_at TIMESTAMP WITH TIME ZONE,
  security_score INTEGER NOT NULL DEFAULT 50,
  password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create login_logs table
CREATE TABLE public.login_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'blocked', 'otp_required', 'otp_verified')),
  failure_reason TEXT,
  is_suspicious BOOLEAN NOT NULL DEFAULT false,
  geo_city TEXT,
  geo_country TEXT,
  geo_lat DOUBLE PRECISION,
  geo_lon DOUBLE PRECISION,
  risk_score INTEGER DEFAULT 0,
  device_fingerprint TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.login_logs ENABLE ROW LEVEL SECURITY;

-- Create trusted_devices table
CREATE TABLE public.trusted_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  device_fingerprint TEXT NOT NULL,
  device_name TEXT,
  last_used_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_fingerprint)
);

ALTER TABLE public.trusted_devices ENABLE ROW LEVEL SECURITY;

-- Create otp_codes table
CREATE TABLE public.otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;

-- Security Audit Logs table
CREATE TABLE public.security_audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  ip_address TEXT,
  device TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Blocked IPs table
CREATE TABLE public.blocked_ips (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ip_address TEXT NOT NULL UNIQUE,
  reason TEXT,
  blocked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  blocked_by_admin UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;

-- Security alerts table
CREATE TABLE public.security_alerts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;

-- Active sessions table
CREATE TABLE public.active_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_name TEXT,
  browser TEXT,
  ip_address TEXT,
  login_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  last_activity_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  session_token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;

-- Password history table
CREATE TABLE public.password_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.password_history ENABLE ROW LEVEL SECURITY;

-- Security policies configuration table
CREATE TABLE public.security_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_key TEXT NOT NULL UNIQUE,
  policy_value TEXT NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.security_policies ENABLE ROW LEVEL SECURITY;

-- SSO Applications Registry
CREATE TABLE public.sso_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_name text NOT NULL,
  client_id text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  client_secret text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  redirect_uri text NOT NULL,
  allowed_scopes text[] NOT NULL DEFAULT ARRAY['openid', 'profile', 'email'],
  logo_url text,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sso_authorization_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.sso_applications(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['openid', 'profile', 'email'],
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sso_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.sso_applications(id) ON DELETE CASCADE,
  scopes text[] NOT NULL DEFAULT ARRAY['openid', 'profile', 'email'],
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sso_app_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.sso_applications(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  last_accessed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, application_id)
);

ALTER TABLE public.sso_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_authorization_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_app_sessions ENABLE ROW LEVEL SECURITY;

-- ============ FUNCTIONS & TRIGGERS ============

-- Security definer function for role checking
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'admin')
$$;

-- Trigger function for updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile and assign default role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email);
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ RLS POLICIES ============

-- Profiles
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (public.is_admin(auth.uid()));
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can update any profile" ON public.profiles FOR UPDATE USING (public.is_admin(auth.uid()));

-- User roles
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL USING (public.is_admin(auth.uid()));

-- Login logs
CREATE POLICY "Users can view own login logs" ON public.login_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all login logs" ON public.login_logs FOR SELECT USING (public.is_admin(auth.uid()));
CREATE POLICY "Analysts can view all login logs" ON public.login_logs FOR SELECT USING (public.has_role(auth.uid(), 'security_analyst'));
CREATE POLICY "Authenticated can insert own login logs" ON public.login_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Trusted devices
CREATE POLICY "Users can view own devices" ON public.trusted_devices FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own devices" ON public.trusted_devices FOR ALL USING (auth.uid() = user_id);

-- OTP codes
CREATE POLICY "Users can view own OTP" ON public.otp_codes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Authenticated can insert own OTP" ON public.otp_codes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own OTP" ON public.otp_codes FOR UPDATE USING (auth.uid() = user_id);

-- Security audit logs
CREATE POLICY "Admins can view all audit logs" ON public.security_audit_logs FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Analysts can view all audit logs" ON public.security_audit_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'security_analyst'));
CREATE POLICY "Users can view own audit logs" ON public.security_audit_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Authenticated can insert audit logs" ON public.security_audit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Blocked IPs
CREATE POLICY "Admins can manage blocked IPs" ON public.blocked_ips FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Analysts can view blocked IPs" ON public.blocked_ips FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'security_analyst'));

-- Security alerts
CREATE POLICY "Admins can view all alerts" ON public.security_alerts FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Analysts can view all alerts" ON public.security_alerts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'security_analyst'));
CREATE POLICY "Users can view own alerts" ON public.security_alerts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Authenticated can insert own alerts" ON public.security_alerts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own alerts" ON public.security_alerts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Active sessions
CREATE POLICY "Users can view own sessions" ON public.active_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can update own sessions" ON public.active_sessions FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own sessions" ON public.active_sessions FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own sessions" ON public.active_sessions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Password history
CREATE POLICY "Service role only" ON public.password_history FOR ALL TO service_role USING (true);

-- Security policies
CREATE POLICY "Admins can manage security policies" ON public.security_policies FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Authenticated can read security policies" ON public.security_policies FOR SELECT TO authenticated USING (true);

-- SSO policies
CREATE POLICY "Anyone can view active apps" ON public.sso_applications FOR SELECT USING (is_active = true);
CREATE POLICY "Admins can manage apps" ON public.sso_applications FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Users can view own auth codes" ON public.sso_authorization_codes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own auth codes" ON public.sso_authorization_codes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own auth codes" ON public.sso_authorization_codes FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can view own tokens" ON public.sso_tokens FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own tokens" ON public.sso_tokens FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own tokens" ON public.sso_tokens FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all tokens" ON public.sso_tokens FOR ALL USING (public.is_admin(auth.uid()));
CREATE POLICY "Users can manage own app sessions" ON public.sso_app_sessions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all app sessions" ON public.sso_app_sessions FOR SELECT USING (public.is_admin(auth.uid()));

-- ============ INDEXES ============
CREATE INDEX idx_audit_logs_user_id ON public.security_audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON public.security_audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON public.security_audit_logs(created_at DESC);
CREATE INDEX idx_blocked_ips_ip ON public.blocked_ips(ip_address);
CREATE INDEX idx_security_alerts_user_id ON public.security_alerts(user_id);
CREATE INDEX idx_active_sessions_user_id ON public.active_sessions(user_id);
CREATE INDEX idx_password_history_user_id ON public.password_history(user_id);

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.security_audit_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sso_app_sessions;

-- ============ DEFAULT DATA ============
INSERT INTO public.security_policies (policy_key, policy_value, description) VALUES
  ('max_login_attempts', '5', 'Maximum failed login attempts before account lockout'),
  ('lock_duration_minutes', '15', 'Duration in minutes for account lockout'),
  ('otp_expiration_seconds', '60', 'OTP code expiration time in seconds'),
  ('session_timeout_minutes', '15', 'Session inactivity timeout in minutes'),
  ('rate_limit_per_minute', '10', 'Maximum login attempts per IP per minute'),
  ('min_password_length', '8', 'Minimum password length'),
  ('require_uppercase', 'true', 'Require uppercase letters in password'),
  ('require_numbers', 'true', 'Require numbers in password'),
  ('require_special_chars', 'true', 'Require special characters in password'),
  ('captcha_threshold', '3', 'Failed attempts before CAPTCHA is required'),
  ('risk_score_otp_threshold', '50', 'Risk score threshold to force OTP verification');
