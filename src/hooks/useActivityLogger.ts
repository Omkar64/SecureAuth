import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';

/**
 * Logs user activity for behavioral analytics (UBA) and rule-based IDS.
 * Fires on every route change and on demand via logActivity().
 */
export function useActivityLogger() {
  const { user, session } = useAuth();
  const location = useLocation();
  const lastPathRef = useRef<string>('');

  const logActivity = async (
    action_type: string,
    request_path?: string,
    metadata?: Record<string, any>
  ) => {
    if (!user || !session) return;
    try {
      await supabase.functions.invoke('log-activity', {
        body: {
          action_type,
          request_path: request_path || location.pathname,
          device_fingerprint: getDeviceFingerprint(),
          metadata: metadata || {},
        },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
    } catch (e) {
      // Silently fail — UBA is best-effort
      console.debug('Activity log failed:', e);
    }
  };

  // Auto-log every page navigation
  useEffect(() => {
    if (!user) return;
    if (lastPathRef.current === location.pathname) return;
    lastPathRef.current = location.pathname;
    logActivity('page_view', location.pathname);
  }, [location.pathname, user]);

  return { logActivity };
}
