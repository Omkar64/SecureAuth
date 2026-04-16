import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  Users, ShieldAlert, Lock, Unlock, Activity,
  UserCheck, UserX, BarChart3
} from 'lucide-react';
import { toast } from 'sonner';
import { formatToIST } from '@/lib/dateUtils';

export default function AdminPanel() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    const [profilesRes, logsRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('login_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    if (profilesRes.data) setProfiles(profilesRes.data);
    if (logsRes.data) setLogs(logsRes.data);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const unlockAccount = async (userId: string) => {
    await supabase.from('profiles')
      .update({ is_locked: false, failed_login_attempts: 0, locked_until: null })
      .eq('user_id', userId);
    toast.success('Account unlocked');
    fetchData();
  };

  const totalUsers = profiles.length;
  const lockedUsers = profiles.filter(p => p.is_locked).length;
  const activeUsers = profiles.filter(p => !p.is_locked).length;
  const suspiciousLogs = logs.filter(l => l.is_suspicious).length;

  const stats = [
    { label: 'Total Users', value: totalUsers, icon: Users, color: 'text-accent' },
    { label: 'Active', value: activeUsers, icon: UserCheck, color: 'text-success' },
    { label: 'Locked', value: lockedUsers, icon: Lock, color: 'text-destructive' },
    { label: 'Suspicious Events', value: suspiciousLogs, icon: ShieldAlert, color: 'text-warning' },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">
          <span className="cyber-gradient-text">Admin Control Panel</span>
        </h1>
        <p className="text-muted-foreground font-mono text-sm">SYSTEM ADMINISTRATION // USER MANAGEMENT</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="cyber-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{stat.label}</span>
              <stat.icon className={`h-5 w-5 ${stat.color}`} />
            </div>
            <p className={`text-3xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* User Management Table */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">Registered Users</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Name</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Email</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Status</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Failed Attempts</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Joined</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <tr key={profile.id} className="border-b border-border/50 hover:bg-secondary/50">
                  <td className="py-3 px-2 font-medium">{profile.full_name || '—'}</td>
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs">{profile.email}</td>
                  <td className="py-3 px-2">
                    <span className={`text-xs font-mono px-2 py-1 rounded ${
                      profile.is_locked ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'
                    }`}>
                      {profile.is_locked ? 'LOCKED' : 'ACTIVE'}
                    </span>
                  </td>
                  <td className="py-3 px-2 font-mono text-xs">
                    <span className={profile.failed_login_attempts > 3 ? 'text-warning' : 'text-muted-foreground'}>
                      {profile.failed_login_attempts}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-muted-foreground text-xs">
                    {formatToIST(profile.created_at)}
                  </td>
                  <td className="py-3 px-2">
                    {profile.is_locked && (
                      <Button
                        variant="cyber-outline"
                        size="sm"
                        onClick={() => unlockAccount(profile.user_id)}
                        className="text-xs"
                      >
                        <Unlock className="h-3 w-3 mr-1" />
                        Unlock
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {profiles.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">No users registered</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
