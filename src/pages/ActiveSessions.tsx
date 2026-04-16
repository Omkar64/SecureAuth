import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Monitor, Globe, Clock, Trash2, LogOut, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { formatToIST } from '@/lib/dateUtils';

export default function ActiveSessions() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('active_sessions')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('last_activity_at', { ascending: false });
    if (data) setSessions(data);
    setLoading(false);
  };

  useEffect(() => { fetchSessions(); }, [user]);

  const terminateSession = async (id: string) => {
    await supabase.from('active_sessions').update({ is_active: false } as any).eq('id', id);

    await supabase.from('security_audit_logs').insert({
      user_id: user?.id,
      action: 'session_terminated',
      device: navigator.userAgent,
      metadata: { terminated_session: id },
    } as any);

    toast.success('Session terminated');
    fetchSessions();
  };

  const terminateAll = async () => {
    if (!user) return;
    const otherSessions = sessions.filter(s => s.session_token !== 'current');
    for (const s of otherSessions) {
      await supabase.from('active_sessions').update({ is_active: false } as any).eq('id', s.id);
    }

    await supabase.from('security_audit_logs').insert({
      user_id: user.id,
      action: 'session_terminated',
      device: navigator.userAgent,
      metadata: { action: 'terminate_all', count: otherSessions.length },
    } as any);

    toast.success(`Terminated ${otherSessions.length} sessions`);
    fetchSessions();
  };

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">Active Sessions</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">SESSION MANAGEMENT // DEVICE TRACKING</p>
        </div>
        {sessions.length > 1 && (
          <Button variant="outline" onClick={terminateAll} className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10">
            <LogOut className="h-4 w-4" /> Terminate All Other Sessions
          </Button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Active Sessions</span>
            <Wifi className="h-5 w-5 text-success" />
          </div>
          <p className="text-3xl font-bold font-mono text-success">{sessions.length}</p>
        </div>
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Devices</span>
            <Monitor className="h-5 w-5 text-accent" />
          </div>
          <p className="text-3xl font-bold font-mono text-accent">
            {new Set(sessions.map(s => s.device_name)).size}
          </p>
        </div>
      </div>

      {/* Sessions List */}
      <div className="space-y-3">
        {loading ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">Loading sessions...</div>
        ) : sessions.length === 0 ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">
            <Monitor className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
            <p className="font-mono">No active sessions</p>
          </div>
        ) : (
          sessions.map((session) => (
            <div key={session.id} className="cyber-card p-4 flex items-center gap-4">
              <Monitor className="h-8 w-8 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-sm">{session.device_name || 'Unknown Device'}</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-success/10 text-success">ACTIVE</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Globe className="h-3 w-3" /> {session.browser || 'Unknown Browser'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Wifi className="h-3 w-3" /> {session.ip_address || '—'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Last active: {formatToIST(session.last_activity_at)}
                  </span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => terminateSession(session.id)}
                className="text-destructive hover:bg-destructive/10 flex-shrink-0 gap-1"
              >
                <Trash2 className="h-4 w-4" /> End
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
