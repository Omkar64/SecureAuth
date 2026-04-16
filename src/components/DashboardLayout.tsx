import { Outlet } from 'react-router-dom';
import { AppSidebar } from '@/components/AppSidebar';
import { useActivityLogger } from '@/hooks/useActivityLogger';

export default function DashboardLayout() {
  // Auto-logs page navigation for UBA
  useActivityLogger();
  return (
    <div className="flex min-h-screen bg-background grid-bg">
      <AppSidebar />
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
