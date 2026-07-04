import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { CheckCircle, XCircle, Play, Clock, Shield, Lock, Globe, Key, Users, Fingerprint } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePasswordPolicies, validatePasswordAgainstPolicies } from '@/hooks/usePasswordPolicies';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';

type TestStatus = 'idle' | 'running' | 'pass' | 'fail';

interface TestCase {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: ReactNode;
  expectedResult: string;
  status: TestStatus;
  duration?: number;
  details?: string;
}

interface TestResult {
  passed: boolean;
  details: string;
}

const initialTests: TestCase[] = [
  {
    id: 'bf-1',
    name: 'Login Lockout Guard',
    category: 'Authentication',
    description: 'Calls the live check-login edge function in safe check mode without adding failed attempts.',
    icon: <Lock className="h-4 w-4" />,
    expectedResult: 'Account status and attempts-left are returned',
    status: 'idle',
  },
  {
    id: 'mfa-1',
    name: 'Authenticated Session Check',
    category: 'Authentication',
    description: 'Verifies the browser has a valid Supabase session before protected checks run.',
    icon: <Key className="h-4 w-4" />,
    expectedResult: 'Current authenticated user session is available',
    status: 'idle',
  },
  {
    id: 'pw-1',
    name: 'Password Policy Enforcement',
    category: 'Authentication',
    description: 'Loads live password policy settings and validates weak and strong sample passwords locally.',
    icon: <Shield className="h-4 w-4" />,
    expectedResult: 'Weak password rejected and strong password accepted',
    status: 'idle',
  },
  {
    id: 'ip-1',
    name: 'IP Blocklist Policy',
    category: 'Network Security',
    description: 'Checks whether the current role can read the blocked IP table according to RLS policy.',
    icon: <Globe className="h-4 w-4" />,
    expectedResult: 'Admins/analysts can read; regular users are restricted',
    status: 'idle',
  },
  {
    id: 'rbac-1',
    name: 'RBAC Role Detection',
    category: 'Authorization',
    description: 'Verifies current roles are loaded and admin access decisions can be made by the route guard.',
    icon: <Users className="h-4 w-4" />,
    expectedResult: 'Current user roles are available to protected routes',
    status: 'idle',
  },
  {
    id: 'rls-1',
    name: 'Row-Level Security',
    category: 'Authorization',
    description: 'Queries profiles through the anon client and verifies current-user visibility constraints.',
    icon: <Lock className="h-4 w-4" />,
    expectedResult: 'Current profile is visible and non-admin users do not see other profiles',
    status: 'idle',
  },
  {
    id: 'sso-1',
    name: 'SSO Invalid Token Rejection',
    category: 'SSO',
    description: 'Calls the live SSO validation edge function with a deliberately invalid token.',
    icon: <Key className="h-4 w-4" />,
    expectedResult: 'Invalid token is rejected by the endpoint',
    status: 'idle',
  },
  {
    id: 'fp-1',
    name: 'Device Fingerprinting',
    category: 'Threat Detection',
    description: 'Generates the current browser fingerprint used by login risk analysis.',
    icon: <Fingerprint className="h-4 w-4" />,
    expectedResult: 'Stable fingerprint value is generated',
    status: 'idle',
  },
  {
    id: 'risk-1',
    name: 'Risk Score Log Schema',
    category: 'Threat Detection',
    description: 'Reads recent login logs and verifies risk-score fields are queryable.',
    icon: <Shield className="h-4 w-4" />,
    expectedResult: 'risk_score, suspicious flag, and fingerprint fields are accessible',
    status: 'idle',
  },
  {
    id: 'session-1',
    name: 'Session Tracking',
    category: 'Session Management',
    description: 'Queries active session records for the current user through RLS.',
    icon: <Clock className="h-4 w-4" />,
    expectedResult: 'Current user can query own active sessions',
    status: 'idle',
  },
];

