
-- Allow authenticated users to insert audit logs
CREATE POLICY "Authenticated can insert audit logs"
  ON public.security_audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Allow authenticated users to insert own alerts
CREATE POLICY "Authenticated can insert own alerts"
  ON public.security_alerts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
