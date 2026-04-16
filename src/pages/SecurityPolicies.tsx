import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Settings, Save, RotateCcw, Loader2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

interface Policy {
  id: string;
  policy_key: string;
  policy_value: string;
  description: string | null;
}

const BOOLEAN_POLICIES = ['require_uppercase', 'require_numbers', 'require_special_chars'];

export default function SecurityPolicies() {
  const { user } = useAuth();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [modified, setModified] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from('security_policies').select('*').order('policy_key')
      .then(({ data }) => {
        if (data) setPolicies(data as any);
        setLoading(false);
      });
  }, []);

  const handleChange = (key: string, value: string) => {
    setModified(prev => ({ ...prev, [key]: value }));
  };

  const getValue = (policy: Policy) => modified[policy.policy_key] ?? policy.policy_value;

  const handleSave = async () => {
    setSaving(true);
    const entries = Object.entries(modified);
    let errors = 0;

    for (const [key, value] of entries) {
      const { error } = await supabase
        .from('security_policies')
        .update({ policy_value: value, updated_by: user?.id, updated_at: new Date().toISOString() } as any)
        .eq('policy_key', key);
      if (error) errors++;
    }

    if (errors === 0) {
      toast.success(`${entries.length} policies updated successfully`);
      setPolicies(prev => prev.map(p => modified[p.policy_key] ? { ...p, policy_value: modified[p.policy_key] } : p));
      setModified({});
    } else {
      toast.error('Some policies failed to update');
    }
    setSaving(false);
  };

  const handleReset = () => setModified({});

  const groups: Record<string, Policy[]> = {};
  for (const p of policies) {
    const group = p.policy_key.includes('password') || p.policy_key.includes('require')
      ? 'Password Policy'
      : p.policy_key.includes('session') || p.policy_key.includes('otp')
      ? 'Session & MFA'
      : p.policy_key.includes('rate') || p.policy_key.includes('captcha')
      ? 'Rate Limiting & CAPTCHA'
      : 'Login Security';
    if (!groups[group]) groups[group] = [];
    groups[group].push(p);
  }

  const hasChanges = Object.keys(modified).length > 0;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">Security Policies</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">SYSTEM CONFIGURATION // POLICY MANAGEMENT</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleReset} disabled={!hasChanges || saving} className="gap-2">
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
          <Button onClick={handleSave} disabled={!hasChanges || saving} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save {hasChanges ? `(${Object.keys(modified).length})` : ''}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Object.entries(groups).map(([groupName, groupPolicies]) => (
            <div key={groupName} className="cyber-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">{groupName}</h2>
              </div>
              <div className="space-y-4">
                {groupPolicies.map(policy => {
                  const isBool = BOOLEAN_POLICIES.includes(policy.policy_key);
                  const currentVal = getValue(policy);
                  const isModified = modified[policy.policy_key] !== undefined;
                  return (
                    <div key={policy.id} className={`p-3 rounded-md border ${isModified ? 'border-primary/50 bg-primary/5' : 'border-border/50 bg-secondary/30'}`}>
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium font-mono">
                            {policy.policy_key.replace(/_/g, ' ').toUpperCase()}
                          </p>
                          {policy.description && (
                            <p className="text-xs text-muted-foreground mt-0.5">{policy.description}</p>
                          )}
                        </div>
                        {isBool ? (
                          <Switch
                            checked={currentVal === 'true'}
                            onCheckedChange={(checked) => handleChange(policy.policy_key, checked ? 'true' : 'false')}
                          />
                        ) : (
                          <Input
                            type="number"
                            value={currentVal}
                            onChange={(e) => handleChange(policy.policy_key, e.target.value)}
                            className="w-24 bg-secondary text-right"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
