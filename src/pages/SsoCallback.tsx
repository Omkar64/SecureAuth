import { useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle, AlertTriangle, ExternalLink, Shield, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function SsoCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  const copyCode = () => {
    if (code) {
      navigator.clipboard.writeText(code);
      toast.success('Authorization code copied');
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
        <div className="cyber-card p-8 max-w-md text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-xl font-bold text-foreground">Access Denied</h1>
          <p className="text-sm text-muted-foreground">
            You denied the authorization request.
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
        <CheckCircle className="h-14 w-14 text-success mx-auto" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold cyber-gradient-text">SSO Login Successful</h1>
          <p className="text-sm text-muted-foreground">
            You have been authenticated via SecureAuth SSO
          </p>
        </div>

        {code && (
          <div className="bg-secondary/50 border border-border rounded-lg p-4 text-left space-y-2">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Authorization Code</p>
            <div className="flex items-center gap-2">
              <code className="text-xs bg-background/50 p-2 rounded flex-1 break-all text-primary font-mono">
                {code}
              </code>
              <Button variant="ghost" size="sm" onClick={copyCode}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              In production, the application server would exchange this code for an access token using the <code className="text-primary">/sso-token</code> endpoint with its client credentials.
            </p>
          </div>
        )}

        <Button variant="cyber" onClick={() => navigate('/sso/applications')} className="gap-2">
          <ExternalLink className="h-4 w-4" /> Back to Applications
        </Button>
      </div>
    </div>
  );
}
