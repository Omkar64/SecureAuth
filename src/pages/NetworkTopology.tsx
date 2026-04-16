import { Shield, Monitor, Server, Database, Globe, Lock, ArrowRight, Wifi, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const layers = [
  {
    label: 'Client Layer',
    color: 'border-blue-500/50 bg-blue-500/5',
    badgeClass: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    items: [
      { icon: Monitor, name: 'Web Browser', desc: 'React SPA (Vite + TypeScript)' },
      { icon: Wifi, name: 'Device Fingerprint', desc: 'Browser & OS detection' },
    ],
  },
  {
    label: 'Identity & Access Layer (SecureAuth IdP)',
    color: 'border-primary/50 bg-primary/5',
    badgeClass: 'bg-primary/20 text-primary border-primary/30',
    items: [
      { icon: Shield, name: 'Authentication Engine', desc: 'Login, MFA/OTP, Session Mgmt' },
      { icon: Lock, name: 'Authorization (RBAC)', desc: 'Role-based access: admin, analyst, user' },
      { icon: Globe, name: 'SSO / OAuth 2.0 Provider', desc: 'Authorization Code Flow, token issuance' },
    ],
  },
  {
    label: 'Security Enforcement Layer',
    color: 'border-amber-500/50 bg-amber-500/5',
    badgeClass: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    items: [
      { icon: Lock, name: 'IP Allow/Block Lists', desc: 'Network-level access control' },
      { icon: Shield, name: 'Brute-Force Protection', desc: 'Account lockout after failed attempts' },
      { icon: Globe, name: 'Risk Scoring Engine', desc: 'Geo-IP, device, time-based anomaly detection' },
    ],
  },
  {
    label: 'Backend Services Layer',
    color: 'border-emerald-500/50 bg-emerald-500/5',
    badgeClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    items: [
      { icon: Server, name: 'Edge Functions', desc: 'send-otp, check-login, sso-token, sso-authorize' },
      { icon: Database, name: 'PostgreSQL Database', desc: 'Profiles, OTP codes, login logs, sessions, policies' },
      { icon: Lock, name: 'Row-Level Security (RLS)', desc: 'Per-row access policies on all tables' },
    ],
  },
  {
    label: 'Connected Applications',
    color: 'border-purple-500/50 bg-purple-500/5',
    badgeClass: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    items: [
      { icon: Users, name: 'Secure CRM', desc: 'Customer management via SSO' },
      { icon: Globe, name: 'Analytics Hub', desc: 'Business intelligence via SSO' },
      { icon: Monitor, name: 'Employee Portal', desc: 'Internal services via SSO' },
    ],
  },
];

export default function NetworkTopology() {
  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground font-mono">Network Topology</h1>
        <p className="text-sm text-muted-foreground mt-1">
          SecureAuth architecture — Zero-Trust identity perimeter protecting all connected applications
        </p>
      </div>

      {/* Flow Diagram */}
      <div className="space-y-2">
        {layers.map((layer, idx) => (
          <div key={layer.label}>
            <Card className={`border ${layer.color}`}>
              <CardHeader className="pb-3 pt-4 px-5">
                <div className="flex items-center gap-2">
                  <Badge className={layer.badgeClass}>{`Layer ${idx + 1}`}</Badge>
                  <CardTitle className="text-sm font-semibold">{layer.label}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="px-5 pb-4">
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {layer.items.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-start gap-3 p-3 rounded-md bg-secondary/30 border border-border/50"
                    >
                      <item.icon className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            {idx < layers.length - 1 && (
              <div className="flex justify-center py-1">
                <ArrowRight className="h-5 w-5 text-muted-foreground rotate-90" />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Data Flow Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Data Flow Summary</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p><span className="text-foreground font-medium">1. Authentication:</span> User → Browser → SecureAuth (credentials + device fingerprint) → Edge Function (check-login) → DB (login_logs, profiles) → OTP challenge if risk detected</p>
          <p><span className="text-foreground font-medium">2. Authorization:</span> Authenticated user → RBAC check via has_role() → Route access granted/denied → RLS enforces DB-level permissions</p>
          <p><span className="text-foreground font-medium">3. SSO Flow:</span> Third-party app → /sso/authorize → User consent → Authorization code issued → App exchanges code for token → Token validated on each request</p>
          <p><span className="text-foreground font-medium">4. Threat Detection:</span> Every login → risk_score calculated (geo, device, time) → Suspicious logins flagged → IP blocked if threshold exceeded → Security alerts generated</p>
        </CardContent>
      </Card>
    </div>
  );
}
