
-- Password history table for preventing reuse
CREATE TABLE public.password_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.password_history ENABLE ROW LEVEL SECURITY;

-- Only allow service role to access password history (no user access)
CREATE POLICY "Service role only"
  ON public.password_history FOR ALL
  TO service_role
  USING (true);

-- Add password_changed_at to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT now();

CREATE INDEX idx_password_history_user_id ON public.password_history(user_id);
