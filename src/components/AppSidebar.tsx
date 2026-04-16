import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import {
  Shield, LayoutDashboard, Activity, Users, LogOut,
  ChevronLeft, ChevronRight, Lock, FileText, Globe, Bell, Monitor,
  BarChart3, FlaskConical, Radio, Settings, FileBarChart, AppWindow, Server, UserPlus,
  Network, TestTubes, Eye
} from 'lucide-react';
import { useState } from 'react';

export function AppSidebar() {
  const { user, hasRole, signOut } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/sso/applications', label: 'SSO Applications', icon: AppWindow, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/security', label: 'Security Monitor', icon: Activity, roles: ['admin', 'security_analyst'] as const },
    { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['admin', 'security_analyst'] as const },
    { to: '/event-stream', label: 'Event Stream', icon: Radio, roles: ['admin', 'security_analyst'] as const },
    { to: '/audit-logs', label: 'Audit Logs', icon: FileText, roles: ['admin', 'security_analyst'] as const },
    { to: '/ip-management', label: 'IP Management', icon: Globe, roles: ['admin'] as const },
    { to: '/alerts', label: 'Security Alerts', icon: Bell, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/sessions', label: 'Active Sessions', icon: Monitor, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/activity', label: 'My Activity (UBA)', icon: Eye, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/reports', label: 'Reports', icon: FileBarChart, roles: ['admin', 'security_analyst'] as const },
    { to: '/policies', label: 'Policies', icon: Settings, roles: ['admin'] as const },
    { to: '/testing', label: 'Security Testing', icon: FlaskConical, roles: ['admin'] as const },
    { to: '/sso/registry', label: 'App Registry', icon: Server, roles: ['admin'] as const },
    { to: '/network-topology', label: 'Network Topology', icon: Network, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/testing-analysis', label: 'Testing & Analysis', icon: TestTubes, roles: ['user', 'admin', 'security_analyst'] as const },
    { to: '/provisioning', label: 'User Provisioning', icon: UserPlus, roles: ['admin'] as const },
    { to: '/admin', label: 'Admin Panel', icon: Users, roles: ['admin'] as const },
  ];

  const visibleItems = navItems.filter(item =>
    item.roles.some(role => hasRole(role))
  );

  return (
    <div className={`flex flex-col h-screen bg-sidebar border-r border-sidebar-border transition-all duration-300 ${collapsed ? 'w-16' : 'w-64'}`}>
      <div className="flex items-center gap-3 p-4 border-b border-sidebar-border">
        <Shield className="h-8 w-8 text-primary flex-shrink-0" />
        {!collapsed && (
          <div className="min-w-0">
            <h1 className="font-mono text-sm font-bold text-primary truncate">SECUREAUTH</h1>
            <p className="text-xs text-muted-foreground truncate">IAM Security Platform</p>
          </div>
        )}
      </div>

      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {visibleItems.map(item => {
          const isActive = location.pathname === item.to;
          return (
            <Link key={item.to} to={item.to}>
              <div className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors ${
                isActive
                  ? 'bg-primary/10 text-primary cyber-border'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent'
              }`}>
                <item.icon className="h-5 w-5 flex-shrink-0" />
                {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
              </div>
            </Link>
          );
        })}
      </nav>

      <div className="p-2 border-t border-sidebar-border space-y-2">
        {!collapsed && user && (
          <div className="px-3 py-2">
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>
        )}
        <Button
          variant="ghost" size="sm" onClick={signOut}
          className="w-full justify-start gap-3 text-muted-foreground hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && 'Sign Out'}
        </Button>
        <Button
          variant="ghost" size="icon" onClick={() => setCollapsed(!collapsed)}
          className="w-full text-muted-foreground"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}
