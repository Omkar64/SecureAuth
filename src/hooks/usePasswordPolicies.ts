import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface PasswordPolicies {
  min_password_length: number;
  require_uppercase: boolean;
  require_numbers: boolean;
  require_special_chars: boolean;
  password_expiry_days: number;
  password_history_count: number;
  min_password_score: number;
}

const DEFAULTS: PasswordPolicies = {
  min_password_length: 8,
  require_uppercase: true,
  require_numbers: true,
  require_special_chars: true,
  password_expiry_days: 90,
  password_history_count: 5,
  min_password_score: 2,
};

export function usePasswordPolicies() {
  const [policies, setPolicies] = useState<PasswordPolicies>(DEFAULTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('security_policies').select('policy_key, policy_value').then(({ data }) => {
      if (data) {
        const map: Record<string, string> = {};
        data.forEach((d: any) => { map[d.policy_key] = d.policy_value; });
        setPolicies({
          min_password_length: parseInt(map.min_password_length) || DEFAULTS.min_password_length,
          require_uppercase: map.require_uppercase === 'true',
          require_numbers: map.require_numbers === 'true',
          require_special_chars: map.require_special_chars === 'true',
          password_expiry_days: parseInt(map.password_expiry_days) || DEFAULTS.password_expiry_days,
          password_history_count: parseInt(map.password_history_count) || DEFAULTS.password_history_count,
          min_password_score: parseInt(map.min_password_score) || DEFAULTS.min_password_score,
        });
      }
      setLoading(false);
    });
  }, []);

  return { policies, loading };
}

export function validatePasswordAgainstPolicies(
  password: string,
  policies: PasswordPolicies
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (password.length < policies.min_password_length) {
    errors.push(`Minimum ${policies.min_password_length} characters required`);
  }
  if (policies.require_uppercase && !/[A-Z]/.test(password)) {
    errors.push('At least one uppercase letter required');
  }
  if (policies.require_numbers && !/[0-9]/.test(password)) {
    errors.push('At least one number required');
  }
  if (policies.require_special_chars && !/[^A-Za-z0-9]/.test(password)) {
    errors.push('At least one special character required');
  }

  return { valid: errors.length === 0, errors };
}
