import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AppWindow, ExternalLink, LogOut, Shield, RefreshCw, Globe
} from 'lucide-react';
import { toast } from 'sonner';
import { formatToIST } from '@/lib/dateUtils';

interface AppSession {
  id: string;
  is_active: boolean;
  last_accessed_at: string;
  created_at: string;
  application_id: string;
  sso_applications: {
    application_name: string;
    description: string | null;
    logo_url: string | null;
    redirect_uri: string;
    client_id: string;
  };
}

export default function SsoApplications() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<AppSession[]>([]);
  const [allApps, setAllApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    const [sessionsRes, appsRes] = await Promise.all([
      supabase
        .from('sso_app_sessions')
        .select('*, sso_applications(application_name, description, logo_url, redirect_uri, client_id)')
        .eq('user_id', user!.id)
        .order('last_accessed_at', { ascending: false }),
      supabase
        .from('sso_applications')
        .select('*')
        .eq('is_active', true),
    ]);
    if (sessionsRes.data) setSessions(sessionsRes.data as any);
    if (appsRes.data) setAllApps(appsRes.data);
    setLoading(false);
  };

  useEffect(() => {
    if (user) fetchData();
  }, [user]);

  // Realtime subscription
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('sso-app-sessions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sso_app_sessions', filter: `user_id=eq.${user.id}` }, () => {
        fetchData();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const handleRevokeSession = async (applicationId: string) => {
    setRevoking(applicationId);
    const { data, error } = await supabase.functions.invoke('sso-logout', {
      body: { application_id: applicationId },
    });
    if (error) {
      toast.error('Failed to revoke session');
    } else {
      toast.success(data?.message || 'Session revoked');
      fetchData();
    }
    setRevoking(null);
  };

  const handleRevokeAll = async () => {
    const { data, error } = await supabase.functions.invoke('sso-logout', {
      body: { logout_all: true },
    });
    if (error) {
      toast.error('Failed to revoke all sessions');
    } else {
      toast.success(data?.message || 'All sessions revoked');
      fetchData();
    }
  };

  const handleLaunchApp = (app: any) => {
    // Map app names to demo types for the state param
    const appTypeMap: Record<string, string> = {
      'Secure CRM': 'crm',
      'Analytics Dashboard': 'analytics',
      'Analytics Hub': 'analytics',
      'Employee Portal': 'portal',
    };
    const appType = appTypeMap[app.application_name] || 'crm';
    // Initiate proper SSO flow via authorize endpoint (redirects to /sso/callback)
    const redirectUri = `${window.location.origin}/sso/callback`;
    const params = new URLSearchParams({
      client_id: app.client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: (app.allowed_scopes || ['openid', 'profile', 'email']).join(' '),
      state: appType,
    });
    window.location.href = `/sso/authorize?${params.toString()}`;
  };

  const activeSessions = sessions.filter(s => s.is_active);
  const inactiveSessions = sessions.filter(s => !s.is_active);

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold cyber-gradient-text flex items-center gap-2">
            <AppWindow className="h-7 w-7" />
            My Applications
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connected applications using SecureAuth SSO
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchData}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          {activeSessions.length > 0 && (
            <Button variant="destructive" size="sm" onClick={handleRevokeAll}>
              <LogOut className="h-4 w-4 mr-1" /> Logout All
            </Button>
          )}
        </div>
      </div>

      {/* Active Sessions */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Shield className="h-5 w-5 text-success" />
          Active Sessions
          <Badge variant="secondary">{activeSessions.length}</Badge>
        </h2>
        {loading ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">Loading...</div>
        ) : activeSessions.length === 0 ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">
            No active application sessions
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {activeSessions.map(session => (
              <div key={session.id} className="cyber-card p-4 space-y-3">
                <div className="flex items-center gap-3">
                  {session.sso_applications?.logo_url ? (
                    <img src={session.sso_applications.logo_url} alt="" className="h-10 w-10 rounded-lg" />
                  ) : (
                    <div className="h-10 w-10 rounded-lg bg-primary/20 flex items-center justify-center">
                      <Globe className="h-5 w-5 text-primary" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground truncate">
                      {session.sso_applications?.application_name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {session.sso_applications?.description || 'Connected application'}
                    </p>
                  </div>
                  <Badge className="bg-success/20 text-success border-success/30 text-xs">Active</Badge>
                </div>
                <div className="text-xs text-muted-foreground font-mono">
                  Last accessed: {formatToIST(session.last_accessed_at)}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline" size="sm" className="flex-1"
                    onClick={() => handleLaunchApp(session.sso_applications)}
                  >
                    <ExternalLink className="h-3 w-3 mr-1" /> Open
                  </Button>
                  <Button
                    variant="destructive" size="sm" className="flex-1"
                    onClick={() => handleRevokeSession(session.application_id)}
                    disabled={revoking === session.application_id}
                  >
                    <LogOut className="h-3 w-3 mr-1" />
                    {revoking === session.application_id ? 'Revoking...' : 'Revoke'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* All Available Applications */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <AppWindow className="h-5 w-5 text-accent" />
          Available Applications
          <Badge variant="secondary">{allApps.length}</Badge>
        </h2>
        {allApps.length === 0 ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">
            No applications registered yet
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {allApps.map(app => {
              const hasActiveSession = activeSessions.some(s => s.application_id === app.id);
              return (
                <div key={app.id} className="cyber-card p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {app.logo_url ? (
                      <img src={app.logo_url} alt="" className="h-10 w-10 rounded-lg" />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-accent/20 flex items-center justify-center">
                        <Globe className="h-5 w-5 text-accent" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground truncate">{app.application_name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {app.description || 'Connected application'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {app.allowed_scopes?.map((scope: string) => (
                      <Badge key={scope} variant="outline" className="text-xs">{scope}</Badge>
                    ))}
                  </div>
                  <Button
                    variant={hasActiveSession ? "outline" : "cyber"}
                    size="sm"
                    className="w-full"
                    onClick={() => handleLaunchApp(app)}
                  >
                    <ExternalLink className="h-3 w-3 mr-1" />
                    {hasActiveSession ? 'Open App' : 'Connect & Launch'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inactive Sessions */}
      {inactiveSessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-muted-foreground flex items-center gap-2">
            Previous Sessions
            <Badge variant="secondary">{inactiveSessions.length}</Badge>
          </h2>
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {inactiveSessions.map(session => (
              <div key={session.id} className="cyber-card p-3 opacity-60">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center">
                    <Globe className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">
                      {session.sso_applications?.application_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatToIST(session.last_accessed_at)}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs">Ended</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
