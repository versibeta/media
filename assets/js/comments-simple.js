export function isStaffProfile(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

export function getCommentAuthorLabel(comment) {
  const name = (comment?.author_name || comment?.profiles?.full_name || '').trim();
  if (name) return name;
  return comment?.user_id ? 'Pengguna' : 'Tamu';
}

export async function fetchSimpleComments({ supabase, newsId, profile, escapeHtml }) {
  const staff = isStaffProfile(profile);

  let query = supabase
    .from('comments')
    .select('id, news_id, user_id, author_name, body, status, created_at, profiles(full_name)')
    .eq('news_id', newsId)
    .order('created_at', { ascending: false });

  if (!staff) {
    query = query.eq('status', 'approved');
  }

  let { data, error } = await query;

  if (error) {
    let fb = supabase
      .from('comments')
      .select('id, news_id, user_id, author_name, body, status, created_at')
      .eq('news_id', newsId)
      .order('created_at', { ascending: false });
    if (!staff) fb = fb.eq('status', 'approved');
    ({ data, error } = await fb);
  }

  if (error) throw error;

  const items = data || [];
  if (!items.length) {
    return { items, html: `<p class="comment-note">Belum ada komentar.</p>` };
  }

  const html = items
    .map((c) => {
      const author = getCommentAuthorLabel(c);
      const hiddenBadge =
        staff && c.status === 'hidden'
          ? ` <span class="badge-pin">TERSEMBUNYI</span>`
          : '';
      const actions = staff
        ? `
          <div class="comment-actions" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-subtle" data-c-action="toggle-hide" data-cid="${escapeHtml(c.id)}" data-news-id="${escapeHtml(newsId)}" data-status="${escapeHtml(c.status || 'approved')}">
              ${c.status === 'hidden' ? 'Tampilkan' : 'Sembunyikan'}
            </button>
            <button type="button" class="btn-subtle" data-c-action="edit" data-cid="${escapeHtml(c.id)}" data-news-id="${escapeHtml(newsId)}">Edit</button>
            <button type="button" class="btn-subtle" data-c-action="delete" data-cid="${escapeHtml(c.id)}" data-news-id="${escapeHtml(newsId)}">Hapus</button>
          </div>
        `
        : '';

      return `
        <div class="comment-item ${c.status === 'hidden' ? 'is-hidden-comment' : ''}" data-cid="${escapeHtml(c.id)}">
          <strong>${escapeHtml(author)}:</strong>${hiddenBadge}
          <span class="comment-body">${escapeHtml(c.body || '')}</span>
          ${actions}
        </div>
      `;
    })
    .join('');

  return { items, html };
}

export async function postSimpleComment({ supabase, newsId, profile, authorName = '', body }) {
  if (!profile?.id || profile.is_banned) {
    return { error: new Error('Login diperlukan untuk mengirim komentar.') };
  }

  const cleanBody = String(body || '').trim();
  if (!cleanBody) return { error: new Error('Komentar kosong') };

  const resolvedAuthor =
    String(authorName || '').trim() ||
    profile.full_name ||
    profile.email ||
    'Pengguna';

  return supabase.from('comments').insert({
    news_id: newsId,
    user_id: profile.id,
    author_name: resolvedAuthor,
    body: cleanBody,
    status: 'approved',
  });
}

export async function setCommentStatus({ supabase, commentId, profile, status }) {
  if (!isStaffProfile(profile)) {
    return { error: new Error('Akses moderasi ditolak.') };
  }

  return supabase
    .from('comments')
    .update({
      status,
      updated_at: new Date().toISOString(),
      updated_by: profile.id,
    })
    .eq('id', commentId);
}

export async function updateSimpleComment({ supabase, commentId, profile, body, status }) {
  if (!isStaffProfile(profile)) {
    return { error: new Error('Akses moderasi ditolak.') };
  }

  const payload = {
    body: String(body || '').trim(),
    updated_at: new Date().toISOString(),
    updated_by: profile.id,
  };
  if (status) payload.status = status;

  return supabase.from('comments').update(payload).eq('id', commentId);
}

export async function deleteSimpleComment({ supabase, commentId, profile }) {
  if (profile && !isStaffProfile(profile)) {
    return { error: new Error('Akses hapus ditolak.') };
  }

  return supabase.from('comments').delete().eq('id', commentId);
}
