import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Shield, Ban, Unlock, Plus, Globe, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { formatToIST } from '@/lib/dateUtils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export default function IpManagement() {
  const { user } = useAuth();
  const [blockedIps, setBlockedIps] = useState<any[]>([]);
  const [suspiciousIps, setSuspiciousIps] = useState<{ ip: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [newIp, setNewIp] = useState('');
  const [newReason, setNewReason] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const fetchData = async () => {
    const [blockedRes, logsRes] = await Promise.all([
      supabase.from('blocked_ips').select('*').order('blocked_at', { ascending: false }),
      supabase.from('login_logs').select('ip_address, is_suspicious').eq('is_suspicious', true),
    ]);

    if (blockedRes.data) setBlockedIps(blockedRes.data);

    // Aggregate suspicious IPs
    if (logsRes.data) {
      const ipCounts: Record<string, number> = {};
      logsRes.data.forEach((log: any) => {
        if (log.ip_address) {
          ipCounts[log.ip_address] = (ipCounts[log.ip_address] || 0) + 1;
        }
      });
      const sorted = Object.entries(ipCounts)
        .map(([ip, count]) => ({ ip, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);
      setSuspiciousIps(sorted);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const blockIp = async (ip: string, reason: string) => {
    const { error } = await supabase.from('blocked_ips').insert({
      ip_address: ip,
      reason: reason || 'Manually blocked by admin',
      blocked_by_admin: user?.id,
    } as any);
    if (error) {
      if (error.code === '23505') toast.error('IP is already blocked');
      else toast.error('Failed to block IP');
      return;
    }

    // Log audit event
    await supabase.from('security_audit_logs').insert({
      user_id: user?.id,
      action: 'ip_blocked',
      ip_address: ip,
      device: navigator.userAgent,
      metadata: { reason, blocked_ip: ip },
    } as any);

    toast.success(`Blocked ${ip}`);
    setNewIp('');
    setNewReason('');
    setDialogOpen(false);
    fetchData();
  };

  const unblockIp = async (id: string, ip: string) => {
    await supabase.from('blocked_ips').delete().eq('id', id);

    await supabase.from('security_audit_logs').insert({
      user_id: user?.id,
      action: 'ip_unblocked',
      ip_address: ip,
      device: navigator.userAgent,
      metadata: { unblocked_ip: ip },
    } as any);

    toast.success(`Unblocked ${ip}`);
    fetchData();
  };

  const isBlocked = (ip: string) => blockedIps.some(b => b.ip_address === ip);

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">IP Address Management</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">NETWORK ACCESS CONTROL // IP BLOCKLIST</p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> Block IP
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Block IP Address</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <Input
                placeholder="IP Address (e.g., 192.168.1.1)"
                value={newIp}
                onChange={(e) => setNewIp(e.target.value)}
              />
              <Input
                placeholder="Reason for blocking"
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
              />
              <Button
                onClick={() => blockIp(newIp, newReason)}
                disabled={!newIp.trim()}
                className="w-full gap-2"
              >
                <Ban className="h-4 w-4" /> Block IP
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Blocked IPs</span>
            <Ban className="h-5 w-5 text-destructive" />
          </div>
          <p className="text-3xl font-bold font-mono text-destructive">{blockedIps.length}</p>
        </div>
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Suspicious IPs</span>
            <AlertTriangle className="h-5 w-5 text-warning" />
          </div>
          <p className="text-3xl font-bold font-mono text-warning">{suspiciousIps.length}</p>
        </div>
        <div className="cyber-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Network Status</span>
            <Shield className="h-5 w-5 text-success" />
          </div>
          <p className="text-2xl font-bold font-mono text-success">MONITORING</p>
        </div>
      </div>

      {/* Blocked IPs Table */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Ban className="h-5 w-5 text-destructive" />
          <h2 className="text-lg font-bold">Blocked IP Addresses</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">IP Address</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Reason</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Blocked At</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {blockedIps.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground">No blocked IPs</td>
                </tr>
              ) : (
                blockedIps.map((ip) => (
                  <tr key={ip.id} className="border-b border-border/50 hover:bg-secondary/50">
                    <td className="py-3 px-2 font-mono text-xs text-destructive">{ip.ip_address}</td>
                    <td className="py-3 px-2 text-xs text-muted-foreground">{ip.reason || '—'}</td>
                    <td className="py-3 px-2 text-muted-foreground font-mono text-xs">
                      {formatToIST(ip.blocked_at)}
                    </td>
                    <td className="py-3 px-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => unblockIp(ip.id, ip.ip_address)}
                        className="text-xs gap-1"
                      >
                        <Unlock className="h-3 w-3" /> Unblock
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspicious IPs */}
      <div className="cyber-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <h2 className="text-lg font-bold">Suspicious IP Activity</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">IP Address</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Suspicious Events</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Status</th>
                <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {suspiciousIps.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground">No suspicious IPs detected</td>
                </tr>
              ) : (
                suspiciousIps.map((item) => (
                  <tr key={item.ip} className="border-b border-border/50 hover:bg-secondary/50">
                    <td className="py-3 px-2 font-mono text-xs text-warning">{item.ip}</td>
                    <td className="py-3 px-2 font-mono text-xs">
                      <span className={item.count >= 5 ? 'text-destructive' : 'text-warning'}>{item.count}</span>
                    </td>
                    <td className="py-3 px-2">
                      <span className={`text-xs font-mono px-2 py-1 rounded ${
                        isBlocked(item.ip) ? 'bg-destructive/10 text-destructive' : 'bg-warning/10 text-warning'
                      }`}>
                        {isBlocked(item.ip) ? 'BLOCKED' : 'MONITORED'}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      {!isBlocked(item.ip) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => blockIp(item.ip, `Suspicious activity: ${item.count} events`)}
                          className="text-xs gap-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                        >
                          <Ban className="h-3 w-3" /> Block
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
