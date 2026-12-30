import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function readConfig() {
  const winCfg = typeof window !== 'undefined' ? window.__SUPABASE_CONFIG__ || {} : {};
  const metaUrl =
    typeof document !== 'undefined'
      ? document.querySelector('meta[name="supabase-url"]')?.getAttribute('content') || ''
      : '';
  const metaKey =
    typeof document !== 'undefined'
      ? document.querySelector('meta[name="supabase-anon-key"]')?.getAttribute('content') || ''
      : '';

  const url = String(winCfg.url || metaUrl || '').trim();
  const anonKey = String(winCfg.anonKey || metaKey || '').trim();

  return { url, anonKey };
}

const { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY } = readConfig();

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn(
    '[supabase-client] SUPABASE_URL atau SUPABASE_ANON_KEY belum diisi. Isi <meta name="supabase-url"> dan <meta name="supabase-anon-key"> di index.html.'
  );
}

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export async function signInWithGoogle(redirectTo) {
  if (!supabase) {
    return { data: null, error: new Error('Supabase belum dikonfigurasi.') };
  }

  const target =
    redirectTo ||
    (typeof window !== 'undefined' ? `${window.location.origin}/` : undefined);

  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: target },
  });
}

export async function signOut() {
  if (!supabase) return { error: null };
  try {
    return await supabase.auth.signOut();
  } catch (error) {
    console.warn('[supabase-client] signOut error:', error);
    return { error };
  }
}

export async function getSessionAndProfile() {
  if (!supabase) {
    return { session: null, profile: null };
  }

  let session = null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.warn('[supabase-client] getSession error:', error.message);
    }
    session = data?.session ?? null;
  } catch (err) {
    console.warn('[supabase-client] getSession exception:', err);
    return { session: null, profile: null };
  }

  const user = session?.user;
  if (!user) {
    return { session: null, profile: null };
  }

  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, avatar_url, role, is_banned')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.warn('[supabase-client] profiles query error:', error.message);
      return { session, profile: null };
    }

    return { session, profile: profile ?? null };
  } catch (err) {
    console.warn('[supabase-client] profiles exception:', err);
    return { session, profile: null };
  }
}
