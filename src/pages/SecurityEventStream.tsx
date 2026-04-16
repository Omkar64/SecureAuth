import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Radio, Shield, AlertTriangle, CheckCircle2, XCircle, Lock, Fingerprint, Globe, Zap } from 'lucide-react';

interface SecurityEvent {
  id: string;
  action: string;
  ip_address: string | null;
  device: string | null;
  metadata: any;
  created_at: string;
  user_id: string | null;
}

const ACTION_CONFIG: Record<string, { icon: any; color: string; label: string }> = {
  login_success: { icon: CheckCircle2, color: 'text-success', label: 'LOGIN SUCCESS' },
  login_failure: { icon: XCircle, color: 'text-destructive', label: 'LOGIN FAILURE' },
  account_locked: { icon: Lock, color: 'text-destructive', label: 'ACCOUNT LOCKED' },
  account_unlocked: { icon: Lock, color: 'text-success', label: 'ACCOUNT UNLOCKED' },
  suspicious_login_detected: { icon: AlertTriangle, color: 'text-warning', label: 'SUSPICIOUS LOGIN' },
  login_blocked_ip: { icon: Globe, color: 'text-destructive', label: 'BLOCKED IP ATTEMPT' },
  login_anomaly_detected: { icon: Zap, color: 'text-warning', label: 'ANOMALY DETECTED' },
  rate_limit_exceeded: { icon: Shield, color: 'text-warning', label: 'RATE LIMITED' },
  otp_verified: { icon: Fingerprint, color: 'text-primary', label: 'OTP VERIFIED' },
  security_test: { icon: Shield, color: 'text-accent', label: 'SECURITY TEST' },
};

function getConfig(action: string) {
  return ACTION_CONFIG[action] || { icon: Shield, color: 'text-muted-foreground', label: action.toUpperCase().replace(/_/g, ' ') };
}

export default function SecurityEventStream() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Load initial events
    supabase.from('security_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (data) setEvents(data as any);
      });

    // Subscribe to realtime
    const channel = supabase
      .channel('security-events')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'security_audit_logs',
      }, (payload) => {
        setEvents(prev => [payload.new as SecurityEvent, ...prev].slice(0, 200));
      })
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
      });

    return () => { supabase.removeChannel(channel); };
  }, []);

  const timeSince = (dateStr: string) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">
            <span className="cyber-gradient-text">Event Stream</span>
          </h1>
          <p className="text-muted-foreground font-mono text-sm">SECURITY OPERATIONS CENTER // LIVE FEED</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${connected ? 'bg-success pulse-glow' : 'bg-destructive'}`} />
          <span className="text-xs font-mono text-muted-foreground">
            {connected ? 'CONNECTED' : 'DISCONNECTED'}
          </span>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Events', value: events.length, color: 'text-accent' },
          { label: 'Successes', value: events.filter(e => e.action === 'login_success').length, color: 'text-success' },
          { label: 'Failures', value: events.filter(e => e.action.includes('fail') || e.action.includes('locked')).length, color: 'text-destructive' },
          { label: 'Anomalies', value: events.filter(e => e.action.includes('suspicious') || e.action.includes('anomaly')).length, color: 'text-warning' },
        ].map(stat => (
          <div key={stat.label} className="cyber-card p-3 text-center">
            <p className="text-xs font-mono text-muted-foreground">{stat.label}</p>
            <p className={`text-2xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Event Feed */}
      <div className="cyber-card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold font-mono">LIVE SECURITY EVENTS</span>
          <span className="text-xs text-muted-foreground ml-auto font-mono">{events.length} events</span>
        </div>
        <div ref={scrollRef} className="max-h-[600px] overflow-y-auto divide-y divide-border/30">
          {events.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Radio className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Waiting for security events...</p>
            </div>
          ) : (
            events.map((event, i) => {
              const config = getConfig(event.action);
              const Icon = config.icon;
              return (
                <div key={event.id} className={`flex items-start gap-3 p-3 hover:bg-secondary/30 transition-colors ${i === 0 ? 'animate-fade-in-up' : ''}`}>
                  <div className={`mt-0.5 ${config.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-mono font-bold ${config.color}`}>{config.label}</span>
                      {event.ip_address && (
                        <span className="text-xs font-mono text-muted-foreground">IP: {event.ip_address}</span>
                      )}
                    </div>
                    {event.metadata && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {event.metadata.email && `User: ${event.metadata.email}`}
                        {event.metadata.attempts && ` · Attempts: ${event.metadata.attempts}`}
                        {event.metadata.reason && ` · ${event.metadata.reason}`}
                        {event.metadata.geo?.country && ` · ${event.metadata.geo.city || ''}, ${event.metadata.geo.country}`}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                    {timeSince(event.created_at)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
