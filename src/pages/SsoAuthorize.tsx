import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Shield, CheckCircle, AlertTriangle, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

export default function SsoAuthorizePage() {
  const { user, session, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [app, setApp] = useState<any>(null);
  const [authorizing, setAuthorizing] = useState(false);
  const [loadingApp, setLoadingApp] = useState(true);

  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const responseType = searchParams.get('response_type') || 'code';
  const scopes = searchParams.get('scope')?.split(' ') || ['openid', 'profile', 'email'];

  useEffect(() => {
    if (!clientId) {
      setLoadingApp(false);
      return;
    }
    supabase
      .from('sso_applications')
      .select('*')
      .eq('client_id', clientId)
      .eq('is_active', true)
      .single()
      .then(({ data, error }) => {
        if (data) setApp(data);
        setLoadingApp(false);
      });
  }, [clientId]);

  useEffect(() => {
    if (!loading && !user) {
      // Redirect to login with return URL
      const returnUrl = `/sso/authorize?${searchParams.toString()}`;
      navigate(`/login?redirect=${encodeURIComponent(returnUrl)}`);
    }
  }, [loading, user]);

  const handleAuthorize = async () => {
    if (!session?.access_token || !app) return;
    setAuthorizing(true);

    try {
      const { data, error } = await supabase.functions.invoke('sso-authorize', {
        body: {
          client_id: clientId,
          redirect_uri: redirectUri,
          scopes,
          response_type: responseType,
        },
      });

      if (error || !data?.authorization_code) {
        toast.error(data?.error || 'Authorization failed');
        setAuthorizing(false);
        return;
      }

      toast.success('Access granted!');
      // Redirect to the application with the authorization code (preserve state)
      const stateParam = searchParams.get('state');
      const url = new URL(redirectUri!);
      url.searchParams.set('code', data.authorization_code);
      if (stateParam) url.searchParams.set('state', stateParam);
      window.location.href = url.toString();
    } catch (err: any) {
      toast.error(err.message || 'Authorization failed');
      setAuthorizing(false);
    }
  };

  const handleDeny = () => {
    if (redirectUri) {
      window.location.href = `${redirectUri}?error=access_denied`;
    } else {
      navigate('/dashboard');
    }
  };

  if (loading || loadingApp) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg">
        <Shield className="h-12 w-12 text-primary pulse-glow" />
      </div>
    );
  }

  if (!clientId || !redirectUri) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
        <div className="cyber-card p-8 max-w-md text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-xl font-bold text-foreground">Invalid Request</h1>
          <p className="text-sm text-muted-foreground">Missing required parameters (client_id, redirect_uri).</p>
          <Button variant="cyber" onClick={() => navigate('/dashboard')}>Back to Dashboard</Button>
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
        <div className="cyber-card p-8 max-w-md text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-warning mx-auto" />
          <h1 className="text-xl font-bold text-foreground">Unknown Application</h1>
          <p className="text-sm text-muted-foreground">The application "{clientId}" is not registered.</p>
          <Button variant="cyber" onClick={() => navigate('/dashboard')}>Back to Dashboard</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="cyber-card p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <div className="rounded-full bg-primary/10 p-3 cyber-glow">
                <Shield className="h-8 w-8 text-primary" />
              </div>
            </div>
            <h1 className="text-xl font-bold cyber-gradient-text">SecureAuth SSO</h1>
            <p className="text-xs text-muted-foreground font-mono uppercase">Authorization Request</p>
          </div>

          {/* App Info */}
          <div className="bg-secondary/50 border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-3">
              {app.logo_url ? (
                <img src={app.logo_url} alt="" className="h-10 w-10 rounded-lg" />
              ) : (
                <div className="h-10 w-10 rounded-lg bg-primary/20 flex items-center justify-center">
                  <ExternalLink className="h-5 w-5 text-primary" />
                </div>
              )}
              <div>
                <p className="font-semibold text-foreground">{app.application_name}</p>
                {app.description && (
                  <p className="text-xs text-muted-foreground">{app.description}</p>
                )}
              </div>
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              <span className="text-muted-foreground/60">Redirect: </span>
              {redirectUri}
            </div>
          </div>

          {/* Scopes */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">This application requests access to:</p>
            <div className="space-y-1">
              {scopes.map(scope => (
                <div key={scope} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle className="h-4 w-4 text-success" />
                  <span className="capitalize">{scope === 'openid' ? 'Your identity' : scope === 'profile' ? 'Your profile information' : scope === 'email' ? 'Your email address' : scope}</span>
                </div>
              ))}
            </div>
          </div>

          {/* User */}
          <div className="bg-muted/50 rounded-md p-3 text-xs font-mono text-muted-foreground">
            Signing in as: <span className="text-primary">{user?.email}</span>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={handleDeny} disabled={authorizing}>
              Deny
            </Button>
            <Button variant="cyber" className="flex-1" onClick={handleAuthorize} disabled={authorizing}>
              {authorizing ? 'Authorizing...' : 'Authorize'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
