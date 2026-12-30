export function canManageComment(profile, comment) {
  if (!profile || profile.is_banned || !comment) return false;
  const isStaff = profile.role === 'super_user' || profile.role === 'admin';
  const isOwner = Boolean(profile.id && comment.user_id && profile.id === comment.user_id);
  return isStaff || isOwner;
}

export function isStaffProfile(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

export async function fetchCommentsForNews({ supabase, newsId, profile, escapeHtml }) {
  const staff = isStaffProfile(profile);

  let query = supabase
    .from('comments')
    .select('id, news_id, user_id, body, status, created_at, profiles(full_name)')
    .eq('news_id', newsId)
    .order('created_at', { ascending: false });

  if (!staff) {
    query = query.eq('status', 'approved');
  }

  let { data, error } = await query;

  if (error) {
    let fallback = supabase
      .from('comments')
      .select('id, news_id, user_id, body, status, created_at')
      .eq('news_id', newsId)
      .order('created_at', { ascending: false });
    if (!staff) fallback = fallback.eq('status', 'approved');
    ({ data, error } = await fallback);
  }

  if (error) throw error;

  const items = Array.isArray(data) ? data : [];
  if (!items.length) {
    return { items, html: `<p class="comment-note">Belum ada komentar.</p>` };
  }

  const html = items
    .map((c) => {
      const author = c.profiles?.full_name || (c.user_id === profile?.id ? 'Anda' : 'Pembaca');
      const statusBadge =
        staff && c.status && c.status !== 'approved'
          ? ` <span class="badge-pin">${escapeHtml(c.status)}</span>`
          : '';
      const actions = canManageComment(profile, c)
        ? `
          <div class="comment-actions">
            <button type="button" class="btn-subtle" data-c-action="edit" data-cid="${escapeHtml(c.id)}" data-news-id="${escapeHtml(newsId)}">Edit</button>
            <button type="button" class="btn-subtle" data-c-action="delete" data-cid="${escapeHtml(c.id)}" data-news-id="${escapeHtml(newsId)}">Hapus</button>
          </div>
        `
        : '';

      return `
        <div class="comment-item" data-cid="${escapeHtml(c.id)}">
          <strong>${escapeHtml(author)}:</strong>${statusBadge}
          <span class="comment-body">${escapeHtml(c.body || '')}</span>
          ${actions}
        </div>
      `;
    })
    .join('');

  return { items, html };
}

export async function postLiveComment({ supabase, newsId, userId, body }) {
  const cleanBody = String(body || '').trim();
  if (!userId) return { error: new Error('Pengguna belum masuk') };
  if (!cleanBody) return { error: new Error('Komentar kosong') };

  return supabase.from('comments').insert({
    news_id: newsId,
    user_id: userId,
    body: cleanBody,
    status: 'approved',
  });
}

export async function updateLiveComment({ supabase, commentId, profile, body, status }) {
  const cleanBody = String(body || '').trim();
  if (!profile?.id) return { error: new Error('Profil tidak valid') };
  if (!cleanBody) return { error: new Error('Komentar kosong') };

  const payload = {
    body: cleanBody,
    updated_at: new Date().toISOString(),
    updated_by: profile.id,
  };
  if (isStaffProfile(profile) && status) {
    payload.status = status;
  }

  return supabase.from('comments').update(payload).eq('id', commentId);
}

export async function deleteLiveComment({ supabase, commentId }) {
  return supabase.from('comments').delete().eq('id', commentId);
}
