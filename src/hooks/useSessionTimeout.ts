import { useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
const WARNING_MS = 13 * 60 * 1000; // Warn at 13 minutes (2 min before logout)
const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

export function useSessionTimeout() {
  const { user, signOut } = useAuth();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warningRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef(Date.now());

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (warningRef.current) clearTimeout(warningRef.current);
  }, []);

  const handleTimeout = useCallback(async () => {
    toast.error('Session expired due to inactivity. Please log in again.', { duration: 5000 });
    await signOut();
  }, [signOut]);

  const resetTimers = useCallback(() => {
    lastActivityRef.current = Date.now();
    clearTimers();

    warningRef.current = setTimeout(() => {
      toast.warning('Your session will expire in 2 minutes due to inactivity.', { duration: 10000 });
    }, WARNING_MS);

    timeoutRef.current = setTimeout(handleTimeout, TIMEOUT_MS);
  }, [clearTimers, handleTimeout]);

  useEffect(() => {
    if (!user) {
      clearTimers();
      return;
    }

    resetTimers();

    const handleActivity = () => {
      // Throttle: only reset if last activity was > 30s ago
      if (Date.now() - lastActivityRef.current > 30000) {
        resetTimers();
      }
    };

    ACTIVITY_EVENTS.forEach(event =>
      document.addEventListener(event, handleActivity, { passive: true })
    );

    return () => {
      clearTimers();
      ACTIVITY_EVENTS.forEach(event =>
        document.removeEventListener(event, handleActivity)
      );
    };
  }, [user, resetTimers, clearTimers]);
}
