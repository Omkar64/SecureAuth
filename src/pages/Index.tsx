import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Shield, Lock, Fingerprint, Activity, ChevronRight, Zap, Eye } from 'lucide-react';

export default function Index() {
  const features = [
    { icon: Lock, title: 'Multi-Factor Auth', desc: 'Email-based OTP verification with 60-second expiry' },
    { icon: Fingerprint, title: 'Device Recognition', desc: 'Browser fingerprinting and trusted device management' },
    { icon: Activity, title: 'Risk Analysis', desc: 'Adaptive authentication based on login behavior patterns' },
    { icon: Eye, title: 'Security Monitoring', desc: 'Real-time dashboards with threat intelligence and charts' },
    { icon: Zap, title: 'Brute Force Protection', desc: 'Auto-lockout after failed attempts with audit logging' },
    { icon: Shield, title: 'Role-Based Access', desc: 'User, Admin, and Security Analyst permission tiers' },
  ];

  return (
    <div className="min-h-screen bg-background grid-bg">
      {/* Hero */}
      <div className="relative scanline">
        <div className="container mx-auto px-4 py-24 lg:py-36">
          <div className="max-w-3xl mx-auto text-center space-y-8 animate-fade-in-up">
            <div className="flex justify-center">
              <div className="rounded-full bg-primary/10 p-5 cyber-glow">
                <Shield className="h-14 w-14 text-primary" />
              </div>
            </div>
            <h1 className="text-5xl lg:text-7xl font-bold tracking-tight">
              <span className="cyber-gradient-text">SecureAuth</span>
            </h1>
            <p className="text-xl text-muted-foreground font-mono max-w-xl mx-auto">
              INTELLIGENT MULTI-FACTOR AUTHENTICATION & ACCESS CONTROL SYSTEM
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/signup">
                <Button variant="cyber" size="lg" className="text-base px-8">
                  Get Started <ChevronRight className="h-5 w-5 ml-1" />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="cyber-outline" size="lg" className="text-base px-8">
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="container mx-auto px-4 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold mb-2">Security Features</h2>
          <p className="text-muted-foreground font-mono text-sm">ENTERPRISE-GRADE PROTECTION MODULES</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {features.map((feature) => (
            <div key={feature.title} className="cyber-card p-6 space-y-3 hover:cyber-glow transition-shadow duration-300">
              <feature.icon className="h-8 w-8 text-primary" />
              <h3 className="text-lg font-bold">{feature.title}</h3>
              <p className="text-sm text-muted-foreground">{feature.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center">
          <p className="text-sm text-muted-foreground font-mono">
            SECUREAUTH © {new Date().getFullYear()} // BUILT WITH ENTERPRISE SECURITY STANDARDS
          </p>
        </div>
      </footer>
    </div>
  );
}
