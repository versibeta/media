import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function readMetaContent(name) {
  if (typeof document === 'undefined') return '';
  return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')?.trim() || '';
}

const runtimeConfig = typeof window !== 'undefined' ? window.__SUPABASE_CONFIG__ || {} : {};

const SUPABASE_URL =
  String(runtimeConfig.url || '').trim() ||
  readMetaContent('supabase-url') ||
  'https://ftptfbgedkmxalaarfak.supabase.co';

const SUPABASE_ANON_KEY =
  String(runtimeConfig.anonKey || '').trim() ||
  readMetaContent('supabase-anon-key') ||
  'sb_publishable_MXWgT8BZUywM82IkehZmiQ_LItMKjAg';

if (
  SUPABASE_URL.includes('PROJECT_REF') ||
  SUPABASE_ANON_KEY === 'ANON_KEY_KAMU' ||
  !SUPABASE_URL ||
  !SUPABASE_ANON_KEY
) {
  console.warn(
    '[supabase-client] Isi SUPABASE_URL dan SUPABASE_ANON_KEY sebelum menjalankan aplikasi.'
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function getDefaultRedirectUrl() {
  if (typeof window === 'undefined') return '/';
  return `${window.location.origin}${window.location.pathname || '/'}`;
}

export async function signInWithGoogle(redirectTo = getDefaultRedirectUrl()) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    console.error('[supabase-client] signInWithGoogle error:', error);
    alert(`Gagal memulai login Google: ${error.message}`);
  }
  return { data, error };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.warn('[supabase-client] signOut error:', error);
  }
  return { error };
}

export async function fetchProfileByUserId(userId) {
  if (!userId) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, avatar_url, role, is_banned')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.warn('[supabase-client] fetchProfileByUserId error:', error);
    return null;
  }

  return data || null;
}

export async function getSessionAndProfile() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    console.warn('[supabase-client] getSession error:', sessionError);
    return { session: null, user: null, profile: null };
  }

  const session = sessionData?.session ?? null;
  const user = session?.user ?? null;
  if (!user) {
    return { session: null, user: null, profile: null };
  }

  const profile = await fetchProfileByUserId(user.id);
  return { session, user, profile };
}

export async function getCurrentProfile() {
  const { profile } = await getSessionAndProfile();
  return profile;
}
