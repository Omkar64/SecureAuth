import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Shield, Eye, EyeOff, Lock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import CaptchaChallenge from '@/components/CaptchaChallenge';
import { supabase } from '@/integrations/supabase/client';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectUrl = searchParams.get('redirect');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [requireCaptcha, setRequireCaptcha] = useState(false);
  const [captchaPassed, setCaptchaPassed] = useState(false);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requireCaptcha && !captchaPassed) {
      toast.error('Please complete the security verification first.');
      return;
    }
    setLockMessage(null);
    setLoading(true);
    const { error, needsOtp, blocked } = await signIn(email, password);
    setLoading(false);
    if (error) {
      const msg = error.message;
      if (blocked) {
        toast.error('Access denied. Your IP has been blocked.');
        return;
      }
      if (msg.includes('locked') || msg.includes('Locked')) {
        setLockMessage(msg);
      }
      if (msg.includes('attempt') || msg.includes('remaining')) {
        setRequireCaptcha(true);
        setCaptchaPassed(false);
      }
      toast.error(msg);
    } else if (needsOtp) {
      toast.success('Password verified. OTP required.');
      navigate(redirectUrl ? `/verify-otp?redirect=${encodeURIComponent(redirectUrl)}` : '/verify-otp');
    } else {
      toast.success('Trusted device recognized. Access granted.', { icon: '🔓' });
      navigate(redirectUrl || '/dashboard');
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
            <h1 className="text-2xl font-bold cyber-gradient-text">SecureAuth</h1>
            <p className="text-sm text-muted-foreground font-mono">IDENTITY VERIFICATION REQUIRED</p>
          </div>

          {lockMessage && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-md p-3 flex items-center gap-3">
              <Lock className="h-5 w-5 text-destructive flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-destructive">Account Locked</p>
                <p className="text-xs text-destructive/80">{lockMessage}</p>
              </div>
            </div>
          )}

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
            </div>

            {requireCaptcha && !captchaPassed && (
              <CaptchaChallenge onVerified={() => setCaptchaPassed(true)} />
            )}
            {captchaPassed && (
              <div className="text-xs text-success font-mono flex items-center gap-1">✓ CAPTCHA verified</div>
            )}

            <div className="flex items-center justify-between">
              <Link to="/forgot-password" className="text-xs text-primary hover:underline font-mono">Forgot password?</Link>
            </div>

            <Button type="submit" variant="cyber" className="w-full" disabled={loading || (requireCaptcha && !captchaPassed)}>
              {loading ? 'Verifying...' : 'Authenticate'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            No account?{' '}
            <Link to="/signup" className="text-primary hover:underline font-medium">Create identity</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
