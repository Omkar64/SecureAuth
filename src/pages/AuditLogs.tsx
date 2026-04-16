import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FileText, Search, Filter, ChevronLeft, ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { formatToIST } from '@/lib/dateUtils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ACTION_TYPES = [
  'all', 'login_success', 'login_failure', 'otp_verified', 'password_reset',
  'account_locked', 'account_unlocked', 'admin_action', 'suspicious_login',
  'ip_blocked', 'ip_unblocked', 'session_terminated', 'device_trusted',
];

const ACTION_COLORS: Record<string, string> = {
  login_success: 'bg-success/10 text-success',
  login_failure: 'bg-destructive/10 text-destructive',
  otp_verified: 'bg-accent/10 text-accent',
  password_reset: 'bg-warning/10 text-warning',
  account_locked: 'bg-destructive/10 text-destructive',
  account_unlocked: 'bg-success/10 text-success',
  admin_action: 'bg-primary/10 text-primary',
  suspicious_login: 'bg-warning/10 text-warning',
  ip_blocked: 'bg-destructive/10 text-destructive',
  ip_unblocked: 'bg-success/10 text-success',
  session_terminated: 'bg-warning/10 text-warning',
  device_trusted: 'bg-accent/10 text-accent',
};

export default function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [page, setPage] = useState(0);
  const pageSize = 50;

  const fetchLogs = async () => {
    setLoading(true);
    let query = supabase
      .from('security_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (actionFilter !== 'all') {
      query = query.eq('action', actionFilter);
    }

    const { data } = await query;
    if (data) setLogs(data);
    setLoading(false);
  };

  useEffect(() => { fetchLogs(); }, [page, actionFilter]);

  const filtered = searchTerm
    ? logs.filter(l =>
        l.ip_address?.includes(searchTerm) ||
        l.device?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        l.action?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : logs;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">
          <span className="cyber-gradient-text">Security Audit Logs</span>
        </h1>
        <p className="text-muted-foreground font-mono text-sm">COMPREHENSIVE EVENT TRACKING // FORENSIC ANALYSIS</p>
      </div>

      {/* Filters */}
      <div className="cyber-card p-4 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by IP, device, action..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 bg-secondary border-border"
          />
        </div>
        <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[200px] bg-secondary border-border">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filter by action" />
          </SelectTrigger>
          <SelectContent>
            {ACTION_TYPES.map(a => (
              <SelectItem key={a} value={a}>
                {a === 'all' ? 'All Actions' : a.replace(/_/g, ' ').toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Logs Table */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">Event Log</h2>
          <span className="text-xs font-mono text-muted-foreground ml-auto">
            {filtered.length} events
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Action</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">IP Address</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Device</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Timestamp</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    {loading ? 'Loading...' : 'No audit logs found'}
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="border-b border-border/50 hover:bg-secondary/50">
                    <td className="py-3 px-2">
                      <span className={`text-xs font-mono px-2 py-1 rounded ${ACTION_COLORS[log.action] || 'bg-muted text-muted-foreground'}`}>
                        {log.action?.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-2 font-mono text-xs text-muted-foreground">{log.ip_address || '—'}</td>
                    <td className="py-3 px-2 text-xs text-muted-foreground truncate max-w-[200px]">{log.device || '—'}</td>
                    <td className="py-3 px-2 text-muted-foreground font-mono text-xs">
                      {formatToIST(log.created_at)}
                    </td>
                    <td className="py-3 px-2 text-xs text-muted-foreground truncate max-w-[200px]">
                      {log.metadata && Object.keys(log.metadata).length > 0
                        ? JSON.stringify(log.metadata).substring(0, 60)
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.max(0, page - 1))}
            disabled={page === 0}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <span className="text-xs font-mono text-muted-foreground">Page {page + 1}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page + 1)}
            disabled={filtered.length < pageSize}
            className="gap-1"
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
