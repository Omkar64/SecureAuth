import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Bell, AlertTriangle, Shield, CheckCircle2, Info, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatToIST } from '@/lib/dateUtils';

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'border-l-destructive bg-destructive/5',
  high: 'border-l-warning bg-warning/5',
  medium: 'border-l-accent bg-accent/5',
  low: 'border-l-muted-foreground bg-muted/50',
};

const SEVERITY_ICONS: Record<string, typeof AlertTriangle> = {
  critical: XCircle,
  high: AlertTriangle,
  medium: Info,
  low: Shield,
};

export default function SecurityAlerts() {
  const { user, hasRole } = useAuth();
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('unread');

  const fetchAlerts = async () => {
    setLoading(true);
    let query = supabase
      .from('security_alerts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (filter === 'unread') {
      query = query.eq('is_read', false);
    }

    const { data } = await query;
    if (data) setAlerts(data);
    setLoading(false);
  };

  useEffect(() => { fetchAlerts(); }, [filter]);

  const recalcScore = async () => {
    if (!user) return;
    const { count } = await supabase
      .from('security_alerts')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    const { data: devices } = await supabase
      .from('trusted_devices')
      .select('id')
      .eq('user_id', user.id);
    let score = 20; // password set
    if ((devices?.length ?? 0) > 0) score += 10;
    score += 30; // MFA enabled
    if ((count ?? 0) === 0) score += 10;
    await supabase.from('profiles').update({ security_score: score }).eq('user_id', user.id);
  };

  const markAsRead = async (id: string) => {
    await supabase.from('security_alerts').update({ is_read: true }).eq('id', id);
    await fetchAlerts();
    await recalcScore();
  };

  const markAllRead = async () => {
    const ids = alerts.filter(a => !a.is_read).map(a => a.id);
    if (ids.length === 0) return;
    for (const id of ids) {
      await supabase.from('security_alerts').update({ is_read: true }).eq('id', id);
    }
    await fetchAlerts();
    await recalcScore();
  };

  const unreadCount = alerts.filter(a => !a.is_read).length;
  const criticalCount = alerts.filter(a => a.severity === 'critical').length;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">Security Alerts</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">THREAT NOTIFICATIONS // INCIDENT ALERTS</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={filter === 'unread' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('unread')}
          >
            Unread ({unreadCount})
          </Button>
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            All
          </Button>
          {unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={markAllRead}>
              Mark All Read
            </Button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Unread Alerts</span>
            <Bell className="h-5 w-5 text-warning" />
          </div>
          <p className="text-3xl font-bold font-mono text-warning">{unreadCount}</p>
        </div>
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Critical</span>
            <XCircle className="h-5 w-5 text-destructive" />
          </div>
          <p className="text-3xl font-bold font-mono text-destructive">{criticalCount}</p>
        </div>
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Total Alerts</span>
            <Shield className="h-5 w-5 text-accent" />
          </div>
          <p className="text-3xl font-bold font-mono text-accent">{alerts.length}</p>
        </div>
      </div>

      {/* Alert List */}
      <div className="space-y-3">
        {loading ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="cyber-card p-8 text-center text-muted-foreground">
            <CheckCircle2 className="h-12 w-12 mx-auto mb-3 text-success" />
            <p className="font-mono">No {filter === 'unread' ? 'unread ' : ''}alerts</p>
          </div>
        ) : (
          alerts.map((alert) => {
            const Icon = SEVERITY_ICONS[alert.severity] || Info;
            return (
              <div
                key={alert.id}
                className={`cyber-card border-l-4 p-4 flex items-start gap-4 ${SEVERITY_STYLES[alert.severity] || ''} ${
                  !alert.is_read ? 'ring-1 ring-primary/20' : 'opacity-80'
                }`}
              >
                <Icon className={`h-5 w-5 flex-shrink-0 mt-0.5 ${
                  alert.severity === 'critical' ? 'text-destructive' :
                  alert.severity === 'high' ? 'text-warning' :
                  alert.severity === 'medium' ? 'text-accent' : 'text-muted-foreground'
                }`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-xs font-mono px-2 py-0.5 rounded ${
                      alert.severity === 'critical' ? 'bg-destructive/20 text-destructive' :
                      alert.severity === 'high' ? 'bg-warning/20 text-warning' :
                      alert.severity === 'medium' ? 'bg-accent/20 text-accent' :
                      'bg-muted text-muted-foreground'
                    }`}>
                      {alert.severity.toUpperCase()}
                    </span>
                    <span className="text-xs font-mono text-muted-foreground">
                      {alert.alert_type?.replace(/_/g, ' ').toUpperCase()}
                    </span>
                    <span className="text-xs text-muted-foreground ml-auto">
                      {formatToIST(alert.created_at)}
                    </span>
                  </div>
                  <p className="text-sm">{alert.message}</p>
                </div>
                {!alert.is_read && (
                  <Button variant="ghost" size="sm" onClick={() => markAsRead(alert.id)} className="text-xs flex-shrink-0">
                    Dismiss
                  </Button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
