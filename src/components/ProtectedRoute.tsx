import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Shield } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'admin' | 'security_analyst' | 'user';
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, loading, hasRole, pendingOtp, otpVerified } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background grid-bg">
        <div className="flex flex-col items-center gap-4">
          <Shield className="h-12 w-12 text-primary pulse-glow" />
          <p className="text-muted-foreground font-mono text-sm">AUTHENTICATING...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  // If user logged in but hasn't verified OTP yet
  if (pendingOtp && !otpVerified) {
    return <Navigate to="/verify-otp" replace />;
  }

  if (requiredRole && !hasRole(requiredRole) && !hasRole('admin')) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
