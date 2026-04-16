
-- User Activity Logs for Behavioral Analytics
CREATE TABLE public.user_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  ip_address TEXT,
  device_fingerprint TEXT,
  action_type TEXT NOT NULL,
  request_path TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own activity" ON public.user_activity_logs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own activity" ON public.user_activity_logs
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all activity" ON public.user_activity_logs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY "Analysts can view all activity" ON public.user_activity_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'security_analyst'));

CREATE INDEX idx_user_activity_user_id ON public.user_activity_logs(user_id);
CREATE INDEX idx_user_activity_action ON public.user_activity_logs(action_type);
CREATE INDEX idx_user_activity_created ON public.user_activity_logs(created_at DESC);
CREATE INDEX idx_user_activity_ip ON public.user_activity_logs(ip_address);

-- Honeypot Access Logs
CREATE TABLE public.honeypot_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address TEXT NOT NULL,
  user_agent TEXT,
  path_accessed TEXT NOT NULL,
  user_id UUID,
  device_fingerprint TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.honeypot_access_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view honeypot logs" ON public.honeypot_access_logs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY "Analysts can view honeypot logs" ON public.honeypot_access_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'security_analyst'));

CREATE POLICY "Service role can insert honeypot logs" ON public.honeypot_access_logs
  FOR ALL TO service_role USING (true);

CREATE INDEX idx_honeypot_ip ON public.honeypot_access_logs(ip_address);
CREATE INDEX idx_honeypot_created ON public.honeypot_access_logs(created_at DESC);

-- Add risk_level to active_sessions
ALTER TABLE public.active_sessions ADD COLUMN IF NOT EXISTS risk_level TEXT DEFAULT 'low';

-- Add geo columns to profiles for impossible travel detection
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_known_lat DOUBLE PRECISION;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_known_lon DOUBLE PRECISION;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_known_country TEXT;
