import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_SUPABASE_URL = '';
const DEFAULT_SUPABASE_ANON_KEY = '';

let cachedClient = null;

function readConfig() {
  const win = typeof window !== 'undefined' ? window : {};
  const metaUrl =
    document.querySelector('meta[name="supabase-url"]')?.getAttribute('content') || '';
  const metaKey =
    document.querySelector('meta[name="supabase-anon-key"]')?.getAttribute('content') || '';

  const url = String(
    win.__SUPABASE_URL__ ||
      win.SUPABASE_URL ||
      win.__SUPABASE_CONFIG__?.url ||
      metaUrl ||
      localStorage.getItem('supabase_url') ||
      DEFAULT_SUPABASE_URL ||
      ''
  ).trim();

  const anonKey = String(
    win.__SUPABASE_ANON_KEY__ ||
      win.SUPABASE_ANON_KEY__ ||
      win.__SUPABASE_CONFIG__?.anonKey ||
      metaKey ||
      localStorage.getItem('supabase_anon_key') ||
      DEFAULT_SUPABASE_ANON_KEY ||
      ''
  ).trim();

  return { url, anonKey };
}

export async function getSupabaseClient() {
  if (cachedClient) return cachedClient;

  const existing = window.__supabaseClient || window.supabaseClient;
  if (existing && typeof existing.from === 'function' && existing.auth) {
    cachedClient = existing;
    return cachedClient;
  }

  const { url, anonKey } = readConfig();
  if (!url || !anonKey) {
    throw new Error(
      'Konfigurasi Supabase (URL / anon key) belum diisi di supabase-client.js atau index.html'
    );
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  window.__supabaseClient = cachedClient;
  return cachedClient;
}
