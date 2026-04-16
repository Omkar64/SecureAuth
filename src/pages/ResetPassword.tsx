import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Shield, Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react';
import { checkPasswordStrength } from '@/lib/passwordStrength';
import { usePasswordPolicies, validatePasswordAgainstPolicies } from '@/hooks/usePasswordPolicies';
import { toast } from 'sonner';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);

  const { policies } = usePasswordPolicies();
  const strength = checkPasswordStrength(password);
  const policyValidation = validatePasswordAgainstPolicies(password, policies);

  useEffect(() => {
    // Check for recovery token in URL hash
    const hash = window.location.hash;
    if (hash.includes('type=recovery')) {
      setIsRecovery(true);
    }

    // Listen for PASSWORD_RECOVERY event
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovery(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (strength.score < policies.min_password_score) {
      toast.error('Password is too weak');
      return;
    }
    if (!policyValidation.valid) {
      toast.error(policyValidation.errors[0]);
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success('Password updated successfully');
      navigate('/login');
    }
  };

  const strengthBarWidth = `${(strength.score / 4) * 100}%`;
  const strengthColors: Record<string, string> = {
    destructive: 'bg-destructive',
    warning: 'bg-warning',
    success: 'bg-success',
  };

  if (!isRecovery) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg p-4">
        <div className="w-full max-w-md animate-fade-in-up">
          <div className="cyber-card p-8 text-center space-y-4">
            <Shield className="h-12 w-12 text-muted-foreground mx-auto" />
            <h1 className="text-xl font-bold text-foreground">Invalid Reset Link</h1>
            <p className="text-sm text-muted-foreground">
              This link is invalid or has expired. Please request a new password reset.
            </p>
            <Button variant="cyber" onClick={() => navigate('/forgot-password')}>
              Request New Link
            </Button>
          </div>
        </div>
      </div>
    );
  }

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
            <h1 className="text-2xl font-bold cyber-gradient-text">Set New Password</h1>
            <p className="text-sm text-muted-foreground font-mono">CREDENTIAL RESET PROTOCOL</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-mono text-muted-foreground uppercase tracking-wider">
                New Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="bg-secondary border-border focus:border-primary pr-10"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {password && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${strengthColors[strength.color]}`}
                      style={{ width: strengthBarWidth }}
                    />
                  </div>
                  <span className={`text-xs font-mono ${
                    strength.color === 'success' ? 'text-success' :
                    strength.color === 'warning' ? 'text-warning' : 'text-destructive'
                  }`}>
                    {strength.label}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm" className="text-sm font-mono text-muted-foreground uppercase tracking-wider">
                Confirm Password
              </Label>
              <Input
                id="confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="bg-secondary border-border focus:border-primary"
                placeholder="••••••••••••"
              />
              {confirmPassword && password !== confirmPassword && (
                <p className="text-xs text-destructive">Passwords do not match</p>
              )}
            </div>

            <Button type="submit" variant="cyber" className="w-full" disabled={loading || password !== confirmPassword}>
              <CheckCircle2 className="h-4 w-4 mr-2" />
              {loading ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
