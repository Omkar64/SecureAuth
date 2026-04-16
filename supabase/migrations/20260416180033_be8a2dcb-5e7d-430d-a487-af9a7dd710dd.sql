INSERT INTO public.sso_applications (application_name, redirect_uri, description, allowed_scopes, is_active)
SELECT * FROM (VALUES
  ('Secure CRM', 'https://example.com/callback', 'Customer Relationship Management', ARRAY['openid','profile','email'], true),
  ('Analytics Hub', 'https://example.com/callback', 'Business Intelligence & Reporting', ARRAY['openid','profile','email'], true),
  ('Employee Portal', 'https://example.com/callback', 'Internal Employee Services', ARRAY['openid','profile','email'], true)
) AS v(application_name, redirect_uri, description, allowed_scopes, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.sso_applications WHERE application_name = v.application_name);