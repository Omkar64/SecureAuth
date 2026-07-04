import { useAuth } from '@/contexts/AuthContext';
import { Shield, Activity, Lock, Fingerprint, Clock, CheckCircle2, Gauge, Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Progress } from '@/components/ui/progress';
import { formatToIST } from '@/lib/dateUtils';

type ScoreBreakdown = {
  hasTrustedDevice: boolean;
  hasNoUnreadAlerts: boolean;
  hasFreshPassword: boolean;
  hasRecentLoginActivity: boolean;
  hasMatureAccount: boolean;
};

export default function UserDashboard() {
  const { user, profile, roles } = useAuth();
  const [loginLogs, setLoginLogs] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [calculatedSecurityScore, setCalculatedSecurityScore] = useState<number | null>(null);
  const [scoreBreakdown, setScoreBreakdown] = useState<ScoreBreakdown>({
    hasTrustedDevice: false,
    hasNoUnreadAlerts: false,
    hasFreshPassword: false,
    hasRecentLoginActivity: false,
    hasMatureAccount: false,
  });

  useEffect(() => {
    if (!user) return;
    
    Promise.all([
      supabase.from('login_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10),
      supabase.from('trusted_devices')
        .select('*')
        .eq('user_id', user.id)
        .order('last_used_at', { ascending: false }),
      supabase.from('security_alerts')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_read', false)
        .order('created_at', { ascending: false })
        .limit(5),
    ]).then(async ([logsRes, devicesRes, alertsRes]) => {
      if (logsRes.data) setLoginLogs(logsRes.data);
      if (devicesRes.data) setDevices(devicesRes.data);
      if (alertsRes.data) setAlerts(alertsRes.data);

      // Fetch profile for scoring factors
      const { data: profileRes } = await supabase.from('profiles').select('*').eq('user_id', user.id).single();

      // Recalculate security score on dashboard load
      const hasTrustedDevice = (devicesRes.data?.length ?? 0) > 0;
      const hasNoUnreadAlerts = (alertsRes.data?.length ?? 0) === 0;
      let score = 20; // password set
      if (hasTrustedDevice) score += 10; // trusted device
      score += 30; // MFA enabled (always on)
      if (hasNoUnreadAlerts) score += 10; // no unread alerts

      // Password age: +10 if changed within last 90 days
      const profileData = profileRes;
      let hasFreshPassword = false;
      if (profileData?.password_changed_at) {
        const daysSinceChange = (Date.now() - new Date(profileData.password_changed_at).getTime()) / (1000 * 60 * 60 * 24);
        hasFreshPassword = daysSinceChange <= 90;
        if (hasFreshPassword) score += 10;
      }

      // Login frequency: +10 if 3+ logins in last 30 days
      const recentLogins = (logsRes.data ?? []).filter(l => {
        const age = (Date.now() - new Date(l.created_at).getTime()) / (1000 * 60 * 60 * 24);
        return age <= 30 && l.status === 'success';
      });
      const hasRecentLoginActivity = recentLogins.length >= 3;
      if (hasRecentLoginActivity) score += 10;

      // Account age: +10 if account older than 30 days
      let hasMatureAccount = false;
      if (profileData?.created_at) {
        const accountAge = (Date.now() - new Date(profileData.created_at).getTime()) / (1000 * 60 * 60 * 24);
        hasMatureAccount = accountAge >= 30;
        if (hasMatureAccount) score += 10;
      }

      const finalScore = Math.min(score, 100);
      setCalculatedSecurityScore(finalScore);
      setScoreBreakdown({
        hasTrustedDevice,
        hasNoUnreadAlerts,
        hasFreshPassword,
        hasRecentLoginActivity,
        hasMatureAccount,
      });
      await supabase.from('profiles').update({ security_score: finalScore }).eq('user_id', user.id);
    });
  }, [user]);

  const securityScore = calculatedSecurityScore ?? profile?.security_score ?? 50;
  const scoreColor = securityScore >= 80 ? 'text-success' : securityScore >= 50 ? 'text-warning' : 'text-destructive';
  const scoreLabel = securityScore >= 80 ? 'SECURE' : securityScore >= 50 ? 'MODERATE' : 'AT RISK';

  const stats = [
    {
      label: 'Security Score',
      value: `${securityScore}`,
      suffix: '/ 100',
      icon: Gauge,
      color: scoreColor,
    },
    {
      label: 'Security Status',
      value: profile?.is_locked ? 'LOCKED' : 'ACTIVE',
      icon: Shield,
      color: profile?.is_locked ? 'text-destructive' : 'text-success',
    },
    {
      label: 'Unread Alerts',
      value: alerts.length.toString(),
      icon: Bell,
      color: alerts.length > 0 ? 'text-warning' : 'text-success',
    },
    {
      label: 'Trusted Devices',
      value: devices.length.toString(),
      icon: Fingerprint,
      color: 'text-primary',
    },
    {
      label: 'Login Activity',
      value: loginLogs.length.toString(),
      icon: Activity,
      color: 'text-accent',
    },
    {
      label: 'Role',
      value: (roles.includes('admin') ? 'ADMIN' : roles.includes('security_analyst') ? 'SECURITY ANALYST' : 'USER'),
      icon: Lock,
      color: 'text-warning',
    },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">
          Welcome, <span className="cyber-gradient-text">{profile?.full_name || 'Agent'}</span>
        </h1>
        <p className="text-muted-foreground font-mono text-sm">SECURITY DASHBOARD // STATUS OVERVIEW</p>
      </div>

      {/* Security Score Card */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Gauge className={`h-8 w-8 ${scoreColor}`} />
            <div>
              <h2 className="text-lg font-bold">Security Score</h2>
              <p className="text-xs font-mono text-muted-foreground">ACCOUNT HEALTH ASSESSMENT</p>
            </div>
          </div>
          <div className="text-right">
            <p className={`text-4xl font-bold font-mono ${scoreColor}`}>{securityScore}</p>
            <p className={`text-xs font-mono ${scoreColor}`}>{scoreLabel}</p>
          </div>
        </div>
        <Progress value={securityScore} className="h-3" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs font-mono text-muted-foreground">
          <span>✓ Password Set (+20)</span>
          <span>{scoreBreakdown.hasTrustedDevice ? '✓' : '○'} Trusted Device (+10)</span>
          <span>✓ MFA Enabled (+30)</span>
          <span>{scoreBreakdown.hasNoUnreadAlerts ? '✓' : '✗'} No Unread Alerts (+10)</span>
          <span>{scoreBreakdown.hasFreshPassword ? '✓' : '○'} Fresh Password (+10)</span>
          <span>{scoreBreakdown.hasRecentLoginActivity ? '✓' : '○'} Active User (+10)</span>
          <span>{scoreBreakdown.hasMatureAccount ? '✓' : '○'} Account Age (+10)</span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="cyber-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{stat.label}</span>
              <stat.icon className={`h-5 w-5 ${stat.color}`} />
            </div>
            <p className={`text-2xl font-bold font-mono ${stat.color}`}>
              {stat.value}
              {(stat as any).suffix && <span className="text-sm text-muted-foreground ml-1">{(stat as any).suffix}</span>}
            </p>
          </div>
        ))}
      </div>

      {/* Alert Health */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className={`h-5 w-5 ${alerts.length > 0 ? 'text-warning' : 'text-success'}`} />
          <h2 className="text-lg font-bold">Alert Status</h2>
        </div>
        {alerts.length === 0 ? (
          <div className="flex items-start gap-3 p-4 rounded-md border border-success/20 bg-success/5">
            <CheckCircle2 className="h-5 w-5 text-success mt-0.5" />
            <div>
              <p className="text-sm font-medium text-success">No unread security alerts</p>
              <p className="text-xs text-muted-foreground">
                This means no current suspicious activity is waiting for your review. The alert system is still active and will show incidents here when they are detected.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex items-center gap-3 p-3 bg-warning/5 rounded-md border border-warning/20">
                <span className={`text-xs font-mono px-2 py-0.5 rounded ${
                  alert.severity === 'critical' ? 'bg-destructive/20 text-destructive' :
                  'bg-warning/20 text-warning'
                }`}>{alert.severity?.toUpperCase()}</span>
                <span className="text-sm flex-1">{alert.message}</span>
                <span className="text-xs text-muted-foreground">{formatToIST(alert.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Login Activity */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">Recent Login Activity</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Status</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Time</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Device</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Suspicious</th>
              </tr>
            </thead>
            <tbody>
              {loginLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground">No login activity recorded</td>
                </tr>
              ) : (
                loginLogs.map((log) => (
                  <tr key={log.id} className="border-b border-border/50 hover:bg-secondary/50">
                    <td className="py-3 px-2">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded ${
                        log.status === 'success' ? 'bg-success/10 text-success' :
                        log.status === 'failed' ? 'bg-destructive/10 text-destructive' :
                        'bg-warning/10 text-warning'
                      }`}>
                        {log.status === 'success' ? <CheckCircle2 className="h-3 w-3" /> : null}
                        {log.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-muted-foreground font-mono text-xs">
                      {formatToIST(log.created_at)}
                    </td>
                    <td className="py-3 px-2 text-muted-foreground text-xs truncate max-w-[200px]">
                      {log.user_agent?.substring(0, 50) || 'Unknown'}
                    </td>
                    <td className="py-3 px-2">
                      {log.is_suspicious && (
                        <span className="text-destructive text-xs font-mono">⚠ ALERT</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Trusted Devices */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">Trusted Devices</h2>
        </div>
        {devices.length === 0 ? (
          <p className="text-muted-foreground text-sm">No trusted devices registered</p>
        ) : (
          <div className="grid gap-3">
            {devices.map((device) => (
              <div key={device.id} className="flex items-center justify-between p-3 bg-secondary/50 rounded-md border border-border/50">
                <div>
                  <p className="text-sm font-medium">{device.device_name || 'Unknown Device'}</p>
                  <p className="text-xs text-muted-foreground font-mono">{device.device_fingerprint}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Last used: {formatToIST(device.last_used_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