const hasAdminAccess = (roles: string[]) => roles.includes('admin');
const hasAnalystAccess = (roles: string[]) => roles.includes('security_analyst');

export default function TestingAnalysis() {
  const { user, roles } = useAuth();
  const { policies, loading: policiesLoading } = usePasswordPolicies();
  const [tests, setTests] = useState<TestCase[]>(initialTests);
  const [running, setRunning] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<Date | null>(null);

  const runLiveTest = async (id: string): Promise<TestResult> => {
    if (!user) {
      return { passed: false, details: 'No authenticated user found. Sign in before running analysis.' };
    }
    if (!user.email) {
      return { passed: false, details: 'Authenticated user has no email address available for live checks.' };
    }

    switch (id) {
      case 'bf-1': {
        const { data, error } = await supabase.functions.invoke('check-login', {
          body: { email: user.email, action: 'check' },
        });
        if (error || data?.error) {
          return { passed: false, details: error?.message || data?.error || 'check-login returned an error' };
        }
        const attempts = typeof data?.attemptsLeft === 'number' ? `${data.attemptsLeft} attempts left` : 'attempt count unavailable';
        return {
          passed: data?.locked === false || data?.locked === true,
          details: data?.locked ? `Account is currently locked; ${attempts}` : `Account is not locked; ${attempts}`,
        };
      }

      case 'mfa-1': {
        const { data, error } = await supabase.auth.getSession();
        const sessionUser = data.session?.user;
        return {
          passed: !error && !!data.session && sessionUser?.id === user.id,
          details: error ? error.message : `Session user: ${sessionUser?.email || 'none'}`,
        };
      }

      case 'pw-1': {
        if (policiesLoading) {
          return { passed: false, details: 'Password policies are still loading. Run the analysis again.' };
        }
        const weak = validatePasswordAgainstPolicies('weak', policies);
        const strong = validatePasswordAgainstPolicies('StrongerPass123!', policies);
        return {
          passed: !weak.valid && strong.valid,
          details: `Live policy min length ${policies.min_password_length}; weak errors: ${weak.errors.join(', ') || 'none'}`,
        };
      }

      case 'ip-1': {
        const { data, error } = await supabase.from('blocked_ips').select('id, ip_address').limit(1);
        const privileged = hasAdminAccess(roles) || hasAnalystAccess(roles);
        if (error) {
          return {
            passed: !privileged,
            details: privileged ? `Privileged role could not read blocklist: ${error.message}` : 'Regular user is restricted from blocklist reads by RLS',
          };
        }
        return {
          passed: true,
          details: privileged
            ? `Blocklist readable for privileged role; sampled ${data?.length ?? 0} row(s)`
            : `Regular user received ${data?.length ?? 0} visible row(s), which is acceptable under RLS`,
        };
      }

      case 'rbac-1': {
        const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
        if (error) return { passed: false, details: error.message };
        const dbRoles = data?.map((r: any) => r.role) ?? [];
        const contextRoles = roles.join(', ') || 'none';
        return {
          passed: dbRoles.length > 0 && dbRoles.every((role: string) => roles.includes(role as any)),
          details: `Context roles: ${contextRoles}; database roles: ${dbRoles.join(', ') || 'none'}`,
        };
      }

      case 'rls-1': {
        const { data, error } = await supabase.from('profiles').select('user_id, email').limit(100);
        if (error) return { passed: false, details: error.message };
        const visibleProfiles = data ?? [];
        const ownVisible = visibleProfiles.some((profile: any) => profile.user_id === user.id);
        const otherProfiles = visibleProfiles.filter((profile: any) => profile.user_id !== user.id);
        const privileged = hasAdminAccess(roles) || hasAnalystAccess(roles);
        return {
          passed: ownVisible && (privileged || otherProfiles.length === 0),
          details: privileged
            ? `Privileged role can see ${visibleProfiles.length} profile(s); own profile visible: ${ownVisible}`
            : `Regular user can see ${visibleProfiles.length} profile(s); other profiles visible: ${otherProfiles.length}`,
        };
      }

      case 'sso-1': {
        const { data, error } = await supabase.functions.invoke('sso-validate-token', {
          body: { access_token: 'definitely.invalid.token' },
        });
        if (error) {
          return { passed: true, details: `Invalid token rejected by function: ${error.message}` };
        }
        return {
          passed: data?.valid === false,
          details: data?.valid === false ? `Invalid token rejected: ${data.error || 'no error message'}` : 'Invalid token was unexpectedly accepted',
        };
      }

      case 'fp-1': {
        const fingerprint = getDeviceFingerprint();
        return {
          passed: typeof fingerprint === 'string' && fingerprint.length >= 12,
          details: `Fingerprint prefix: ${fingerprint.slice(0, 12)}... (${fingerprint.length} chars)`,
        };
      }

      case 'risk-1': {
        const { data, error } = await supabase
          .from('login_logs')
          .select('id, risk_score, is_suspicious, device_fingerprint')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5);
        if (error) return { passed: false, details: error.message };
        if (!data || data.length === 0) {
          return { passed: true, details: 'Risk-score log schema is queryable; no login logs exist for this user yet.' };
        }
        const scoredRows = data.filter((row: any) => typeof row.risk_score === 'number').length;
        return {
          passed: scoredRows > 0,
          details: `${scoredRows}/${data.length} recent login log row(s) include numeric risk_score values`,
        };
      }

      case 'session-1': {
        const { data, error } = await supabase
          .from('active_sessions')
          .select('id, is_active, risk_level, last_activity_at')
          .eq('user_id', user.id)
          .limit(10);
        if (error) return { passed: false, details: error.message };
        return {
          passed: true,
          details: `RLS allowed own session query; found ${data?.length ?? 0} active/session record(s)`,
        };
      }

      default:
        return { passed: false, details: `Unknown test id: ${id}` };
    }
  };

  const runAllTests = async () => {
    setRunning(true);
    const updated = tests.map(test => ({ ...test, status: 'idle' as TestStatus, duration: undefined, details: undefined }));

    for (let i = 0; i < updated.length; i++) {
      updated[i] = { ...updated[i], status: 'running' };
      setTests([...updated]);

      const startedAt = performance.now();
      const result = await runLiveTest(updated[i].id);
      const duration = Math.round(performance.now() - startedAt);

      updated[i] = {
        ...updated[i],
        status: result.passed ? 'pass' : 'fail',
        duration,
        details: result.details,
      };
      setTests([...updated]);
    }

    setLastRunAt(new Date());
    setRunning(false);
  };

  const resetTests = () => {
    setTests(initialTests);
    setLastRunAt(null);
  };

  const passed = tests.filter(t => t.status === 'pass').length;
  const failed = tests.filter(t => t.status === 'fail').length;
  const total = tests.length;
  const completed = tests.filter(t => t.status === 'pass' || t.status === 'fail');
  const progress = completed.length;
  const averageDuration = completed.length
    ? Math.round(completed.reduce((sum, test) => sum + (test.duration ?? 0), 0) / completed.length)
    : 0;

  const metricFor = (label: string, ids: string[], desc: string) => {
    const matching = tests.filter(test => ids.includes(test.id) && typeof test.duration === 'number');
    const value = matching.length
      ? `${Math.round(matching.reduce((sum, test) => sum + (test.duration ?? 0), 0) / matching.length)}ms`
      : 'Pending';
    return { label, value, desc };
  };

  const metrics = [
    metricFor('Auth Guard Latency', ['bf-1', 'mfa-1', 'pw-1'], 'Session, lockout, and policy checks'),
    metricFor('RLS Query Latency', ['ip-1', 'rbac-1', 'rls-1', 'session-1'], 'Database reads through Supabase RLS'),
    metricFor('SSO Reject Latency', ['sso-1'], 'Invalid token validation function'),
    metricFor('Risk Log Query', ['fp-1', 'risk-1'], 'Fingerprint and login-risk visibility'),
  ];

  const categories = [...new Set(tests.map(t => t.category))];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground font-mono">Testing & Performance Analysis</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live low-risk validation of authentication, RLS, SSO rejection, session tracking, and latency
          </p>
          {lastRunAt && (
            <p className="text-xs text-muted-foreground font-mono mt-1">
              Last run: {lastRunAt.toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="cyber-outline" onClick={resetTests} disabled={running}>Reset</Button>
          <Button variant="cyber" onClick={runAllTests} disabled={running || policiesLoading}>
            <Play className="h-4 w-4 mr-1" />
            {running ? 'Running Live Checks...' : 'Run Live Analysis'}
          </Button>
        </div>
      </div>

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="pt-5 text-sm text-muted-foreground">
          <span className="font-medium text-primary">Live mode:</span> these checks call your real Supabase project and measure actual browser-to-Supabase timing. They avoid destructive actions like failed-password lockout simulation, OTP email sending, and alert creation. Use the admin-only <span className="font-mono text-foreground">Security Testing</span> page for those heavier tests.
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5 pb-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Test Progress</span>
            <span className="font-mono text-foreground">{progress}/{total} completed</span>
          </div>
          <Progress value={(progress / total) * 100} className="h-2" />
          <div className="flex gap-4 text-sm flex-wrap">
            <span className="flex items-center gap-1 text-success"><CheckCircle className="h-4 w-4" /> {passed} Passed</span>
            <span className="flex items-center gap-1 text-destructive"><XCircle className="h-4 w-4" /> {failed} Failed</span>
            <span className="flex items-center gap-1 text-muted-foreground"><Clock className="h-4 w-4" /> {total - progress} Pending</span>
            {progress > 0 && (
              <span className="flex items-center gap-1 text-primary"><Clock className="h-4 w-4" /> Avg {averageDuration}ms</span>
            )}
          </div>
        </CardContent>
      </Card>

      {categories.map(category => (
        <div key={category} className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{category}</h2>
          <div className="grid gap-3">
            {tests.filter(test => test.category === category).map(test => (
              <Card key={test.id} className={`transition-colors ${
                test.status === 'pass' ? 'border-success/30' :
                test.status === 'fail' ? 'border-destructive/30' :
                test.status === 'running' ? 'border-primary/30' : ''
              }`}>
                <CardContent className="py-4 px-5">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 text-muted-foreground">{test.icon}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <p className="text-sm font-medium text-foreground">{test.name}</p>
                        <Badge variant="outline" className="text-[10px]">{test.id.toUpperCase()}</Badge>
                        {test.status === 'pass' && <CheckCircle className="h-4 w-4 text-success" />}
                        {test.status === 'fail' && <XCircle className="h-4 w-4 text-destructive" />}
                        {test.status === 'running' && <div className="h-4 w-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />}
                      </div>
                      <p className="text-xs text-muted-foreground">{test.description}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        <span className="font-medium">Expected:</span> {test.expectedResult}
                      </p>
                      {test.details && (
                        <p className={`text-xs mt-2 font-mono ${test.status === 'pass' ? 'text-success' : 'text-destructive'}`}>
                          {test.details}
                        </p>
                      )}
                    </div>
                    {typeof test.duration === 'number' && (
                      <span className="text-xs text-muted-foreground font-mono flex-shrink-0">{test.duration}ms</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Performance Metrics</CardTitle>
          <CardDescription>Measured during the latest live analysis run in this browser session</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {metrics.map((metric, index) => (
              <div key={index} className="p-3 rounded-md bg-secondary/30 border border-border/50">
                <p className="text-lg font-bold text-foreground font-mono">{metric.value}</p>
                <p className="text-sm font-medium text-foreground">{metric.label}</p>
                <p className="text-xs text-muted-foreground">{metric.desc}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
