import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  BarChart3, TrendingUp, PieChart as PieChartIcon, Activity,
  Clock, Shield, AlertTriangle, Globe, Users
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line
} from 'recharts';

const COLORS = {
  success: 'hsl(160, 100%, 45%)',
  failed: 'hsl(0, 72%, 55%)',
  blocked: 'hsl(38, 92%, 50%)',
  otp: 'hsl(200, 100%, 50%)',
  primary: 'hsl(160, 100%, 45%)',
  accent: 'hsl(200, 100%, 50%)',
};

export default function SecurityAnalytics() {
  const [loginLogs, setLoginLogs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      supabase.from('login_logs').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('security_audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
    ]).then(([loginRes, auditRes]) => {
      if (loginRes.data) setLoginLogs(loginRes.data);
      if (auditRes.data) setAuditLogs(auditRes.data);
      setLoading(false);
    });
  }, []);

  // Stats
  const totalLogins = loginLogs.length;
  const successCount = loginLogs.filter(l => l.status === 'success').length;
  const failedCount = loginLogs.filter(l => l.status === 'failed').length;
  const blockedCount = loginLogs.filter(l => l.status === 'blocked').length;
  const suspiciousCount = loginLogs.filter(l => l.is_suspicious).length;
  const otpCount = loginLogs.filter(l => l.status === 'otp_verified').length;

  // Success rate
  const successRate = totalLogins > 0 ? Math.round((successCount / totalLogins) * 100) : 0;

  // Hourly distribution (last 24 hours)
  const hourlyData = Array.from({ length: 24 }, (_, i) => {
    const hour = new Date();
    hour.setHours(hour.getHours() - (23 - i), 0, 0, 0);
    const hourStr = hour.getHours();
    const logsInHour = loginLogs.filter(l => {
      const logDate = new Date(l.created_at);
      return logDate.getHours() === hourStr && 
        logDate.getDate() === hour.getDate();
    });
    return {
      hour: `${hourStr}:00`,
      total: logsInHour.length,
      success: logsInHour.filter(l => l.status === 'success').length,
      failed: logsInHour.filter(l => l.status === 'failed').length,
    };
  });

  // Last 7 days trend
  const dailyData = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const dayStr = date.toISOString().split('T')[0];
    const dayLogs = loginLogs.filter(l => l.created_at.startsWith(dayStr));
    return {
      day: date.toLocaleDateString('en', { weekday: 'short' }),
      success: dayLogs.filter(l => l.status === 'success').length,
      failed: dayLogs.filter(l => l.status === 'failed').length,
      suspicious: dayLogs.filter(l => l.is_suspicious).length,
    };
  });

  // Status distribution
  const statusData = [
    { name: 'Success', value: successCount, color: COLORS.success },
    { name: 'Failed', value: failedCount, color: COLORS.failed },
    { name: 'Blocked', value: blockedCount, color: COLORS.blocked },
    { name: 'OTP Verified', value: otpCount, color: COLORS.otp },
  ].filter(d => d.value > 0);

  // Top suspicious IPs
  const ipCounts: Record<string, { total: number; suspicious: number }> = {};
  loginLogs.forEach(log => {
    const ip = log.ip_address || 'unknown';
    if (!ipCounts[ip]) ipCounts[ip] = { total: 0, suspicious: 0 };
    ipCounts[ip].total++;
    if (log.is_suspicious) ipCounts[ip].suspicious++;
  });
  const topIps = Object.entries(ipCounts)
    .map(([ip, data]) => ({ ip, ...data }))
    .sort((a, b) => b.suspicious - a.suspicious)
    .slice(0, 10);

  // Audit action distribution
  const actionCounts: Record<string, number> = {};
  auditLogs.forEach(log => {
    actionCounts[log.action] = (actionCounts[log.action] || 0) + 1;
  });
  const actionData = Object.entries(actionCounts)
    .map(([action, count]) => ({ action: action.replace(/_/g, ' '), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const stats = [
    { label: 'Total Events', value: totalLogins, icon: Activity, color: 'text-accent' },
    { label: 'Success Rate', value: `${successRate}%`, icon: TrendingUp, color: successRate > 70 ? 'text-success' : 'text-warning' },
    { label: 'Failed Attempts', value: failedCount, icon: AlertTriangle, color: 'text-destructive' },
    { label: 'Suspicious', value: suspiciousCount, icon: Shield, color: 'text-warning' },
  ];

  const chartStyle = {
    backgroundColor: 'hsl(220, 18%, 10%)',
    border: '1px solid hsl(220, 16%, 18%)',
    borderRadius: '8px',
    color: 'hsl(210, 40%, 92%)',
  };

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">
          <span className="cyber-gradient-text">Security Analytics</span>
        </h1>
        <p className="text-muted-foreground font-mono text-sm">ADVANCED THREAT INTELLIGENCE // DATA VISUALIZATION</p>
      </div>

      {/* Stats Grid */}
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

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Login Activity Over Time */}
        <div className="cyber-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">7-Day Login Trend</h2>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 16%, 18%)" />
                <XAxis dataKey="day" stroke="hsl(215, 15%, 55%)" fontSize={12} />
                <YAxis stroke="hsl(215, 15%, 55%)" fontSize={12} />
                <Tooltip contentStyle={chartStyle} />
                <Area type="monotone" dataKey="success" stackId="1" stroke={COLORS.success} fill={COLORS.success} fillOpacity={0.3} name="Success" />
                <Area type="monotone" dataKey="failed" stackId="2" stroke={COLORS.failed} fill={COLORS.failed} fillOpacity={0.3} name="Failed" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution */}
        <div className="cyber-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <PieChartIcon className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">Login Status Distribution</h2>
          </div>
          <div className="h-64">
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {statusData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={chartStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">No data</div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hourly Activity */}
        <div className="cyber-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">Hourly Activity (24h)</h2>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 16%, 18%)" />
                <XAxis dataKey="hour" stroke="hsl(215, 15%, 55%)" fontSize={10} interval={2} />
                <YAxis stroke="hsl(215, 15%, 55%)" fontSize={12} />
                <Tooltip contentStyle={chartStyle} />
                <Bar dataKey="success" fill={COLORS.success} name="Success" radius={[2, 2, 0, 0]} />
                <Bar dataKey="failed" fill={COLORS.failed} name="Failed" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Audit Action Distribution */}
        <div className="cyber-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">Audit Event Types</h2>
          </div>
          <div className="h-64">
            {actionData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={actionData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 16%, 18%)" />
                  <XAxis type="number" stroke="hsl(215, 15%, 55%)" fontSize={12} />
                  <YAxis dataKey="action" type="category" stroke="hsl(215, 15%, 55%)" fontSize={10} width={100} />
                  <Tooltip contentStyle={chartStyle} />
                  <Bar dataKey="count" fill={COLORS.accent} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">No audit data</div>
            )}
          </div>
        </div>
      </div>

      {/* Top IP Addresses */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">Top IP Addresses by Activity</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">IP Address</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Total Events</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Suspicious</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Risk Level</th>
              </tr>
            </thead>
            <tbody>
              {topIps.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground">No IP data available</td>
                </tr>
              ) : (
                topIps.map((ip) => {
                  const riskPercent = ip.total > 0 ? (ip.suspicious / ip.total) * 100 : 0;
                  const riskLevel = riskPercent > 50 ? 'HIGH' : riskPercent > 20 ? 'MEDIUM' : 'LOW';
                  const riskColor = riskLevel === 'HIGH' ? 'text-destructive bg-destructive/10' : 
                    riskLevel === 'MEDIUM' ? 'text-warning bg-warning/10' : 'text-success bg-success/10';
                  return (
                    <tr key={ip.ip} className="border-b border-border/50 hover:bg-secondary/50">
                      <td className="py-3 px-2 font-mono text-xs">{ip.ip}</td>
                      <td className="py-3 px-2 font-mono text-xs text-muted-foreground">{ip.total}</td>
                      <td className="py-3 px-2 font-mono text-xs">
                        <span className={ip.suspicious > 0 ? 'text-warning' : 'text-muted-foreground'}>
                          {ip.suspicious}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`text-xs font-mono px-2 py-1 rounded ${riskColor}`}>
                          {riskLevel}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspicious Activity Trend */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <h2 className="text-lg font-bold">Suspicious Activity Trend (7 Days)</h2>
        </div>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 16%, 18%)" />
              <XAxis dataKey="day" stroke="hsl(215, 15%, 55%)" fontSize={12} />
              <YAxis stroke="hsl(215, 15%, 55%)" fontSize={12} />
              <Tooltip contentStyle={chartStyle} />
              <Line type="monotone" dataKey="suspicious" stroke={COLORS.blocked} strokeWidth={2} dot={{ fill: COLORS.blocked }} name="Suspicious Events" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
