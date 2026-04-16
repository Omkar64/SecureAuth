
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

CREATE POLICY "Admins can manage security policies"
  ON public.security_policies FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Authenticated can read security policies"
  ON public.security_policies FOR SELECT
  TO authenticated
  USING (true);

-- Insert default policies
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

-- Add geo-location columns to login_logs
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS geo_city TEXT;
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS geo_country TEXT;
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS geo_lat DOUBLE PRECISION;
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS geo_lon DOUBLE PRECISION;
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS risk_score INTEGER DEFAULT 0;
ALTER TABLE public.login_logs ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;

-- Enable realtime for security_audit_logs for the event stream
ALTER PUBLICATION supabase_realtime ADD TABLE public.security_audit_logs;
