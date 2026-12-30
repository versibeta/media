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

function renderCommentNode(comment, repliesByParent, newsId, staff, escapeHtml, depth = 0) {
  const author = getCommentAuthorLabel(comment);
  const hiddenBadge =
    staff && comment.status === 'hidden'
      ? ` <span class="badge-pin">TERSEMBUNYI</span>`
      : '';

  const staffActions = staff
    ? `
      <button type="button" class="btn-subtle" data-c-action="toggle-hide" data-cid="${escapeHtml(comment.id)}" data-news-id="${escapeHtml(newsId)}" data-status="${escapeHtml(comment.status || 'approved')}">
        ${comment.status === 'hidden' ? 'Tampilkan' : 'Sembunyikan'}
      </button>
      <button type="button" class="btn-subtle" data-c-action="edit" data-cid="${escapeHtml(comment.id)}" data-news-id="${escapeHtml(newsId)}">Edit</button>
      <button type="button" class="btn-subtle" data-c-action="delete" data-cid="${escapeHtml(comment.id)}" data-news-id="${escapeHtml(newsId)}">Hapus</button>
    `
    : '';

  const children = repliesByParent.get(comment.id) || [];
  const childrenHtml = children.length
    ? `<div class="comment-replies">${children
        .map((child) => renderCommentNode(child, repliesByParent, newsId, staff, escapeHtml, depth + 1))
        .join('')}</div>`
    : '';

  return `
    <div class="comment-item ${comment.status === 'hidden' ? 'is-hidden-comment' : ''}" data-cid="${escapeHtml(comment.id)}" style="${depth > 0 ? 'margin-left:18px;border-left:2px solid rgba(0,0,0,0.12);padding-left:10px;margin-top:8px;' : ''}">
      <div>
        <strong>${escapeHtml(author)}:</strong>${hiddenBadge}
        <span class="comment-body">${escapeHtml(comment.body || '')}</span>
      </div>
      <div class="comment-actions" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn-subtle" data-c-action="reply" data-cid="${escapeHtml(comment.id)}" data-news-id="${escapeHtml(newsId)}">Balas</button>
        ${staffActions}
      </div>
      <div class="reply-form-slot" data-reply-for="${escapeHtml(comment.id)}"></div>
      ${childrenHtml}
    </div>
  `;
}

export async function fetchSimpleComments({ supabase, newsId, profile, escapeHtml }) {
  const staff = isStaffProfile(profile);

  let query = supabase
    .from('comments')
    .select('id, news_id, parent_id, user_id, author_name, body, status, created_at')
    .eq('news_id', newsId)
    .order('created_at', { ascending: true });

  if (!staff) {
    query = query.eq('status', 'approved');
  }

  const { data, error } = await query;
  if (error) throw error;

  const items = data || [];
  if (!items.length) {
    return { items, html: `<p class="comment-note">Belum ada komentar.</p>` };
  }

  const roots = [];
  const repliesByParent = new Map();

  for (const c of items) {
    if (c.parent_id) {
      const list = repliesByParent.get(c.parent_id) || [];
      list.push(c);
      repliesByParent.set(c.parent_id, list);
    } else {
      roots.push(c);
    }
  }

  roots.reverse();

  const html = roots
    .map((c) => renderCommentNode(c, repliesByParent, newsId, staff, escapeHtml, 0))
    .join('');

  return { items, html };
}

export async function postSimpleComment({ supabase, newsId, profile, authorName, body, parentId = null }) {
  const cleanBody = String(body || '').trim();
  if (!cleanBody) return { error: new Error('Komentar kosong') };

  const resolvedAuthor =
    String(authorName || '').trim() ||
    profile?.full_name ||
    profile?.email ||
    'Tamu';

  return supabase.from('comments').insert({
    news_id: newsId,
    parent_id: parentId || null,
    user_id: profile?.id || null,
    author_name: resolvedAuthor,
    body: cleanBody,
    status: 'approved',
  });
}

export async function setCommentStatus({ supabase, commentId, profile, status }) {
  return supabase
    .from('comments')
    .update({
      status,
      updated_at: new Date().toISOString(),
      updated_by: profile?.id || null,
    })
    .eq('id', commentId);
}

export async function updateSimpleComment({ supabase, commentId, profile, body, status }) {
  const payload = {
    body: String(body || '').trim(),
    updated_at: new Date().toISOString(),
    updated_by: profile?.id || null,
  };
  if (status) payload.status = status;
  return supabase.from('comments').update(payload).eq('id', commentId);
}

export async function deleteSimpleComment({ supabase, commentId }) {
  return supabase.from('comments').delete().eq('id', commentId);
}
