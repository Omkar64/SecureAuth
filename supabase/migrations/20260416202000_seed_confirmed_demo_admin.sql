-- Ensure the demo admin exists, is email-confirmed, and has admin role.
-- Credentials:
--   Email: admin@securehub.io
--   Password: Admin@SecureHub2025!

DO $$
DECLARE
  admin_user_id uuid;
  encrypted_pw text := crypt('Admin@SecureHub2025!', gen_salt('bf'));
BEGIN
  SELECT id INTO admin_user_id
  FROM auth.users
  WHERE email = 'admin@securehub.io';

  IF admin_user_id IS NULL THEN
    admin_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, recovery_sent_at, last_sign_in_at,
      raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      admin_user_id,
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
  ELSE
    UPDATE auth.users
    SET
      encrypted_password = encrypted_pw,
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = '{"provider":"email","providers":["email"]}'::jsonb,
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"full_name":"System Administrator"}'::jsonb,
      updated_at = now()
    WHERE id = admin_user_id;
  END IF;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  SELECT
    gen_random_uuid(),
    admin_user_id,
    jsonb_build_object('sub', admin_user_id::text, 'email', 'admin@securehub.io'),
    'email',
    admin_user_id::text,
    now(),
    now(),
    now()
  WHERE NOT EXISTS (
    SELECT 1
    FROM auth.identities
    WHERE user_id = admin_user_id
      AND provider = 'email'
  );

  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (admin_user_id, 'System Administrator', 'admin@securehub.io')
  ON CONFLICT (user_id) DO UPDATE
  SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    is_locked = false,
    locked_until = null,
    failed_login_attempts = 0;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (admin_user_id, 'admin'::app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;
