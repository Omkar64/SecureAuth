import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Shield, Clock, RefreshCw, CheckCircle2, Fingerprint, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export default function VerifyOtp() {
  const { user, verifyOtp, signOut, trustCurrentDevice } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectUrl = searchParams.get('redirect');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [timeLeft, setTimeLeft] = useState(300); // 5 min for Supabase email OTP
  const [canResend, setCanResend] = useState(false);
  const [trustDevice, setTrustDevice] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const sentRef = useRef(false);

  useEffect(() => {
    if (timeLeft <= 0) {
      setCanResend(true);
      return;
    }
    const timer = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  useEffect(() => {
    if (user && !sentRef.current) {
      sentRef.current = true;
      sendOtp();
    }
  }, [user]);

  const sendOtp = async () => {
    setSending(true);
    setCanResend(false);
    setTimeLeft(300);
    setCode(['', '', '', '', '', '']);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Session expired. Please log in again.');
        navigate('/login');
        return;
      }

      const { data, error } = await supabase.functions.invoke('send-otp', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (error || data?.error) {
        toast.error(data?.error || 'Failed to send verification code');
      } else {
        setOtpSent(true);
        if (data?.debug_code) setDebugCode(data.debug_code);
        toast.success(`Verification code sent to ${user?.email}`);
      }
    } catch (e) {
      toast.error('Failed to send verification code');
    }
    setSending(false);
  };

  const handleInput = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newCode.every((d) => d !== '') && newCode.join('').length === 6) {
      handleVerify(newCode.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newCode = [...code];
    for (let i = 0; i < pasted.length; i++) newCode[i] = pasted[i];
    setCode(newCode);
    if (pasted.length === 6) handleVerify(pasted);
    else inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleVerify = async (otpCode: string) => {
    setLoading(true);
    const { error } = await verifyOtp(otpCode);
    setLoading(false);

    if (error) {
      toast.error(error.message);
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } else {
      if (trustDevice) {
        await trustCurrentDevice();
        toast.success('Device trusted. Identity verified.');
      } else {
        toast.success('Identity verified successfully');
      }
      navigate(redirectUrl || '/dashboard');
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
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
            <h1 className="text-2xl font-bold cyber-gradient-text">OTP Verification</h1>
            <p className="text-sm text-muted-foreground font-mono">
              TWO-FACTOR AUTHENTICATION REQUIRED
            </p>
            <p className="text-xs text-muted-foreground">
              Enter the 6-digit code sent to <span className="text-primary font-mono">{user?.email}</span>
            </p>
          </div>

          {otpSent && (
            <div className="bg-success/5 border border-success/20 rounded-md p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-success flex-shrink-0" />
                <p className="text-xs text-success font-mono">
                  Email sent — check your inbox (and spam folder)
                </p>
              </div>
              {debugCode && (
                <div className="text-xs font-mono text-warning border-t border-success/20 pt-2">
                  <span className="text-muted-foreground">Dev fallback (email template missing <code>{'{{ .Token }}'}</code>):</span>{' '}
                  <span className="text-foreground font-bold tracking-widest">{debugCode}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-center gap-3" onPaste={handlePaste}>
            {code.map((digit, index) => (
              <input
                key={index}
                ref={(el) => { inputRefs.current[index] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleInput(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="w-12 h-14 text-center text-xl font-mono font-bold bg-secondary border border-border rounded-md
                  focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary
                  text-foreground transition-colors"
              />
            ))}
          </div>

          <div className="flex items-center justify-center gap-2">
            <Clock className={`h-4 w-4 ${timeLeft <= 30 ? 'text-destructive' : 'text-muted-foreground'}`} />
            <span className={`font-mono text-sm ${timeLeft <= 30 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {timeLeft > 0 ? (
                <>Code expires in <span className="font-bold">{formatTime(timeLeft)}</span></>
              ) : (
                <span className="text-destructive">Code expired</span>
              )}
            </span>
          </div>

          <div className="h-1 bg-secondary rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ease-linear rounded-full ${
                timeLeft <= 30 ? 'bg-destructive' : timeLeft <= 60 ? 'bg-warning' : 'bg-primary'
              }`}
              style={{ width: `${(timeLeft / 300) * 100}%` }}
            />
          </div>

          <label className="flex items-center gap-3 cursor-pointer group p-3 rounded-md bg-secondary/50 border border-border/50 hover:border-primary/30 transition-colors">
            <div className="relative">
              <input
                type="checkbox"
                checked={trustDevice}
                onChange={(e) => setTrustDevice(e.target.checked)}
                className="sr-only"
              />
              <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                trustDevice ? 'bg-primary border-primary' : 'border-muted-foreground'
              }`}>
                {trustDevice && <CheckCircle2 className="h-3 w-3 text-primary-foreground" />}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-primary" />
              <div>
                <p className="text-sm font-medium text-foreground">Trust this device</p>
                <p className="text-xs text-muted-foreground">Skip OTP on future logins (non-admin only)</p>
              </div>
            </div>
          </label>

          <div className="space-y-3">
            <Button
              variant="cyber"
              className="w-full"
              disabled={loading || code.some((d) => d === '')}
              onClick={() => handleVerify(code.join(''))}
            >
              {loading ? (
                <><RefreshCw className="h-4 w-4 animate-spin mr-2" />Verifying...</>
              ) : (
                <><CheckCircle2 className="h-4 w-4 mr-2" />Verify Code</>
              )}
            </Button>

            <Button
              variant="cyber-outline"
              className="w-full"
              disabled={!canResend || sending}
              onClick={sendOtp}
            >
              {sending ? (
                <><RefreshCw className="h-4 w-4 animate-spin mr-2" />Sending...</>
              ) : (
                <><RefreshCw className="h-4 w-4 mr-2" />Resend Code</>
              )}
            </Button>
          </div>

          <button
            onClick={async () => { await signOut(); navigate('/login'); }}
            className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel and return to login
          </button>
        </div>
      </div>
    </div>
  );
}
