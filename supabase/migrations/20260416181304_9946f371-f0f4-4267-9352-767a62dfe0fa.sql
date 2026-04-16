
-- Create admin user with known credentials
-- Using pgcrypto crypt() with bcrypt
DO $$
DECLARE
  new_user_id uuid := gen_random_uuid();
  encrypted_pw text;
BEGIN
  -- Check if user already exists
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@securehub.io') THEN
    encrypted_pw := crypt('Admin@SecureHub2025!', gen_salt('bf'));

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, recovery_sent_at, last_sign_in_at,
      raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      new_user_id,
      'authenticated',
      'authenticated',
      'admin@securehub.io',
      encrypted_pw,
      now(),
      now(),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"System Administrator"}'::jsonb,
      now(),
      now(),
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    )
    VALUES (
      gen_random_uuid(),
      new_user_id,
      format('{"sub":"%s","email":"%s"}', new_user_id, 'admin@securehub.io')::jsonb,
      'email',
      new_user_id::text,
      now(), now(), now()
    );
  END IF;

  -- Promote to admin role (idempotent)
  INSERT INTO public.user_roles (user_id, role)
  SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'admin@securehub.io'
  ON CONFLICT DO NOTHING;
END $$;

-- Update seeded SSO applications to use a sentinel redirect that works with our same-origin /sso/callback rule
UPDATE public.sso_applications
SET redirect_uri = 'https://localhost/sso/callback'
WHERE redirect_uri = 'https://example.com/callback';
