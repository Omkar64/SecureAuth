import { useSearchParams, useNavigate } from 'react-router-dom';
import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { CheckCircle, AlertTriangle, Shield, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

/**
 * SSO Callback — receives the authorization code, exchanges it for a token
 * via the sso-token edge function, then redirects to the requested app.
 */
export default function SsoCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const state = searchParams.get('state'); // optional — encoded app type
  const [exchanging, setExchanging] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<any>(null);
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const exchangeStartedRef = useRef(false);

  useEffect(() => {
    if (!code || error) return;
    // Prevent double-invocation (StrictMode + re-renders) which would mark the
    // single-use auth code as `used` on the first call and fail every retry.
    if (exchangeStartedRef.current) return;
    exchangeStartedRef.current = true;

    const exchangeToken = async () => {
      setExchanging(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          toast.error('Session expired. Please log in again.');
          navigate('/login');
          return;
        }

        // Exchange auth code for token (bearer-authenticated for the internal demo flow)
        const { data, error: tokenError } = await supabase.functions.invoke('sso-token', {
          body: { code, grant_type: 'authorization_code' },
          headers: { Authorization: `Bearer ${session.access_token}` },
        });

        if (tokenError || data?.error) {
          const msg = data?.error || tokenError?.message || 'Token exchange failed';
          setExchangeError(msg);
          toast.error(msg);
          setExchanging(false);
          return;
        }

        setTokenInfo(data);
        toast.success('SSO authentication complete');

        setTimeout(() => {
          const appType = state || 'crm';
          navigate(`/sso/app-demo?app=${appType}&sso_token=${data.access_token?.slice(0, 16) || ''}`);
        }, 1500);
      } catch (e: any) {
        setExchangeError(e.message || 'SSO callback failed');
        toast.error(e.message || 'SSO callback failed');
        setExchanging(false);
      }
    };

    exchangeToken();
  }, [code, error]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
        <div className="cyber-card p-8 max-w-md text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-xl font-bold text-foreground">Access Denied</h1>
          <p className="text-sm text-muted-foreground">
            {error === 'access_denied' ? 'You denied the authorization request.' : `Error: ${error}`}
          </p>
          <Button variant="cyber" onClick={() => navigate('/sso/applications')}>
            Back to Applications
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
      <div className="cyber-card p-8 max-w-lg text-center space-y-6">
        {exchangeError ? (
          <>
            <AlertTriangle className="h-14 w-14 text-destructive mx-auto" />
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-foreground">Token Exchange Failed</h1>
              <p className="text-sm text-muted-foreground">{exchangeError}</p>
              <p className="text-xs text-muted-foreground">
                Authorization codes are single-use and expire in 5 minutes. Start the SSO flow again to get a fresh code.
              </p>
            </div>
            <div className="flex gap-2 justify-center">
              <Button variant="cyber-outline" onClick={() => navigate('/sso/applications')}>
                Back to Applications
              </Button>
              <Button variant="cyber" onClick={() => navigate('/dashboard')}>
                Dashboard
              </Button>
            </div>
          </>
        ) : tokenInfo ? (
          <>
            <CheckCircle className="h-14 w-14 text-success mx-auto" />
            <div className="space-y-2">
              <h1 className="text-2xl font-bold cyber-gradient-text">SSO Login Successful</h1>
              <p className="text-sm text-muted-foreground">
                Redirecting you to the application...
              </p>
            </div>
            <div className="bg-secondary/50 border border-border rounded-lg p-3 text-left">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Token issued</p>
              <code className="text-xs text-primary font-mono break-all">
                {tokenInfo.access_token?.slice(0, 32)}...
              </code>
              <p className="text-xs text-muted-foreground mt-2">
                Scopes: {(tokenInfo.scope || '').split(' ').join(', ')}
              </p>
            </div>
          </>
        ) : (
          <>
            <Loader2 className="h-14 w-14 text-primary mx-auto animate-spin" />
            <div className="space-y-2">
              <h1 className="text-2xl font-bold cyber-gradient-text">Completing SSO Login</h1>
              <p className="text-sm text-muted-foreground">
                Exchanging authorization code for access token...
              </p>
            </div>
            {code && (
              <div className="bg-secondary/50 border border-border rounded-lg p-3">
                <p className="text-xs font-mono text-muted-foreground">
                  Code: <span className="text-primary">{code.slice(0, 16)}...</span>
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
