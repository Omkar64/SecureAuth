import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, RotateCcw } from 'lucide-react';

interface CaptchaChallengeProps {
  onVerified: () => void;
}

function generateChallenge() {
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a: number, b: number, answer: number;
  
  switch (op) {
    case '+':
      a = Math.floor(Math.random() * 50) + 1;
      b = Math.floor(Math.random() * 50) + 1;
      answer = a + b;
      break;
    case '-':
      a = Math.floor(Math.random() * 50) + 10;
      b = Math.floor(Math.random() * a);
      answer = a - b;
      break;
    case '×':
      a = Math.floor(Math.random() * 12) + 1;
      b = Math.floor(Math.random() * 12) + 1;
      answer = a * b;
      break;
    default:
      a = 1; b = 1; answer = 2;
  }

  return { question: `${a} ${op} ${b}`, answer };
}

export default function CaptchaChallenge({ onVerified }: CaptchaChallengeProps) {
  const [challenge, setChallenge] = useState(generateChallenge());
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);

  const refresh = () => {
    setChallenge(generateChallenge());
    setInput('');
    setError(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parseInt(input) === challenge.answer) {
      onVerified();
    } else {
      setError(true);
      refresh();
    }
  };

  return (
    <div className="bg-secondary/50 border border-border rounded-md p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Shield className="h-4 w-4 text-warning" />
        <span className="text-xs font-mono text-warning uppercase">Security Verification Required</span>
      </div>
      <p className="text-sm text-muted-foreground">Solve the challenge to continue:</p>
      <form onSubmit={handleSubmit} className="flex items-center gap-3">
        <div className="bg-background border border-primary/30 rounded px-4 py-2 font-mono text-lg text-primary cyber-glow">
          {challenge.question} = ?
        </div>
        <Input
          type="number"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="w-24 bg-secondary"
          placeholder="?"
          autoFocus
        />
        <Button type="submit" size="sm">Verify</Button>
        <Button type="button" variant="ghost" size="icon" onClick={refresh}>
          <RotateCcw className="h-4 w-4" />
        </Button>
      </form>
      {error && <p className="text-xs text-destructive">Incorrect answer. Try again.</p>}
    </div>
  );
}
