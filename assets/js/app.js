import { getSupabaseClient } from './supabase-client.js';
import { renderMediaIntoSlot } from './media-renderer.js';
import {
  detectMediaSource,
  openEditorModal,
  closeEditorModal,
} from './media-editor.js';
import { initAdminPanel, renderAdminSection } from './admin-panel.js';
import {
  fetchSimpleComments,
  postSimpleComment,
  setCommentStatus,
  updateSimpleComment,
  deleteSimpleComment,
} from './comments-simple.js';

const CATEGORIES = [
  'Semua',
  'Nasional',
  'Daerah',
  'Ekonomi',
  'Teknologi',
  'Opini',
  'Olahraga',
  'Budaya',
];

const state = {
  supabase: null,
  session: null,
  profile: null,
  category: 'Semua',
  news: [],
  commentsByNews: new Map(),
  drawerOpen: false,
  dropdownOpen: false,
};

const els = {
  newsFeed: document.getElementById('newsFeed'),
  btnAddNews: document.getElementById('btnAddNews'),
  btnOpenDrawer: document.getElementById('btnOpenDrawer'),
  btnCloseDrawer: document.getElementById('btnCloseDrawer'),
  sideDrawer: document.getElementById('sideDrawer'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  drawerNav: document.getElementById('drawerNav'),
  accountTrigger: document.getElementById('accountTrigger'),
  accountDropdown: document.getElementById('accountDropdown'),
  profileSection: document.getElementById('profileSection'),
  adminSection: document.getElementById('adminSection'),
  editorModal: document.getElementById('editorModal'),
  editorBackdrop: document.getElementById('editorBackdrop'),
};

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeCssEscape(value = '') {
  const str = String(value ?? '');
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(str);
  }
  return str.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

function withTimeout(promiseOrThenable, ms = 8000, label = 'Permintaan') {
  let timer = null;
  const work = Promise.resolve().then(() => promiseOrThenable);
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function isStaff(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

function hasMedia(item) {
  return Boolean(String(item?.media_url || '').trim());
}

function formatDateId(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function setFeedMessage(html) {
  if (els.newsFeed) {
    els.newsFeed.innerHTML = `<div class="skeleton-card">${html}</div>`;
  }
}

function setDrawerOpen(open) {
  state.drawerOpen = Boolean(open);
  els.sideDrawer?.classList.toggle('open', state.drawerOpen);
  els.drawerBackdrop?.classList.toggle('hidden', !state.drawerOpen);
  document.body.classList.toggle('drawer-open', state.drawerOpen);
}

function setDropdownOpen(open) {
  state.dropdownOpen = Boolean(open);
  els.accountDropdown?.classList.toggle('hidden', !state.dropdownOpen);
}

function renderDrawerNav() {
  if (!els.drawerNav) return;
  els.drawerNav.innerHTML = CATEGORIES.map((cat) => {
    const active = state.category === cat ? 'active' : '';
    return `<button type="button" class="drawer-link ${active}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
  }).join('');
}

function getInitials(profile, session) {
  const src = profile?.full_name || session?.user?.email || 'U';
  return String(src).trim().slice(0, 2).toUpperCase();
}

function renderAccountUI() {
  if (!els.accountTrigger || !els.accountDropdown) return;

  const user = state.session?.user || null;
  const p = state.profile;
  const staff = isStaff(p);

  if (!user) {
    els.accountTrigger.innerHTML = `<span class="account-signin-icon" aria-hidden="true">Masuk</span>`;
    els.accountDropdown.innerHTML = `
      <div class="dropdown-meta">
        <div class="dropdown-title">Tamu</div>
        <div class="dropdown-sub">Masuk untuk komentar &amp; kelola berita</div>
      </div>
      <div class="dropdown-sep"></div>
      <button type="button" class="dropdown-item" data-auth-action="signin">Masuk dengan Google</button>
    `;
    els.btnAddNews?.classList.add('hidden');
    els.profileSection?.classList.add('hidden');
    els.adminSection?.classList.add('hidden');
    return;
  }

  const avatarHtml = p?.avatar_url
    ? `<img class="account-avatar" src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.full_name || 'Avatar')}" />`
    : `<span class="account-avatar-fallback">${escapeHtml(getInitials(p, state.session))}</span>`;

  const roleBadge = staff
    ? `<span class="role-icon-badge" title="${escapeHtml(p.role)}">★</span>`
    : '';

  els.accountTrigger.innerHTML = `
    <span class="account-avatar-wrap">${avatarHtml}</span>
    ${roleBadge}
  `;

  els.accountDropdown.innerHTML = `
    <div class="dropdown-meta">
      <div class="dropdown-title">${escapeHtml(p?.full_name || user.email || 'Pengguna')}</div>
      <div class="dropdown-sub">${escapeHtml(user.email || '')}${p?.role ? ` • ${escapeHtml(p.role)}` : ''}</div>
    </div>
    <div class="dropdown-sep"></div>
    <button type="button" class="dropdown-item" data-auth-action="profile">Profil</button>
    ${staff ? `<button type="button" class="dropdown-item" data-auth-action="admin">Panel Admin</button>` : ''}
    <div class="dropdown-sep"></div>
    <button type="button" class="dropdown-item dropdown-danger" data-auth-action="signout">Keluar</button>
  `;

  els.btnAddNews?.classList.toggle('hidden', !staff);
}

async function loadProfile() {
  const user = state.session?.user;
  if (!user || !state.supabase) {
    state.profile = null;
    renderAccountUI();
    return;
  }

  try {
    const profileQuery = state.supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    const { data, error } = await withTimeout(
      profileQuery.then((res) => res),
      7000,
      'Profil'
    );

    if (error) {
      console.warn('Gagal memuat profil:', error.message);
      state.profile = { id: user.id, role: 'reader', full_name: user.email };
    } else {
      state.profile = data || { id: user.id, role: 'reader', full_name: user.email };
    }
  } catch (err) {
    console.warn('Timeout/error profil:', err);
    state.profile = { id: user.id, role: 'reader', full_name: user.email };
  }

  renderAccountUI();
}

async function loadComments(newsId) {
  if (!newsId || !state.supabase) return;

  const box = document.querySelector(`[data-comments-list="${safeCssEscape(newsId)}"]`);

  try {
    const res = await withTimeout(
      fetchSimpleComments({
        supabase: state.supabase,
        newsId,
        profile: state.profile,
        escapeHtml,
      }),
      7000,
      'Komentar'
    );
    state.commentsByNews.set(newsId, res);
    if (box) box.innerHTML = res.html;
  } catch (err) {
    const fallbackHtml = `<p class="comment-note">Komentar belum tersedia (${escapeHtml(err.message || 'timeout')}).</p>`;
    if (box) box.innerHTML = fallbackHtml;
  }
}

function renderNewsCard(item) {
  const id = String(item.id || '');
  const staff = isStaff(state.profile);
  const dateStr = formatDateId(item.published_at || item.created_at);
  const cachedComments = state.commentsByNews.get(id);
  const commentsHtml = cachedComments?.html || '<p class="comment-note">Memuat komentar...</p>';
  const showMedia = hasMedia(item);

  const mediaSectionHtml = showMedia
    ? `
      <div class="media-section">
        <div class="player-slot" data-source="${escapeHtml(item.source_type || 'none')}" data-media-slot="${escapeHtml(id)}"></div>
        ${
          staff
            ? `<button type="button" class="section-edit-btn" title="Edit media" data-action="edit-media" data-id="${escapeHtml(id)}">✎</button>`
            : ''
        }
      </div>
    `
    : '';

  return `
    <article class="news-card" data-news-id="${escapeHtml(id)}">
      ${mediaSectionHtml}
      <div class="card-topbar">
        <div class="meta">
          ${item.is_pinned ? `<span class="badge-pin">PIN</span>` : ''}
          ${item.category ? `<span>${escapeHtml(item.category)}</span>` : ''}
          ${item.author_name ? `<span>• ${escapeHtml(item.author_name)}</span>` : ''}
          ${dateStr ? `<span>• ${escapeHtml(dateStr)}</span>` : ''}
          ${staff && item.status && item.status !== 'published' ? `<span class="badge-pin">${escapeHtml(item.status)}</span>` : ''}
        </div>
        ${
          staff
            ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                 <button type="button" class="btn-subtle" data-action="edit-news" data-id="${escapeHtml(id)}">Edit</button>
                 <button type="button" class="btn-subtle" data-action="delete-news" data-id="${escapeHtml(id)}">Hapus</button>
               </div>`
            : ''
        }
      </div>
      <h2>${escapeHtml(item.title || 'Tanpa Judul')}</h2>
      <div class="narration-section">
        <div class="narration">${escapeHtml(item.body || item.narration || '')}</div>
        ${
          staff && !showMedia
            ? `<button type="button" class="section-edit-btn" title="Tambah / edit media" data-action="edit-media" data-id="${escapeHtml(id)}">✎</button>`
            : ''
        }
      </div>
      <div class="comments-box">
        <div class="comments-list" data-comments-list="${escapeHtml(id)}">${commentsHtml}</div>
        ${
          state.session?.user
            ? `
              <form class="comment-form" data-comment-form="${escapeHtml(id)}">
                <input type="text" name="body" placeholder="Tulis komentar..." required />
                <button type="submit" class="btn-primary">Kirim</button>
              </form>
            `
            : `<p class="comment-note">Masuk untuk menulis komentar.</p>`
        }
      </div>
    </article>
  `;
}

function renderFeed() {
  if (!els.newsFeed) return;

  const validItems = (Array.isArray(state.news) ? state.news : []).filter((n) => n && n.id);
  const filtered =
    state.category === 'Semua'
      ? validItems
      : validItems.filter((n) => (n.category || 'Nasional') === state.category);

  if (!filtered.length) {
    setFeedMessage('<p class="muted">Belum ada berita pada kategori ini.</p>');
    return;
  }

  els.newsFeed.innerHTML = filtered.map(renderNewsCard).join('');

  for (const item of filtered) {
    const id = String(item.id);
    const slot = els.newsFeed.querySelector(`[data-media-slot="${safeCssEscape(id)}"]`);
    if (slot && hasMedia(item)) {
      void (async () => {
        try {
          await renderMediaIntoSlot({
            slot,
            url: item.media_url,
            sourceType: item.source_type,
          });
        } catch (err) {
          console.warn('Render media gagal:', err);
        }
      })();
    }
    void loadComments(id);
  }
}

async function loadFeed() {
  if (!state.supabase) {
    setFeedMessage('<p class="muted">Klien Supabase belum siap.</p>');
    return;
  }

  setFeedMessage('<p class="muted">Memuat edisi berita...</p>');

  let query = state.supabase
    .from('news')
    .select('*')
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (!isStaff(state.profile)) {
    query = query.eq('status', 'published');
  }

  try {
    const { data, error } = await withTimeout(
      query.then((res) => res),
      10000,
      'Memuat berita'
    );
    if (error) {
      setFeedMessage(`<p class="muted">Gagal memuat berita: ${escapeHtml(error.message)}</p>`);
      return;
    }

    state.news = Array.isArray(data) ? data : [];
    renderFeed();
  } catch (err) {
    setFeedMessage(
      `<p class="muted">Gagal memuat berita: ${escapeHtml(err?.message || String(err))}</p>`
    );
  }
}

async function insertNewsWithFallback(payload) {
  let res = await state.supabase.from('news').insert(payload).select('*').maybeSingle();
  if (!res.error) return res;

  const msg = String(res.error.message || '');
  const next = { ...payload };
  let changed = false;

  if (/author_name/i.test(msg) && 'author_name' in next) {
    delete next.author_name;
    changed = true;
  }
  if (/updated_by/i.test(msg) && 'updated_by' in next) {
    delete next.updated_by;
    changed = true;
  }
  if (/media_url/i.test(msg) && next.media_url === null) {
    next.media_url = '';
    changed = true;
  }
  if (/source_type/i.test(msg) && next.source_type === 'none') {
    next.source_type = 'mp4';
    changed = true;
  }

  if (changed) {
    res = await state.supabase.from('news').insert(next).select('*').maybeSingle();
  }
  return res;
}

function normalizeNewsPayload(values, existing = null) {
  const cleanUrl = String(values.media_url || '').trim();
  const detected = cleanUrl ? detectMediaSource(cleanUrl) : { source_type: 'none' };
  const status = values.status || existing?.status || 'published';
  const isPublished = status === 'published';

  return {
    title: String(values.title || '').trim(),
    category: values.category || existing?.category || 'Nasional',
    body: String(values.body || '').trim(),
    media_url: cleanUrl || null,
    source_type: cleanUrl ? (values.source_type || detected.source_type || 'mp4') : 'none',
    is_pinned: Boolean(values.is_pinned),
    status,
    published_at: isPublished
      ? existing?.published_at || new Date().toISOString()
      : existing?.published_at || null,
    author_name:
      String(values.author_name || '').trim() ||
      existing?.author_name ||
      state.profile?.full_name ||
      'Redaksi',
    author_id: existing?.author_id || state.session?.user?.id || null,
    updated_at: new Date().toISOString(),
    updated_by: state.session?.user?.id || null,
  };
}

function handleOpenCreateModal() {
  if (!isStaff(state.profile)) return;
  setDrawerOpen(false);
  setDropdownOpen(false);

  openEditorModal({
    mode: 'create',
    categories: CATEGORIES.filter((c) => c !== 'Semua'),
    initialValues: {
      title: '',
      category: state.category === 'Semua' ? 'Nasional' : state.category,
      body: '',
      media_url: '',
      source_type: 'none',
      status: 'published',
      is_pinned: false,
    },
    onSubmit: async (values) => {
      const payload = normalizeNewsPayload(values);
      const { error } = await insertNewsWithFallback(payload);
      if (error) {
        alert(`Gagal menambah berita: ${error.message}`);
        return;
      }
      closeEditorModal();
      await loadFeed();
    },
  });
}

function handleOpenEditModal(newsId, focusMedia = false) {
  if (!isStaff(state.profile)) return;
  const item = state.news.find((n) => String(n.id) === String(newsId));
  if (!item) return;

  setDrawerOpen(false);
  setDropdownOpen(false);

  openEditorModal({
    mode: focusMedia ? 'edit-media' : 'edit',
    categories: CATEGORIES.filter((c) => c !== 'Semua'),
    initialValues: item,
    onSubmit: async (values) => {
      const payload = normalizeNewsPayload(values, item);
      const { error } = await state.supabase
        .from('news')
        .update(payload)
        .eq('id', item.id);
      if (error) {
        alert(`Gagal memperbarui berita: ${error.message}`);
        return;
      }
      closeEditorModal();
      await loadFeed();
    },
  });
}

async function handleDeleteNews(newsId) {
  if (!isStaff(state.profile)) return;
  if (!confirm('Hapus berita ini?')) return;

  const { error } = await state.supabase.from('news').delete().eq('id', newsId);
  if (error) {
    alert(`Gagal menghapus berita: ${error.message}`);
    return;
  }
  await loadFeed();
}

function bindEvents() {
  els.btnOpenDrawer?.addEventListener('click', () => setDrawerOpen(true));
  els.btnCloseDrawer?.addEventListener('click', () => setDrawerOpen(false));
  els.drawerBackdrop?.addEventListener('click', () => setDrawerOpen(false));
  els.editorBackdrop?.addEventListener('click', () => closeEditorModal());

  els.btnAddNews?.addEventListener('click', handleOpenCreateModal);

  els.drawerNav?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    state.category = btn.dataset.category;
    renderDrawerNav();
    setDrawerOpen(false);
    renderFeed();
  });

  els.accountTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    setDropdownOpen(!state.dropdownOpen);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.account-wrap')) {
      setDropdownOpen(false);
    }
  });

  els.accountDropdown?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-auth-action]');
    if (!btn) return;
    const action = btn.dataset.authAction;
    setDropdownOpen(false);

    if (action === 'signin') {
      await state.supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
    } else if (action === 'signout') {
      await state.supabase.auth.signOut();
    } else if (action === 'profile') {
      els.profileSection?.classList.toggle('hidden');
    } else if (action === 'admin') {
      els.adminSection?.classList.toggle('hidden');
      if (!els.adminSection?.classList.contains('hidden')) {
        await renderAdminSection({ supabase: state.supabase, container: els.adminSection });
      }
    }
  });

  els.newsFeed?.addEventListener('click', async (e) => {
    const newsBtn = e.target.closest('[data-action]');
    if (newsBtn) {
      const { action, id } = newsBtn.dataset;
      if (action === 'edit-news') handleOpenEditModal(id, false);
      if (action === 'edit-media') handleOpenEditModal(id, true);
      if (action === 'delete-news') await handleDeleteNews(id);
      return;
    }

    const commentBtn = e.target.closest('[data-c-action]');
    if (!commentBtn) return;

    const { cAction, cid, newsId } = commentBtn.dataset;
    const list = state.commentsByNews.get(newsId)?.items || [];
    const target = list.find((c) => String(c.id) === String(cid));

    if (cAction === 'toggle-hide') {
      const currentStatus = commentBtn.dataset.status || target?.status || 'approved';
      const nextStatus = currentStatus === 'hidden' ? 'approved' : 'hidden';
      const { error } = await setCommentStatus({
        supabase: state.supabase,
        commentId: cid,
        status: nextStatus,
      });
      if (error) return alert(`Gagal mengubah status komentar: ${error.message}`);
      await loadComments(newsId);
    } else if (cAction === 'edit') {
      const nextBody = prompt('Edit komentar:', target?.body || '');
      if (nextBody === null) return;
      const { error } = await updateSimpleComment({
        supabase: state.supabase,
        commentId: cid,
        body: nextBody.trim(),
        status: target?.status || 'approved',
      });
      if (error) return alert(`Gagal mengedit komentar: ${error.message}`);
      await loadComments(newsId);
    } else if (cAction === 'delete') {
      if (!confirm('Hapus komentar ini?')) return;
      const { error } = await deleteSimpleComment({
        supabase: state.supabase,
        commentId: cid,
      });
      if (error) return alert(`Gagal menghapus komentar: ${error.message}`);
      await loadComments(newsId);
    }
  });

  els.newsFeed?.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-comment-form]');
    if (!form) return;
    e.preventDefault();

    const newsId = form.dataset.commentForm;
    const input = form.querySelector('input[name="body"]');
    const body = String(input?.value || '').trim();
    if (!body) return;

    const { error } = await postSimpleComment({
      supabase: state.supabase,
      newsId,
      profile: state.profile,
      authorName: state.profile?.full_name || state.session?.user?.email || '',
      body,
    });

    if (error) {
      alert(`Gagal mengirim komentar: ${error.message}`);
      return;
    }

    input.value = '';
    await loadComments(newsId);
  });
}

async function initApp() {
  renderDrawerNav();
  bindEvents();
  setFeedMessage('<p class="muted">Memuat edisi berita...</p>');

  try {
    state.supabase = await withTimeout(getSupabaseClient(), 7000, 'Supabase client');
  } catch (err) {
    setFeedMessage(
      `<p class="muted">Gagal inisialisasi Supabase: ${escapeHtml(err?.message || String(err))}</p>`
    );
    return;
  }

  try {
    initAdminPanel({
      supabase: state.supabase,
      container: els.adminSection,
      onUpdated: loadFeed,
    });
  } catch (err) {
    console.warn('initAdminPanel gagal:', err);
  }

  try {
    const authRes = await withTimeout(
      state.supabase.auth.getSession().then((res) => res),
      7000,
      'Auth session'
    );
    state.session = authRes?.data?.session || null;
  } catch (err) {
    console.warn('getSession gagal:', err);
    state.session = null;
  }

  await loadProfile();
  await loadFeed();

  state.supabase.auth.onAuthStateChange(async (_event, nextSession) => {
    state.session = nextSession;
    await loadProfile();
    await loadFeed();
  });
}

function buildMediaPreviewFallback(url = '') {
  const clean = String(url || '').trim();
  if (!clean) return '<p class="preview-meta">Tanpa media</p>';
  const src = detectMediaSource(clean)?.source_type || 'link';
  return `<div class="preview-meta">Sumber: ${escapeHtml(src)} — ${escapeHtml(clean)}</div>`;
}

window.__mediaPreviewHelper = {
  detectMediaSource,
  buildMediaPreviewHtml: buildMediaPreviewFallback,
};

void (async () => {
  try {
    await initApp();
  } catch (err) {
    console.error('initApp gagal:', err);
    setFeedMessage(
      `<p class="muted">Gagal memuat aplikasi: ${escapeHtml(err?.message || String(err))}</p>`
    );
  }
})();
