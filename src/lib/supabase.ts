import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('votre-projet') &&
    !supabaseAnonKey.includes('votre-cle')
);

let activeSessionToken: string | null = null;
let cachedClient: SupabaseClient | null = null;

function buildClient(token: string | null): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: token ? { 'x-couple-session': token } : {},
    },
  });
}

export function setSupabaseSessionToken(token: string | null): void {
  if (activeSessionToken === token && cachedClient !== null) return;
  activeSessionToken = token;
  cachedClient = buildClient(token);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = buildClient(activeSessionToken);
  }
  return cachedClient;
}
