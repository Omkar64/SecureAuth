import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { UserPlus, Users, Shield, Mail, Loader2, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { formatToIST } from '@/lib/dateUtils';

interface ProvisionedUser {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  is_locked: boolean;
  user_id: string;
}

export default function UserProvisioning() {
  const { user } = useAuth();
  const [users, setUsers] = useState<ProvisionedUser[]>([]);
  const [roles, setRoles] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  // Form state
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<string>('user');

  const fetchUsers = async () => {
    const [profilesRes, rolesRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_roles').select('*'),
    ]);
    if (profilesRes.data) setUsers(profilesRes.data as any);
    if (rolesRes.data) {
      const roleMap: Record<string, string[]> = {};
      rolesRes.data.forEach((r: any) => {
        if (!roleMap[r.user_id]) roleMap[r.user_id] = [];
        roleMap[r.user_id].push(r.role);
      });
      setRoles(roleMap);
    }
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newName) return;

    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke('provision-user', {
        body: { email: newEmail, full_name: newName, role: newRole },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success(`User ${newEmail} provisioned successfully. Activation email sent.`);
      setNewEmail('');
      setNewName('');
      setNewRole('user');
      setDialogOpen(false);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to provision user');
    }
    setCreating(false);
  };

  const handleRoleChange = async (userId: string, newRoleVal: string) => {
    // Remove existing roles and add new one
    await supabase.from('user_roles').delete().eq('user_id', userId);
    await supabase.from('user_roles').insert({ user_id: userId, role: newRoleVal } as any);
    toast.success('Role updated');
    fetchUsers();
  };

  const handleToggleLock = async (userId: string, currentlyLocked: boolean) => {
    await supabase.from('profiles').update({
      is_locked: !currentlyLocked,
      failed_login_attempts: 0,
      locked_until: null,
    }).eq('user_id', userId);
    toast.success(currentlyLocked ? 'Account activated' : 'Account deactivated');
    fetchUsers();
  };

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">User Provisioning</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">IDENTITY LIFECYCLE // USER MANAGEMENT</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchUsers} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <UserPlus className="h-4 w-4" /> Provision User
              </Button>
            </DialogTrigger>
            <DialogContent className="cyber-card border-border">
              <DialogHeader>
                <DialogTitle className="cyber-gradient-text">Provision New User</DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  Create a new user account. An activation email will be sent automatically.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="space-y-2">
                  <Label className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Full Name</Label>
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    placeholder="John Doe"
                    className="bg-secondary"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Email</Label>
                  <Input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    required
                    placeholder="user@company.com"
                    className="bg-secondary"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Role</Label>
                  <Select value={newRole} onValueChange={setNewRole}>
                    <SelectTrigger className="bg-secondary">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">User</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="security_analyst">Security Analyst</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full gap-2" disabled={creating}>
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  {creating ? 'Provisioning...' : 'Send Activation Email'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="cyber-card p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">User</th>
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Email</th>
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Role</th>
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Status</th>
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Created</th>
                  <th className="text-left py-3 px-2 font-mono text-xs text-muted-foreground uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const userRoles = roles[u.user_id] || ['user'];
                  const primaryRole = userRoles.includes('admin') ? 'admin' : userRoles.includes('security_analyst') ? 'security_analyst' : 'user';
                  return (
                    <tr key={u.id} className="border-b border-border/50 hover:bg-secondary/50">
                      <td className="py-3 px-2 font-medium">{u.full_name || '—'}</td>
                      <td className="py-3 px-2 text-muted-foreground font-mono text-xs">{u.email}</td>
                      <td className="py-3 px-2">
                        <Select value={primaryRole} onValueChange={(val) => handleRoleChange(u.user_id, val)}>
                          <SelectTrigger className="w-36 h-7 text-xs bg-secondary">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="security_analyst">Security Analyst</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`text-xs font-mono px-2 py-1 rounded ${
                          u.is_locked ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'
                        }`}>
                          {u.is_locked ? 'DEACTIVATED' : 'ACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-muted-foreground text-xs">{formatToIST(u.created_at)}</td>
                      <td className="py-3 px-2">
                        <Button
                          variant="cyber-outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => handleToggleLock(u.user_id, u.is_locked)}
                        >
                          {u.is_locked ? (
                            <><CheckCircle2 className="h-3 w-3 mr-1" /> Activate</>
                          ) : (
                            <><XCircle className="h-3 w-3 mr-1" /> Deactivate</>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                {users.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No users provisioned yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
