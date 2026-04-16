-- Add a column for OTP delivery method tracking; make sure otp_codes uses hashed codes
ALTER TABLE public.otp_codes ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.otp_codes ADD COLUMN IF NOT EXISTS email text;

-- Index for fast lookup
CREATE INDEX IF NOT EXISTS idx_otp_codes_user_unused ON public.otp_codes(user_id, used, expires_at);

-- Cleanup: expire old codes
UPDATE public.otp_codes SET used = true WHERE expires_at < now() AND used = false;