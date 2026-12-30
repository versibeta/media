import { supabase } from './supabase-client.js';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowed(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

export function mountAdminPanel(container, { getProfile, onDataChanged } = {}) {
  if (!container) return { refreshAdmin: async () => {} };

  let activeTab = 'news';

  async function render() {
    const profile = typeof getProfile === 'function' ? getProfile() : null;
    if (!isAllowed(profile)) {
      container.innerHTML = '';
      container.classList.add('hidden');
      return;
    }

    container.innerHTML = `
      <div class="profile-head">
        <h2>Panel Redaksi</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-subtle" data-admin-tab="news">Berita</button>
          <button type="button" class="btn-subtle" data-admin-tab="comments">Komentar</button>
          <button type="button" class="btn-subtle" data-admin-close>Tutup</button>
        </div>
      </div>
      <div id="adminTabBody" class="muted">Memuat data...</div>
    `;

    const body = container.querySelector('#adminTabBody');
    if (!body) return;

    if (activeTab === 'news') {
      const { data: items, error } = await supabase
        .from('news')
        .select('id, title, category, status, is_pinned, created_at')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        body.innerHTML = `<p class="muted">Gagal memuat berita: ${escapeHtml(error.message)}</p>`;
        return;
      }

      if (!items?.length) {
        body.innerHTML = `<p class="muted">Belum ada berita.</p>`;
        return;
      }

      body.innerHTML = items
        .map(
          (item) => `
          <div class="comment-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1 1 200px;">
              <strong>${escapeHtml(item.title || '(Tanpa judul)')}</strong>
              <div class="muted" style="font-size:0.78rem;">
                ${escapeHtml(item.category || 'Umum')} • ${escapeHtml(item.status || 'draft')}
                ${item.is_pinned ? '• <span class="badge-pin">UTAMA</span>' : ''}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn-subtle" data-admin-news="pin" data-id="${escapeHtml(item.id)}" data-val="${item.is_pinned ? '0' : '1'}">
                ${item.is_pinned ? 'Lepas Pin' : 'Pin'}
              </button>
              <button type="button" class="btn-subtle" data-admin-news="status" data-id="${escapeHtml(item.id)}" data-val="${item.status === 'published' ? 'draft' : 'published'}">
                ${item.status === 'published' ? 'Draft' : 'Publish'}
              </button>
              <button type="button" class="btn-subtle" data-admin-news="delete" data-id="${escapeHtml(item.id)}">Hapus</button>
            </div>
          </div>
        `
        )
        .join('');
    } else if (activeTab === 'comments') {
      const { data: comments, error } = await supabase
        .from('comments')
        .select('id, body, author_name, status, created_at, news_id')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        body.innerHTML = `<p class="muted">Gagal memuat komentar: ${escapeHtml(error.message)}</p>`;
        return;
      }

      if (!comments?.length) {
        body.innerHTML = `<p class="muted">Belum ada komentar.</p>`;
        return;
      }

      body.innerHTML = comments
        .map(
          (c) => `
          <div class="comment-item" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1 1 200px;">
              <strong>${escapeHtml(c.author_name || 'Pengguna')}</strong>
              <span class="muted" style="font-size:0.75rem;">• ${escapeHtml(c.status || 'approved')}</span>
              <div style="margin-top:4px;white-space:pre-wrap;">${escapeHtml(c.body || '')}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn-subtle" data-admin-comment="status" data-id="${escapeHtml(c.id)}" data-val="${c.status === 'hidden' ? 'approved' : 'hidden'}">
                ${c.status === 'hidden' ? 'Tampilkan' : 'Sembunyikan'}
              </button>
              <button type="button" class="btn-subtle" data-admin-comment="delete" data-id="${escapeHtml(c.id)}">Hapus</button>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  container.addEventListener('click', async (e) => {
    const profile = typeof getProfile === 'function' ? getProfile() : null;
    if (!isAllowed(profile)) return;

    if (e.target.closest('[data-admin-close]')) {
      container.classList.add('hidden');
      return;
    }

    const tabBtn = e.target.closest('[data-admin-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.adminTab;
      await render();
      return;
    }

    const newsBtn = e.target.closest('[data-admin-news]');
    if (newsBtn) {
      const id = newsBtn.dataset.id;
      const action = newsBtn.dataset.adminNews;
      if (action === 'pin') {
        const { error } = await supabase
          .from('news')
          .update({ is_pinned: newsBtn.dataset.val === '1', updated_at: new Date().toISOString() })
          .eq('id', id);
        if (error) return alert(`Gagal ubah pin: ${error.message}`);
      } else if (action === 'status') {
        const nextStatus = newsBtn.dataset.val;
        const payload = { status: nextStatus, updated_at: new Date().toISOString() };
        if (nextStatus === 'published') payload.published_at = new Date().toISOString();
        const { error } = await supabase.from('news').update(payload).eq('id', id);
        if (error) return alert(`Gagal ubah status: ${error.message}`);
      } else if (action === 'delete') {
        if (!confirm('Hapus berita ini secara permanen?')) return;
        const { error } = await supabase.from('news').delete().eq('id', id);
        if (error) return alert(`Gagal hapus berita: ${error.message}`);
      }
      await render();
      if (typeof onDataChanged === 'function') await onDataChanged();
      return;
    }

    const commentBtn = e.target.closest('[data-admin-comment]');
    if (commentBtn) {
      const id = commentBtn.dataset.id;
      const action = commentBtn.dataset.adminComment;
      if (action === 'status') {
        const { error } = await supabase
          .from('comments')
          .update({ status: commentBtn.dataset.val })
          .eq('id', id);
        if (error) return alert(`Gagal ubah status komentar: ${error.message}`);
      } else if (action === 'delete') {
        if (!confirm('Hapus komentar ini?')) return;
        const { error } = await supabase.from('comments').delete().eq('id', id);
        if (error) return alert(`Gagal hapus komentar: ${error.message}`);
      }
      await render();
      if (typeof onDataChanged === 'function') await onDataChanged();
    }
  });

  return { refreshAdmin: render };
}
