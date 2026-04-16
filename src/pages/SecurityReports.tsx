import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FileText, Download, Loader2, Shield, Users, Activity, AlertTriangle, Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface ReportData {
  totalUsers: number;
  totalLogins: number;
  successRate: number;
  failedAttempts: number;
  suspiciousCount: number;
  blockedIps: number;
  avgSecurityScore: number;
  topIps: { ip: string; count: number }[];
  topCountries: { country: string; count: number }[];
  recentAlerts: number;
  lockedAccounts: number;
}

export default function SecurityReports() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReportData();
  }, []);

  const loadReportData = async () => {
    setLoading(true);
    const [logsRes, profilesRes, blockedRes, alertsRes] = await Promise.all([
      supabase.from('login_logs').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('profiles').select('security_score, is_locked'),
      supabase.from('blocked_ips').select('id'),
      supabase.from('security_alerts').select('id').gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    ]);

    const logs = logsRes.data || [];
    const profiles = profilesRes.data || [];
    const blocked = blockedRes.data || [];
    const alerts = alertsRes.data || [];

    const successCount = logs.filter((l: any) => l.status === 'success').length;
    const failedCount = logs.filter((l: any) => l.status === 'failed' || l.status === 'blocked').length;
    const suspicious = logs.filter((l: any) => l.is_suspicious).length;
    const avgScore = profiles.length > 0
      ? Math.round(profiles.reduce((sum: number, p: any) => sum + (p.security_score || 0), 0) / profiles.length)
      : 0;
    const locked = profiles.filter((p: any) => p.is_locked).length;

    // IP frequency
    const ipCounts: Record<string, number> = {};
    const countryCounts: Record<string, number> = {};
    for (const log of logs) {
      const l = log as any;
      if (l.ip_address) ipCounts[l.ip_address] = (ipCounts[l.ip_address] || 0) + 1;
      if (l.geo_country) countryCounts[l.geo_country] = (countryCounts[l.geo_country] || 0) + 1;
    }

    const topIps = Object.entries(ipCounts).sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([ip, count]) => ({ ip, count }));
    const topCountries = Object.entries(countryCounts).sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([country, count]) => ({ country, count }));

    setData({
      totalUsers: profiles.length,
      totalLogins: logs.length,
      successRate: logs.length > 0 ? Math.round((successCount / logs.length) * 100) : 0,
      failedAttempts: failedCount,
      suspiciousCount: suspicious,
      blockedIps: blocked.length,
      avgSecurityScore: avgScore,
      topIps,
      topCountries,
      recentAlerts: alerts.length,
      lockedAccounts: locked,
    });
    setLoading(false);
  };

  const exportCSV = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Users', data.totalUsers],
      ['Total Login Events', data.totalLogins],
      ['Login Success Rate', `${data.successRate}%`],
      ['Failed Login Attempts', data.failedAttempts],
      ['Suspicious Events', data.suspiciousCount],
      ['Blocked IPs', data.blockedIps],
      ['Average Security Score', data.avgSecurityScore],
      ['Locked Accounts', data.lockedAccounts],
      ['Alerts (7 days)', data.recentAlerts],
      [''],
      ['Top IP Addresses', 'Event Count'],
      ...data.topIps.map(ip => [ip.ip, ip.count]),
      [''],
      ['Top Countries', 'Event Count'],
      ...data.topCountries.map(c => [c.country, c.count]),
    ];

    const csv = rows.map(r => Array.isArray(r) ? r.join(',') : r).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `security-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Report exported as CSV');
  };

  const stats = data ? [
    { label: 'Total Users', value: data.totalUsers, icon: Users, color: 'text-accent' },
    { label: 'Login Success Rate', value: `${data.successRate}%`, icon: Activity, color: 'text-success' },
    { label: 'Failed Attempts', value: data.failedAttempts, icon: AlertTriangle, color: 'text-destructive' },
    { label: 'Suspicious Events', value: data.suspiciousCount, icon: AlertTriangle, color: 'text-warning' },
    { label: 'Blocked IPs', value: data.blockedIps, icon: Globe, color: 'text-destructive' },
    { label: 'Avg Security Score', value: data.avgSecurityScore, icon: Shield, color: 'text-primary' },
    { label: 'Locked Accounts', value: data.lockedAccounts, icon: Shield, color: 'text-destructive' },
    { label: 'Alerts (7 days)', value: data.recentAlerts, icon: AlertTriangle, color: 'text-warning' },
  ] : [];

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">Security Reports</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">SYSTEM INTELLIGENCE // REPORT GENERATOR</p>
        </div>
        <Button onClick={exportCSV} disabled={!data} className="gap-2">
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map(stat => (
              <div key={stat.label} className="cyber-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{stat.label}</span>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
                <p className={`text-3xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top IPs */}
            <div className="cyber-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">Top IP Addresses</h2>
              </div>
              <div className="space-y-2">
                {data?.topIps.map((ip, i) => (
                  <div key={ip.ip} className="flex items-center justify-between p-2 bg-secondary/30 rounded">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono text-muted-foreground w-6">#{i + 1}</span>
                      <span className="text-sm font-mono">{ip.ip}</span>
                    </div>
                    <span className="text-sm font-mono text-accent">{ip.count} events</span>
                  </div>
                ))}
                {data?.topIps.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">No IP data available</p>
                )}
              </div>
            </div>

            {/* Top Countries */}
            <div className="cyber-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">Top Login Countries</h2>
              </div>
              <div className="space-y-2">
                {data?.topCountries.map((c, i) => (
                  <div key={c.country} className="flex items-center justify-between p-2 bg-secondary/30 rounded">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono text-muted-foreground w-6">#{i + 1}</span>
                      <span className="text-sm font-mono">{c.country}</span>
                    </div>
                    <span className="text-sm font-mono text-accent">{c.count} events</span>
                  </div>
                ))}
                {data?.topCountries.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">No geo data available</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
