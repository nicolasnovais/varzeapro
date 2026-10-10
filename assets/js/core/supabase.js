import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

if (SUPABASE_URL.includes('SEU-PROJETO')) {
  console.error('[VarzeaPro] Configure SUPABASE_URL e SUPABASE_ANON_KEY em assets/js/core/config.js');
  throw new Error('VP_NOT_CONFIGURED');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
