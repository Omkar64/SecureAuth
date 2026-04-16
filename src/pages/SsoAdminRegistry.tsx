import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from '@/components/ui/table';
import {
  Server, Plus, Trash2, Eye, EyeOff, Copy, CheckCircle, XCircle, RefreshCw, Shield
} from 'lucide-react';
import { toast } from 'sonner';

export default function SsoAdminRegistry() {
  const { user, hasRole } = useAuth();
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [formData, setFormData] = useState({
    application_name: '',
    redirect_uri: '',
    description: '',
    allowed_scopes: 'openid,profile,email',
  });
  const [saving, setSaving] = useState(false);

  const fetchApps = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('sso_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setApps(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchApps();
  }, []);

  const handleRegister = async () => {
    if (!formData.application_name || !formData.redirect_uri) {
      toast.error('Application name and redirect URI are required');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('sso_applications').insert({
      application_name: formData.application_name,
      redirect_uri: formData.redirect_uri,
      description: formData.description || null,
      allowed_scopes: formData.allowed_scopes.split(',').map(s => s.trim()),
      created_by: user!.id,
    } as any);
    setSaving(false);
    if (error) {
      toast.error('Failed to register application: ' + error.message);
    } else {
      toast.success('Application registered!');
      setDialogOpen(false);
      setFormData({ application_name: '', redirect_uri: '', description: '', allowed_scopes: 'openid,profile,email' });
      fetchApps();
    }
  };

  const handleToggleActive = async (appId: string, currentActive: boolean) => {
    const { error } = await supabase
      .from('sso_applications')
      .update({ is_active: !currentActive } as any)
      .eq('id', appId);
    if (error) {
      toast.error('Failed to update');
    } else {
      toast.success(currentActive ? 'Application deactivated' : 'Application activated');
      fetchApps();
    }
  };

  const handleDelete = async (appId: string, name: string) => {
    if (!confirm(`Delete "${name}"? This will revoke all tokens issued to this app.`)) return;
    const { error } = await supabase.from('sso_applications').delete().eq('id', appId);
    if (error) {
      toast.error('Failed to delete: ' + error.message);
    } else {
      toast.success('Application deleted');
      fetchApps();
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  const isAdmin = hasRole('admin');

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold cyber-gradient-text flex items-center gap-2">
            <Server className="h-7 w-7" />
            Application Registry
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Register and manage trusted applications for SSO
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchApps}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          {isAdmin && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="cyber" size="sm">
                  <Plus className="h-4 w-4 mr-1" /> Register App
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border">
                <DialogHeader>
                  <DialogTitle className="cyber-gradient-text">Register New Application</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-2">
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Application Name</Label>
                    <Input
                      value={formData.application_name}
                      onChange={e => setFormData(d => ({ ...d, application_name: e.target.value }))}
                      placeholder="My CRM Application"
                      className="bg-secondary"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Redirect URI</Label>
                    <Input
                      value={formData.redirect_uri}
                      onChange={e => setFormData(d => ({ ...d, redirect_uri: e.target.value }))}
                      placeholder="https://myapp.example.com/callback"
                      className="bg-secondary"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Description</Label>
                    <Textarea
                      value={formData.description}
                      onChange={e => setFormData(d => ({ ...d, description: e.target.value }))}
                      placeholder="Brief description of the application..."
                      className="bg-secondary"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Allowed Scopes (comma-separated)</Label>
                    <Input
                      value={formData.allowed_scopes}
                      onChange={e => setFormData(d => ({ ...d, allowed_scopes: e.target.value }))}
                      className="bg-secondary"
                    />
                  </div>
                  <Button variant="cyber" className="w-full" onClick={handleRegister} disabled={saving}>
                    {saving ? 'Registering...' : 'Register Application'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="cyber-card p-4 text-center">
          <p className="text-2xl font-bold text-primary">{apps.length}</p>
          <p className="text-xs text-muted-foreground font-mono">Total Apps</p>
        </div>
        <div className="cyber-card p-4 text-center">
          <p className="text-2xl font-bold text-success">{apps.filter(a => a.is_active).length}</p>
          <p className="text-xs text-muted-foreground font-mono">Active</p>
        </div>
        <div className="cyber-card p-4 text-center">
          <p className="text-2xl font-bold text-destructive">{apps.filter(a => !a.is_active).length}</p>
          <p className="text-xs text-muted-foreground font-mono">Inactive</p>
        </div>
      </div>

      {/* Apps Table */}
      <div className="cyber-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted-foreground">Loading applications...</div>
        ) : apps.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Server className="h-12 w-12 mx-auto mb-2 opacity-30" />
            No applications registered yet
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Application</TableHead>
                <TableHead>Client ID</TableHead>
                <TableHead>Client Secret</TableHead>
                <TableHead>Redirect URI</TableHead>
                <TableHead>Status</TableHead>
                {isAdmin && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.map(app => (
                <TableRow key={app.id}>
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">{app.application_name}</p>
                      <p className="text-xs text-muted-foreground">{app.description || '—'}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <code className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded font-mono">
                        {app.client_id?.slice(0, 12)}...
                      </code>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyToClipboard(app.client_id, 'Client ID')}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono">
                        {showSecrets[app.id] ? app.client_secret : '••••••••••••'}
                      </code>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowSecrets(s => ({ ...s, [app.id]: !s[app.id] }))}>
                        {showSecrets[app.id] ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </Button>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyToClipboard(app.client_secret, 'Client Secret')}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <code className="text-xs text-muted-foreground font-mono break-all">{app.redirect_uri}</code>
                  </TableCell>
                  <TableCell>
                    {app.is_active ? (
                      <Badge className="bg-success/20 text-success border-success/30">Active</Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">Inactive</Badge>
                    )}
                  </TableCell>
                  {isAdmin && (
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost" size="icon" className="h-7 w-7"
                          onClick={() => handleToggleActive(app.id, app.is_active)}
                        >
                          {app.is_active ? <XCircle className="h-4 w-4 text-warning" /> : <CheckCircle className="h-4 w-4 text-success" />}
                        </Button>
                        <Button
                          variant="ghost" size="icon" className="h-7 w-7"
                          onClick={() => handleDelete(app.id, app.application_name)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Integration Guide */}
      <div className="cyber-card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          Integration Guide
        </h2>
        <div className="space-y-3 text-sm text-muted-foreground">
          <div>
            <p className="font-medium text-foreground mb-1">1. Authorization Endpoint</p>
            <code className="text-xs bg-muted px-3 py-1 rounded block font-mono">
              POST /functions/v1/sso-authorize
            </code>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">2. Token Exchange Endpoint</p>
            <code className="text-xs bg-muted px-3 py-1 rounded block font-mono">
              POST /functions/v1/sso-token
            </code>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">3. Token Validation Endpoint</p>
            <code className="text-xs bg-muted px-3 py-1 rounded block font-mono">
              POST /functions/v1/sso-validate-token
            </code>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">4. Logout Endpoint</p>
            <code className="text-xs bg-muted px-3 py-1 rounded block font-mono">
              POST /functions/v1/sso-logout
            </code>
          </div>
        </div>
      </div>
    </div>
  );
}
