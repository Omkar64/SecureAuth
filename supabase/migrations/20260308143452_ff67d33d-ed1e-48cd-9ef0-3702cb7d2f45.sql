
-- Drop overly permissive policies and replace with service-role only patterns
-- Login logs INSERT is needed from edge functions (service role), keep but document
-- OTP update should be restricted
DROP POLICY IF EXISTS "System can update OTP" ON public.otp_codes;
CREATE POLICY "Users can update own OTP" ON public.otp_codes
FOR UPDATE USING (auth.uid() = user_id);

-- For login_logs and otp_codes INSERT, edge functions use service role which bypasses RLS
-- So we can restrict these too
DROP POLICY IF EXISTS "System can insert login logs" ON public.login_logs;
CREATE POLICY "Authenticated can insert own login logs" ON public.login_logs
FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "System can insert OTP" ON public.otp_codes;
CREATE POLICY "Authenticated can insert own OTP" ON public.otp_codes
FOR INSERT WITH CHECK (auth.uid() = user_id);
