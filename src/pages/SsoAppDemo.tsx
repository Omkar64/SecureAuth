import { useSearchParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Shield, User, BarChart3, Users, Settings, Bell, Search,
  LogOut, Home, FileText, Mail, Calendar, Globe, CheckCircle,
  TrendingUp, Activity, Clock
} from 'lucide-react';
import { formatToIST } from '@/lib/dateUtils';

interface TokenInfo {
  user_id: string;
  email: string;
  full_name: string;
  scopes: string[];
  application_name: string;
}

export default function SsoAppDemo() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const appType = searchParams.get('app') || 'crm';
  const [tokenInfo, setTokenInfo] = useState<TokenInfo | null>(null);
  const [loading, setLoading] = useState(false);

  // Simulated app data
  const apps: Record<string, {
    name: string;
    icon: React.ReactNode;
    color: string;
    description: string;
  }> = {
    crm: {
      name: 'Secure CRM',
      icon: <Users className="h-6 w-6" />,
      color: 'text-blue-400',
      description: 'Customer Relationship Management',
    },
    analytics: {
      name: 'Analytics Hub',
      icon: <BarChart3 className="h-6 w-6" />,
      color: 'text-emerald-400',
      description: 'Business Intelligence & Reporting',
    },
    portal: {
      name: 'Employee Portal',
      icon: <Globe className="h-6 w-6" />,
      color: 'text-purple-400',
      description: 'Internal Employee Services',
    },
  };

  const currentApp = apps[appType] || apps.crm;

  useEffect(() => {
    if (user) {
      setTokenInfo({
        user_id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || 'User',
        scopes: ['openid', 'profile', 'email'],
        application_name: currentApp.name,
      });
    }
  }, [user, appType]);

  const handleLogout = () => {
    navigate('/sso/applications');
  };

  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="min-h-screen bg-background">
      {/* Top navbar */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`${currentApp.color}`}>{currentApp.icon}</div>
            <span className="font-bold text-foreground text-lg">{currentApp.name}</span>
            <Badge variant="outline" className="text-xs ml-2">SSO Connected</Badge>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-1 bg-secondary/50 rounded-md px-3 py-1.5">
              <Search className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Search...</span>
            </div>
            <button className="relative">
              <Bell className="h-5 w-5 text-muted-foreground hover:text-foreground transition-colors" />
              <span className="absolute -top-1 -right-1 h-3 w-3 bg-destructive rounded-full text-[8px] text-white flex items-center justify-center">3</span>
            </button>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center">
                <User className="h-4 w-4 text-primary" />
              </div>
              <span className="text-sm font-medium text-foreground hidden md:inline">
                {tokenInfo?.full_name || 'User'}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* SSO Authentication Banner */}
        <div className="mb-6 bg-primary/5 border border-primary/20 rounded-lg p-4 flex items-center gap-3">
          <Shield className="h-5 w-5 text-primary flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm text-foreground font-medium">
              Authenticated via SecureAuth SSO
            </p>
            <p className="text-xs text-muted-foreground">
              Signed in as <span className="text-primary font-mono">{tokenInfo?.email}</span> • Session active since {formatToIST(now.toISOString())}
            </p>
          </div>
          <Badge className="bg-success/20 text-success border-success/30">
            <CheckCircle className="h-3 w-3 mr-1" /> Verified
          </Badge>
        </div>

        {/* Welcome */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-foreground">
            {greeting}, {tokenInfo?.full_name || 'User'}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Welcome to {currentApp.name} — {currentApp.description}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Active Users', value: '2,847', icon: <Users className="h-4 w-4" />, change: '+12%' },
            { label: 'Revenue', value: '$48.2K', icon: <TrendingUp className="h-4 w-4" />, change: '+8.4%' },
            { label: 'Tasks Completed', value: '1,234', icon: <CheckCircle className="h-4 w-4" />, change: '+23%' },
            { label: 'Uptime', value: '99.97%', icon: <Activity className="h-4 w-4" />, change: '' },
          ].map((stat, i) => (
            <div key={i} className="cyber-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-muted-foreground">{stat.icon}</span>
                {stat.change && (
                  <span className="text-xs text-success font-mono">{stat.change}</span>
                )}
              </div>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Main Content */}
        <div className="grid md:grid-cols-3 gap-6">
          {/* Quick Actions */}
          <div className="cyber-card p-5 space-y-4">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <Settings className="h-4 w-4 text-primary" /> Quick Actions
            </h2>
            <div className="space-y-2">
              {[
                { icon: <FileText className="h-4 w-4" />, label: 'View Reports', desc: 'Q1 2026 Summary' },
                { icon: <Mail className="h-4 w-4" />, label: 'Messages', desc: '5 unread' },
                { icon: <Calendar className="h-4 w-4" />, label: 'Schedule', desc: '3 meetings today' },
                { icon: <Users className="h-4 w-4" />, label: 'Team', desc: '12 members online' },
              ].map((action, i) => (
                <button
                  key={i}
                  className="w-full flex items-center gap-3 p-3 rounded-md hover:bg-secondary/50 transition-colors text-left"
                >
                  <div className="text-primary">{action.icon}</div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">{action.label}</p>
                    <p className="text-xs text-muted-foreground">{action.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="cyber-card p-5 space-y-4 md:col-span-2">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Recent Activity
            </h2>
            <div className="space-y-3">
              {[
                { time: '2 min ago', event: 'SSO login from SecureAuth', type: 'auth', user: tokenInfo?.email },
                { time: '15 min ago', event: 'Report "Q1 Revenue Analysis" generated', type: 'report', user: 'System' },
                { time: '1 hour ago', event: 'New team member "Alex Johnson" added', type: 'team', user: 'admin@company.com' },
                { time: '2 hours ago', event: 'Dashboard widget "Sales Pipeline" updated', type: 'update', user: tokenInfo?.email },
                { time: '3 hours ago', event: 'Data export completed (2,847 records)', type: 'export', user: 'System' },
                { time: '5 hours ago', event: 'Security scan completed — no issues found', type: 'security', user: 'SecureAuth' },
              ].map((activity, i) => (
                <div key={i} className="flex items-start gap-3 p-2 rounded-md hover:bg-secondary/30 transition-colors">
                  <div className="mt-0.5">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground">{activity.event}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground">{activity.time}</span>
                      <span className="text-xs text-muted-foreground">•</span>
                      <span className="text-xs text-primary font-mono truncate">{activity.user}</span>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] flex-shrink-0">{activity.type}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 pt-4 border-t border-border text-center">
          <p className="text-xs text-muted-foreground">
            {currentApp.name} • Powered by <span className="text-primary font-medium">SecureAuth SSO</span> • 
            Session managed by Identity Provider
          </p>
        </div>
      </div>
    </div>
  );
}
