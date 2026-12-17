import { supabaseConfig } from './supabase.config';
export const environment = { ...supabaseConfig,
  production: true,
};
