export async function registerWithEmail({ supabase, fullName, email, password, redirectTo }) {
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    return { data: null, error: new Error('Email dan kata sandi wajib diisi.') };
  }
  if (cleanPassword.length < 6) {
    return { data: null, error: new Error('Kata sandi minimal 6 karakter.') };
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: cleanPassword,
    options: {
      emailRedirectTo: redirectTo || `${window.location.origin}/`,
      data: {
        full_name: cleanName || cleanEmail.split('@')[0],
      },
    },
  });

  if (error) return { data: null, error };

  // Jika email confirmation nonaktif (session langsung ada), pastikan baris profiles tersedia
  const user = data?.user;
  if (user && data?.session) {
    await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email,
          full_name: cleanName || user.user_metadata?.full_name || cleanEmail.split('@')[0],
          role: 'viewer',
          is_banned: false,
        },
        { onConflict: 'id' }
      );
  }

  return { data, error: null };
}

export function renderRegisterFormHtml(escapeHtml = (s) => String(s)) {
  return `
    <form id="registerAccountForm" class="auth-register-form" style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
      <label>
        Nama Lengkap
        <input name="full_name" type="text" placeholder="Nama Anda" required />
      </label>
      <label>
        Email
        <input name="email" type="email" placeholder="nama@email.com" required />
      </label>
      <label>
        Kata Sandi
        <input name="password" type="password" minlength="6" placeholder="Minimal 6 karakter" required />
      </label>
      <button type="submit" class="btn-primary">Daftar Akun</button>
      <p id="registerStatusMsg" class="comment-note" style="margin:0;"></p>
    </form>
  `;
}
