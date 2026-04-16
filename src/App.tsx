import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import DashboardLayout from "@/components/DashboardLayout";
import SessionTimeoutWrapper from "@/components/SessionTimeoutWrapper";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import VerifyOtp from "./pages/VerifyOtp";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import UserDashboard from "./pages/UserDashboard";
import SecurityDashboard from "./pages/SecurityDashboard";
import AdminPanel from "./pages/AdminPanel";
import UserProvisioning from "./pages/UserProvisioning";
import AuditLogs from "./pages/AuditLogs";
import IpManagement from "./pages/IpManagement";
import SecurityAlerts from "./pages/SecurityAlerts";
import ActiveSessions from "./pages/ActiveSessions";
import SecurityAnalytics from "./pages/SecurityAnalytics";
import SecurityTesting from "./pages/SecurityTesting";
import NetworkTopology from "./pages/NetworkTopology";
import TestingAnalysis from "./pages/TestingAnalysis";
import SecurityPolicies from "./pages/SecurityPolicies";
import SecurityEventStream from "./pages/SecurityEventStream";
import SecurityReports from "./pages/SecurityReports";
import SsoAuthorize from "./pages/SsoAuthorize";
import SsoCallback from "./pages/SsoCallback";
import SsoApplications from "./pages/SsoApplications";
import SsoAdminRegistry from "./pages/SsoAdminRegistry";
import SsoAppDemo from "./pages/SsoAppDemo";
import NotFound from "./pages/NotFound";
import HoneypotTrap from "./pages/HoneypotTrap";
import UserActivity from "./pages/UserActivity";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <SessionTimeoutWrapper />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/verify-otp" element={<VerifyOtp />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/sso/authorize" element={<SsoAuthorize />} />
            <Route path="/sso/callback" element={<SsoCallback />} />
            <Route path="/sso/app-demo" element={<SsoAppDemo />} />
            {/* Honeypot decoy routes — any access triggers critical alert + auto-block */}
            <Route path="/admin-test" element={<HoneypotTrap />} />
            <Route path="/super-secret" element={<HoneypotTrap />} />
            <Route path="/.env" element={<HoneypotTrap />} />
            <Route path="/wp-admin" element={<HoneypotTrap />} />
            <Route path="/phpmyadmin" element={<HoneypotTrap />} />
            <Route element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }>
              <Route path="/dashboard" element={<UserDashboard />} />
              <Route path="/activity" element={<UserActivity />} />
              <Route path="/sso/applications" element={<SsoApplications />} />
              <Route path="/sso/registry" element={
                <ProtectedRoute requiredRole="admin">
                  <SsoAdminRegistry />
                </ProtectedRoute>
              } />
              <Route path="/security" element={
                <ProtectedRoute requiredRole="security_analyst">
                  <SecurityDashboard />
                </ProtectedRoute>
              } />
              <Route path="/analytics" element={
                <ProtectedRoute requiredRole="security_analyst">
                  <SecurityAnalytics />
                </ProtectedRoute>
              } />
              <Route path="/event-stream" element={
                <ProtectedRoute requiredRole="security_analyst">
                  <SecurityEventStream />
                </ProtectedRoute>
              } />
              <Route path="/audit-logs" element={
                <ProtectedRoute requiredRole="security_analyst">
                  <AuditLogs />
                </ProtectedRoute>
              } />
              <Route path="/ip-management" element={
                <ProtectedRoute requiredRole="admin">
                  <IpManagement />
                </ProtectedRoute>
              } />
              <Route path="/alerts" element={<SecurityAlerts />} />
              <Route path="/sessions" element={<ActiveSessions />} />
              <Route path="/reports" element={
                <ProtectedRoute requiredRole="security_analyst">
                  <SecurityReports />
                </ProtectedRoute>
              } />
              <Route path="/policies" element={
                <ProtectedRoute requiredRole="admin">
                  <SecurityPolicies />
                </ProtectedRoute>
              } />
              <Route path="/testing" element={
                <ProtectedRoute requiredRole="admin">
                  <SecurityTesting />
                </ProtectedRoute>
              } />
              <Route path="/network-topology" element={<NetworkTopology />} />
              <Route path="/testing-analysis" element={<TestingAnalysis />} />
              <Route path="/provisioning" element={
                <ProtectedRoute requiredRole="admin">
                  <UserProvisioning />
                </ProtectedRoute>
              } />
              <Route path="/admin" element={
                <ProtectedRoute requiredRole="admin">
                  <AdminPanel />
                </ProtectedRoute>
              } />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
