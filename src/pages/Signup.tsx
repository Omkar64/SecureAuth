import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Shield, Eye, EyeOff, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { checkPasswordStrength } from '@/lib/passwordStrength';
import { usePasswordPolicies, validatePasswordAgainstPolicies } from '@/hooks/usePasswordPolicies';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export default function SignupPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const { policies, loading: policiesLoading } = usePasswordPolicies();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);

  const strength = checkPasswordStrength(password);
  const policyValidation = validatePasswordAgainstPolicies(password, policies);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (strength.score < policies.min_password_score) {
      toast.error('Password is too weak. Please use a stronger password.');
      return;
    }
    if (!policyValidation.valid) {
      toast.error(policyValidation.errors[0]);
      return;
    }
    setLoading(true);
    const { error } = await signUp(email, password, fullName);
    setLoading(false);
    if (error) {
      const msg = (error as any)?.message || '';
      const code = (error as any)?.code || '';
      if (code === 'over_email_send_rate_limit' || msg.toLowerCase().includes('rate limit')) {
        toast.error('Email rate limit reached. Please wait ~1 hour and try again, or sign in with an existing account.', { duration: 8000 });
      } else if (code === 'unexpected_failure' && msg.toLowerCase().includes('confirmation email')) {
        toast.error('Supabase could not send the confirmation email. Check your Auth SMTP/email provider settings, then try again.', { duration: 10000 });
      } else {
        toast.error(msg || 'Signup failed');
      }
    } else {
      toast.success('Account created! Check your email to verify.');
      navigate('/login');
    }
  };

  const handleSocialLogin = async (provider: 'google' | 'apple') => {
    setSocialLoading(provider);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      toast.error(error.message || `Failed to sign in with ${provider}`);
      setSocialLoading(null);
    }
  };

  const strengthBarWidth = `${(strength.score / 4) * 100}%`;
  const strengthColors: Record<string, string> = {
    destructive: 'bg-destructive',
    warning: 'bg-warning',
    success: 'bg-success',
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="cyber-card p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <div className="rounded-full bg-primary/10 p-3 cyber-glow">
                <Shield className="h-8 w-8 text-primary" />
              </div>
            </div>
            <h1 className="text-2xl font-bold cyber-gradient-text">Create Account</h1>
            <p className="text-sm text-muted-foreground font-mono">INITIALIZE SECURE IDENTITY</p>
          </div>

          {/* Social Login */}
          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              className="w-full gap-3 h-11"
              onClick={() => handleSocialLogin('google')}
              disabled={!!socialLoading}
            >
              {socialLoading === 'google' ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              )}
              Continue with Google
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full gap-3 h-11"
              onClick={() => handleSocialLogin('apple')}
              disabled={!!socialLoading}
            >
              {socialLoading === 'apple' ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                </svg>
              )}
              Continue with Apple
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground font-mono">or</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Full Name</Label>
              <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="bg-secondary border-border focus:border-primary focus:cyber-glow" placeholder="John Doe" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="bg-secondary border-border focus:border-primary" placeholder="agent@secureauth.io" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-mono text-muted-foreground uppercase tracking-wider">Password</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required className="bg-secondary border-border focus:border-primary pr-10" placeholder="••••••••••••" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {password && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div className={`h-full transition-all duration-300 rounded-full ${strengthColors[strength.color]}`} style={{ width: strengthBarWidth }} />
                    </div>
                    <span className={`text-xs font-mono ${strength.color === 'success' ? 'text-success' : strength.color === 'warning' ? 'text-warning' : 'text-destructive'}`}>
                      {strength.label}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {policyValidation.errors.map((s, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <XCircle className="h-3 w-3 text-destructive" /> {s}
                      </li>
                    ))}
                    {policyValidation.valid && (
                      <li className="flex items-center gap-1.5 text-xs text-success">
                        <CheckCircle2 className="h-3 w-3" /> Meets all policy requirements
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>

            <Button type="submit" variant="cyber" className="w-full" disabled={loading}>
              {loading ? 'Creating Identity...' : 'Register'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link to="/login" className="text-primary hover:underline font-medium">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
