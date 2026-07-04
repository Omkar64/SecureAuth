-- Function to check if IP is blocked
CREATE OR REPLACE FUNCTION public.is_ip_blocked(check_ip TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blocked_ips
    WHERE ip_address = check_ip
  )
$$;

-- Policy to allow authenticated users to check IP blocking status
CREATE POLICY "Authenticated can check own IP blocked status"
  ON public.blocked_ips FOR SELECT
  TO authenticated
  USING (true);
