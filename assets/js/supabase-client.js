import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://ftptfbgedkmxalaarfak.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_MXWgT8BZUywM82IkehZmiQ_LItMKjAg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export async function signInWithGoogle(redirectTo = `${window.location.origin}/`) {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function getSessionAndProfile() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.user) {
    return { session: null, profile: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, avatar_url, role, is_banned')
    .eq('id', session.user.id)
    .single();

  if (profileError) {
    return { session, profile: null };
  }

  return { session, profile };
}
