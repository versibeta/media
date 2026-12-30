import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Isi langsung URL & anon key proyek Supabase kamu di sini
const SUPABASE_URL = 'https://ftptfbgedkmxalaarfak.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_MXWgT8BZUywM82IkehZmiQ_LItMKjAg';

let cachedClient = null;

function resolveConfig() {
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
      SUPABASE_URL ||
      ''
  ).trim();

  const anonKey = String(
    win.__SUPABASE_ANON_KEY__ ||
      win.SUPABASE_ANON_KEY ||
      win.__SUPABASE_CONFIG__?.anonKey ||
      metaKey ||
      SUPABASE_ANON_KEY ||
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

  const { url, anonKey } = resolveConfig();
  if (!url || !url.startsWith('https://') || url.includes('PROJECT_REF')) {
    throw new Error('SUPABASE_URL belum diisi dengan URL proyek yang valid.');
  }
  if (!anonKey || anonKey.includes('PASTE_SUPABASE_ANON_KEY_HERE')) {
    throw new Error('SUPABASE_ANON_KEY belum diisi.');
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

export const supabase = await getSupabaseClient();
