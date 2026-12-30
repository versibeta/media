function defaultEscapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCommentDateId(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function isSuper(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

export async function fetchSimpleComments({ supabase, newsId, profile, escapeHtml }) {
  const esc = typeof escapeHtml === 'function' ? escapeHtml : defaultEscapeHtml;
  const superUser = isSuper(profile);

  let q = supabase
    .from('comments')
    .select('*')
    .eq('news_id', newsId)
    .order('created_at', { ascending: false });

  if (!superUser) {
    q = q.eq('status', 'approved');
  }

  const { data, error } = await q;
  if (error) {
    return {
      items: [],
      html: `<p class="comment-note">Gagal memuat komentar: ${esc(error.message)}</p>`,
    };
  }

  const items = Array.isArray(data) ? data : [];
  if (!items.length) {
    return {
      items: [],
      html: `<p class="comment-note">Belum ada komentar.</p>`,
    };
  }

  const html = items
    .map((c) => {
      const author = c.author_name || c.user_email || 'Pengguna';
      const dateStr = formatCommentDateId(c.created_at);
      const isHidden = c.status === 'hidden';

      return `
        <div class="comment-item">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <strong>${esc(author)}</strong>
              ${
                dateStr
                  ? `<span class="muted" style="font-size:0.75rem;"> • ${esc(dateStr)}</span>`
                  : ''
              }
              ${
                superUser && isHidden
                  ? `<span class="badge-pin" style="margin-left:6px;">hidden</span>`
                  : ''
              }
            </div>
            ${
              superUser
                ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                     <button type="button" class="btn-subtle" data-c-action="edit" data-cid="${esc(c.id)}" data-news-id="${esc(newsId)}">Edit</button>
                     <button type="button" class="btn-subtle" data-c-action="toggle-hide" data-cid="${esc(c.id)}" data-news-id="${esc(newsId)}" data-status="${esc(c.status || 'approved')}">${isHidden ? 'Tampilkan' : 'Sembunyikan'}</button>
                     <button type="button" class="btn-subtle" data-c-action="delete" data-cid="${esc(c.id)}" data-news-id="${esc(newsId)}">Hapus</button>
                   </div>`
                : ''
            }
          </div>
          <div style="margin-top:4px;white-space:pre-wrap;">${esc(c.body || '')}</div>
        </div>
      `;
    })
    .join('');

  return { items, html };
}

export async function postSimpleComment({ supabase, newsId, profile, authorName, body }) {
  if (!profile?.id) {
    return { data: null, error: new Error('Pengguna belum masuk') };
  }

  const payload = {
    news_id: newsId,
    user_id: profile.id,
    body,
    status: 'approved',
  };
  if (authorName) payload.author_name = authorName;

  const { data, error } = await supabase.from('comments').insert(payload).select('*').maybeSingle();
  if (error && /author_name/i.test(error.message || '')) {
    delete payload.author_name;
    const retry = await supabase.from('comments').insert(payload).select('*').maybeSingle();
    return { data: retry.data, error: retry.error };
  }
  return { data, error };
}

export async function setCommentStatus({ supabase, commentId, status }) {
  return supabase.from('comments').update({ status }).eq('id', commentId);
}

export async function updateSimpleComment({ supabase, commentId, body, status }) {
  return supabase.from('comments').update({ body, status }).eq('id', commentId);
}

export async function deleteSimpleComment({ supabase, commentId }) {
  return supabase.from('comments').delete().eq('id', commentId);
}
