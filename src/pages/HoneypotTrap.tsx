import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';
import { Skull } from 'lucide-react';

/**
 * Honeypot/decoy page. Any access here triggers a critical security alert,
 * auto-blocks the IP, locks the user account (if logged in), and redirects.
 */
export default function HoneypotTrap() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  useEffect(() => {
    const trigger = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        await supabase.functions.invoke('honeypot-trap', {
          body: {
            path_accessed: window.location.pathname,
            device_fingerprint: getDeviceFingerprint(),
          },
          headers: session ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        });
      } catch (e) {
        console.error('Honeypot trigger failed:', e);
      }
      // If user was logged in, force sign out (account is now locked)
      try { await signOut(); } catch { /* ignore */ }
      // Redirect after a short delay
      setTimeout(() => navigate('/login', { replace: true }), 2000);
    };
    trigger();
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
      <div className="cyber-card p-8 max-w-md text-center space-y-4">
        <Skull className="h-12 w-12 text-destructive mx-auto pulse-glow" />
        <h1 className="text-xl font-bold text-destructive">Access Denied</h1>
        <p className="text-sm text-muted-foreground font-mono">
          Unauthorized access attempt detected.<br/>
          Incident logged. Redirecting...
        </p>
      </div>
    </div>
  );
}
