import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Activity, AlertTriangle, Shield, TrendingUp,
  CheckCircle2, XCircle, Clock, Eye
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Area, AreaChart
} from 'recharts';
import { formatToIST } from '@/lib/dateUtils';

export default function SecurityDashboard() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('login_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (data) setLogs(data);
        setLoading(false);
      });
  }, []);

  const successCount = logs.filter(l => l.status === 'success').length;
  const failedCount = logs.filter(l => l.status === 'failed').length;
  const blockedCount = logs.filter(l => l.status === 'blocked').length;
  const suspiciousCount = logs.filter(l => l.is_suspicious).length;

  const statusData = [
    { name: 'Success', value: successCount, color: 'hsl(160, 100%, 45%)' },
    { name: 'Failed', value: failedCount, color: 'hsl(0, 72%, 55%)' },
    { name: 'Blocked', value: blockedCount, color: 'hsl(38, 92%, 50%)' },
  ].filter(d => d.value > 0);

  // Activity over last 7 days
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const dayStr = date.toISOString().split('T')[0];
    const dayLogs = logs.filter(l => l.created_at.startsWith(dayStr));
    return {
      day: date.toLocaleDateString('en', { weekday: 'short' }),
      success: dayLogs.filter(l => l.status === 'success').length,
      failed: dayLogs.filter(l => l.status === 'failed').length,
      total: dayLogs.length,
    };
  });

  const stats = [
    { label: 'Total Logins', value: logs.length, icon: Activity, color: 'text-accent' },
    { label: 'Successful', value: successCount, icon: CheckCircle2, color: 'text-success' },
    { label: 'Failed', value: failedCount, icon: XCircle, color: 'text-destructive' },
    { label: 'Suspicious', value: suspiciousCount, icon: AlertTriangle, color: 'text-warning' },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">
          <span className="cyber-gradient-text">Security Monitor</span>
        </h1>
        <p className="text-muted-foreground font-mono text-sm">REAL-TIME THREAT ANALYSIS // LOGIN INTELLIGENCE</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Activity Chart */}
        <div className="cyber-card p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Login Activity (7 Days)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 16%, 18%)" />
                <XAxis dataKey="day" stroke="hsl(215, 15%, 55%)" fontSize={12} />
                <YAxis stroke="hsl(215, 15%, 55%)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(220, 18%, 10%)',
                    border: '1px solid hsl(220, 16%, 18%)',
                    borderRadius: '8px',
                    color: 'hsl(210, 40%, 92%)',
                  }}
                />
                <Area type="monotone" dataKey="success" stackId="1" stroke="hsl(160, 100%, 45%)" fill="hsl(160, 100%, 45%)" fillOpacity={0.2} />
                <Area type="monotone" dataKey="failed" stackId="1" stroke="hsl(0, 72%, 55%)" fill="hsl(0, 72%, 55%)" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution */}
        <div className="cyber-card p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Login Status Distribution
          </h2>
          <div className="h-64">
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(220, 18%, 10%)',
                      border: '1px solid hsl(220, 16%, 18%)',
                      borderRadius: '8px',
                      color: 'hsl(210, 40%, 92%)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No data available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Suspicious Activity Table */}
      <div className="cyber-card p-6 space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          Recent Login Events
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Email</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Status</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Time</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Reason</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Flag</th>
              </tr>
            </thead>
            <tbody>
              {logs.slice(0, 20).map((log) => (
                <tr key={log.id} className="border-b border-border/50 hover:bg-secondary/50">
                  <td className="py-3 px-2 font-mono text-xs">{log.email}</td>
                  <td className="py-3 px-2">
                    <span className={`text-xs font-mono px-2 py-1 rounded ${
                      log.status === 'success' ? 'bg-success/10 text-success' :
                      log.status === 'failed' ? 'bg-destructive/10 text-destructive' :
                      'bg-warning/10 text-warning'
                    }`}>
                      {log.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-muted-foreground font-mono text-xs">
                    {formatToIST(log.created_at)}
                  </td>
                  <td className="py-3 px-2 text-muted-foreground text-xs">
                    {log.failure_reason || '—'}
                  </td>
                  <td className="py-3 px-2">
                    {log.is_suspicious && (
                      <span className="text-warning text-xs font-mono flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" /> SUSPICIOUS
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">No login events recorded</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
