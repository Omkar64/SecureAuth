import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Activity, Globe, Smartphone, Clock } from 'lucide-react';
import { formatToIST } from '@/lib/dateUtils';
import { Badge } from '@/components/ui/badge';

export default function UserActivity() {
  const { user, hasRole } = useAuth();
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const isPrivileged = hasRole('admin') || hasRole('security_analyst');

  const fetch = async () => {
    setLoading(true);
    let query = supabase
      .from('user_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (!isPrivileged && user) {
      query = query.eq('user_id', user.id);
    }
    const { data } = await query;
    if (data) setActivities(data);
    setLoading(false);
  };

  useEffect(() => { if (user) fetch(); }, [user]);

  const stats = {
    total: activities.length,
    uniqueIps: new Set(activities.map(a => a.ip_address).filter(Boolean)).size,
    uniqueDevices: new Set(activities.map(a => a.device_fingerprint).filter(Boolean)).size,
    pageViews: activities.filter(a => a.action_type === 'page_view').length,
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold cyber-gradient-text">User Behavior Analytics</h1>
        <p className="text-muted-foreground font-mono text-sm">UBA // ACTIVITY TRACKING // ANOMALY DETECTION</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Events', value: stats.total, icon: Activity, color: 'text-primary' },
          { label: 'Page Views', value: stats.pageViews, icon: Clock, color: 'text-accent' },
          { label: 'Unique IPs', value: stats.uniqueIps, icon: Globe, color: 'text-success' },
          { label: 'Devices', value: stats.uniqueDevices, icon: Smartphone, color: 'text-warning' },
        ].map(s => (
          <div key={s.label} className="cyber-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{s.label}</span>
              <s.icon className={`h-5 w-5 ${s.color}`} />
            </div>
            <p className={`text-3xl font-bold font-mono ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="cyber-card p-6 space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          Recent Activity {isPrivileged && <Badge variant="outline" className="text-xs">All users</Badge>}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Time</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Action</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Path</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">IP</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Device</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : activities.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No activity yet</td></tr>
              ) : activities.map(a => (
                <tr key={a.id} className="border-b border-border/50 hover:bg-secondary/50">
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs">{formatToIST(a.created_at)}</td>
                  <td className="py-3 px-2">
                    <Badge variant="outline" className="text-xs font-mono">{a.action_type}</Badge>
                  </td>
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs">{a.request_path || '—'}</td>
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs">{a.ip_address || '—'}</td>
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs truncate max-w-[120px]">
                    {a.device_fingerprint?.slice(0, 12) || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
