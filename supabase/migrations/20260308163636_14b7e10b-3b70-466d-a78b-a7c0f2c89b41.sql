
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

-- SSO Authorization Codes (short-lived, used in OAuth code flow)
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

-- SSO Tokens (access tokens issued to applications)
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

-- SSO Application Sessions (tracks which apps user is logged into)
CREATE TABLE public.sso_app_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.sso_applications(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  last_accessed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, application_id)
);

-- Enable RLS
ALTER TABLE public.sso_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_authorization_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_app_sessions ENABLE ROW LEVEL SECURITY;

-- RLS: sso_applications
CREATE POLICY "Anyone can view active apps" ON public.sso_applications FOR SELECT USING (is_active = true);
CREATE POLICY "Admins can manage apps" ON public.sso_applications FOR ALL USING (public.is_admin(auth.uid()));

-- RLS: sso_authorization_codes
CREATE POLICY "Users can view own auth codes" ON public.sso_authorization_codes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own auth codes" ON public.sso_authorization_codes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own auth codes" ON public.sso_authorization_codes FOR UPDATE USING (auth.uid() = user_id);

-- RLS: sso_tokens
CREATE POLICY "Users can view own tokens" ON public.sso_tokens FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own tokens" ON public.sso_tokens FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own tokens" ON public.sso_tokens FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all tokens" ON public.sso_tokens FOR ALL USING (public.is_admin(auth.uid()));

-- RLS: sso_app_sessions
CREATE POLICY "Users can manage own app sessions" ON public.sso_app_sessions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all app sessions" ON public.sso_app_sessions FOR SELECT USING (public.is_admin(auth.uid()));

-- Enable realtime for sso_app_sessions
ALTER PUBLICATION supabase_realtime ADD TABLE public.sso_app_sessions;
