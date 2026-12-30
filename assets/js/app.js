import { renderMediaPlayer } from './media-renderer.js';
import { detectMediaSource, resolveMediaSource, renderMediaPreview } from './media-editor.js';
import {
  isStaffProfile,
  canManageNewsProfile,
  fetchSimpleComments,
  postSimpleComment,
  setCommentStatus,
  updateSimpleComment,
  deleteSimpleComment,
} from './comments-simple.js';

const state = {
  category: 'Semua',
  categories: ['Umum', 'Liputan', 'Singkat', 'Arsip'],
  commentsEnabled: true,
  profile: null,
  newsById: new Map(),
  commentsById: new Map(),
  modalContext: null,
  previewAbort: null,
  lastResolvedMedia: null,
};

const el = {
  btnAddNews: document.getElementById('btnAddNews'),
  btnDrawerToggle: document.getElementById('btnDrawerToggle'),
  btnDrawerClose: document.getElementById('btnDrawerClose'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  sideDrawer: document.getElementById('sideDrawer'),
  drawerCategories: document.getElementById('drawerCategories'),
  drawerAdminSection: document.getElementById('drawerAdminSection'),
  btnDrawerAdmin: document.getElementById('btnDrawerAdmin'),

  btnAccountToggle: document.getElementById('btnAccountToggle'),
  accountDropdown: document.getElementById('accountDropdown'),
  accountIconLogin: document.getElementById('accountIconLogin'),
  accountAvatarWrap: document.getElementById('accountAvatarWrap'),
  accountAvatarImg: document.getElementById('accountAvatarImg'),
  accountAvatarFallback: document.getElementById('accountAvatarFallback'),
  accountRoleBadge: document.getElementById('accountRoleBadge'),
  accountName: document.getElementById('accountName'),
  accountSub: document.getElementById('accountSub'),
  accountGuestNote: document.getElementById('accountGuestNote'),
  menuActionLogin: document.getElementById('menuActionLogin'),
  menuActionProfile: document.getElementById('menuActionProfile'),
  menuActionAdmin: document.getElementById('menuActionAdmin'),
  menuActionLogout: document.getElementById('menuActionLogout'),

  profileModal: document.getElementById('profileModal'),
  profileContent: document.getElementById('profileContent'),
  btnCloseProfile: document.getElementById('btnCloseProfile'),
  adminPanel: document.getElementById('adminPanel'),
  newsFeed: document.getElementById('newsFeed'),

  editorBackdrop: document.getElementById('editorBackdrop'),
  editorModal: document.getElementById('editorModal'),
  editorModalTitle: document.getElementById('editorModalTitle'),
  editorModalForm: document.getElementById('editorModalForm'),
  editorModalFields: document.getElementById('editorModalFields'),
  btnCloseEditorModal: document.getElementById('btnCloseEditorModal'),
  btnCancelEditorModal: document.getElementById('btnCancelEditorModal'),
  btnSubmitEditorModal: document.getElementById('btnSubmitEditorModal'),
};

let supabase = null;
let signInWithGoogle = async () => {};
let signOut = async () => {};
let getSessionAndProfile = async () => ({ profile: null });
let adminController = { refreshAdmin: async () => {} };

const EDIT_PENCIL_SVG = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"></path>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
  </svg>
`;

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function withTimeout(promise, ms = 10000, label = 'permintaan') {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout memuat ${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function setDrawerOpen(open) {
  el.sideDrawer?.classList.toggle('open', open);
  el.drawerBackdrop?.classList.toggle('hidden', !open);
  el.btnDrawerToggle?.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('drawer-open', open);
}

function setAccountMenuOpen(open) {
  el.accountDropdown?.classList.toggle('hidden', !open);
  el.btnAccountToggle?.setAttribute('aria-expanded', String(open));
}

function closeEditorModal() {
  state.previewAbort?.abort();
  state.previewAbort = null;
  state.lastResolvedMedia = null;
  state.modalContext = null;
  el.editorModal?.classList.add('hidden');
  el.editorBackdrop?.classList.add('hidden');
  if (el.editorModalFields) el.editorModalFields.innerHTML = '';
}

async function updateMediaEditorPreview(input, preview, preferredType = '') {
  state.previewAbort?.abort();
  const controller = new AbortController();
  state.previewAbort = controller;

  const instant = detectMediaSource(input.value, preferredType);
  state.lastResolvedMedia = instant;
  renderMediaPreview(preview, instant, escapeHtml);

  if (!instant.url || instant.kind === 'empty') return;

  if (instant.source_type === 'tiktok' && !instant.videoId) {
    preview.insertAdjacentHTML(
      'beforeend',
      `<div class="preview-meta"><span>Mengambil pratinjau TikTok...</span></div>`
    );
    const resolved = await resolveMediaSource(input.value, controller.signal, preferredType);
    if (controller.signal.aborted) return;
    state.lastResolvedMedia = resolved;
    renderMediaPreview(preview, resolved, escapeHtml);
  }
}

function openEditorModal(context) {
  if (!canManageNewsProfile(state.profile)) return;
  if (context.mode === 'comment' && !isStaffProfile(state.profile)) return;

  state.modalContext = context;
  state.lastResolvedMedia = null;

  if (context.mode === 'create-news') {
    const catList = state.categories.length ? state.categories : ['Umum', 'Liputan', 'Singkat', 'Arsip'];
    el.editorModalTitle.textContent = 'Tambah Berita';
    el.btnSubmitEditorModal.textContent = 'Publikasikan';
    el.editorModalFields.innerHTML = `
      <label>
        Judul
        <input name="title" type="text" placeholder="Judul berita..." required />
      </label>
      <label>
        Kategori
        <select name="category">
          ${catList.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
        </select>
      </label>
      <label>
        Status
        <select name="status">
          <option value="published" selected>published</option>
          <option value="draft">draft</option>
        </select>
      </label>
      <label>
        Link atau Teks Share Video (YouTube, Drive, TikTok, IG, FB, MP4)
        <textarea id="mediaLinkInput" name="media_url" rows="2" placeholder="https://..." required></textarea>
      </label>
      <div id="mediaLivePreview" class="preview-box"></div>
      <label class="modal-check">
        <input name="is_pinned" type="checkbox" />
        Sematkan sebagai berita UTAMA
      </label>
      <label>
        Narasi
        <textarea name="narration" rows="6" placeholder="Tulis narasi berita..." required></textarea>
      </label>
    `;
    const input = document.getElementById('mediaLinkInput');
    const preview = document.getElementById('mediaLivePreview');
    let debounceTimer = null;
    renderMediaPreview(preview, detectMediaSource(''), escapeHtml);
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => updateMediaEditorPreview(input, preview, ''), 260);
    });
  } else if (context.mode === 'media') {
    const item = state.newsById.get(context.id);
    if (!item) return;
    el.editorModalTitle.textContent = 'Edit Video';
    el.btnSubmitEditorModal.textContent = 'Save';
    el.editorModalFields.innerHTML = `
      <label>
        Paste Link atau Teks Share Video (YouTube, Drive, TikTok, IG, FB, MP4)
        <textarea id="mediaLinkInput" name="media_url" rows="2" placeholder="https://..." required>${escapeHtml(item.media_url || '')}</textarea>
      </label>
      <div id="mediaLivePreview" class="preview-box"></div>
    `;
    const input = document.getElementById('mediaLinkInput');
    const preview = document.getElementById('mediaLivePreview');
    let debounceTimer = null;
    updateMediaEditorPreview(input, preview, item.source_type || '');
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => updateMediaEditorPreview(input, preview, item.source_type || ''), 260);
    });
  } else if (context.mode === 'narration') {
    const item = state.newsById.get(context.id);
    if (!item) return;
    const catList = state.categories.includes(item.category)
      ? state.categories
      : [item.category, ...state.categories].filter(Boolean);
    el.editorModalTitle.textContent = 'Edit Judul & Narasi Berita';
    el.btnSubmitEditorModal.textContent = 'Save';
    el.editorModalFields.innerHTML = `
      <label>
        Judul
        <input name="title" type="text" value="${escapeHtml(item.title || '')}" required />
      </label>
      <label>
        Kategori
        <select name="category">
          ${catList
            .map(
              (c) =>
                `<option value="${escapeHtml(c)}" ${item.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
            )
            .join('')}
        </select>
      </label>
      <label>
        Status
        <select name="status">
          <option value="published" ${item.status === 'published' ? 'selected' : ''}>published</option>
          <option value="draft" ${item.status === 'draft' ? 'selected' : ''}>draft</option>
        </select>
      </label>
      <label class="modal-check">
        <input name="is_pinned" type="checkbox" ${item.is_pinned ? 'checked' : ''} />
        Sematkan sebagai berita UTAMA
      </label>
      <label>
        Narasi
        <textarea name="narration" rows="7" required>${escapeHtml(item.narration || '')}</textarea>
      </label>
    `;
  } else if (context.mode === 'comment') {
    const comment = state.commentsById.get(context.id);
    if (!comment) return;
    el.editorModalTitle.textContent = 'Edit Komentar';
    el.btnSubmitEditorModal.textContent = 'Save';
    el.editorModalFields.innerHTML = `
      <label>
        Status Komentar
        <select name="status">
          <option value="approved" ${comment.status === 'approved' ? 'selected' : ''}>approved</option>
          <option value="hidden" ${comment.status === 'hidden' ? 'selected' : ''}>hidden</option>
        </select>
      </label>
      <label>
        Isi Komentar
        <textarea name="body" rows="4" required>${escapeHtml(comment.body || '')}</textarea>
      </label>
    `;
  }

  setAccountMenuOpen(false);
  setDrawerOpen(false);
  el.editorBackdrop?.classList.remove('hidden');
  el.editorModal?.classList.remove('hidden');
}

function getInitials(profile) {
  const src = (profile?.full_name || profile?.email || 'U').trim();
  const parts = src.split(/\s+/);
  return parts.length > 1
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : src.slice(0, 2).toUpperCase();
}

function renderDrawerCategories() {
  if (!el.drawerCategories) return;
  el.drawerCategories.innerHTML = ['Semua', ...state.categories]
    .map(
      (cat) =>
        `<button type="button" class="drawer-link ${state.category === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
    )
    .join('');
}

async function loadSettings() {
  if (!supabase) {
    renderDrawerCategories();
    return;
  }
  try {
    const { data, error } = await withTimeout(
      supabase.from('site_settings').select('key, value'),
      8000,
      'pengaturan'
    );
    if (!error) {
      for (const row of data || []) {
        if (row.key === 'categories' && Array.isArray(row.value)) state.categories = row.value;
        if (row.key === 'comments_enabled') state.commentsEnabled = Boolean(row.value);
      }
    }
  } catch (err) {
    console.warn('Error site_settings:', err);
  }
  renderDrawerCategories();
}

async function syncAuthUI() {
  if (!supabase) {
    state.profile = null;
    el.btnAddNews?.classList.add('hidden');
    return;
  }

  let session = null;
  let profile = null;

  try {
    const { data } = await withTimeout(supabase.auth.getSession(), 8000, 'sesi');
    session = data?.session ?? null;
  } catch (err) {
    console.warn('Gagal mengambil session:', err);
  }

  try {
    const res = await withTimeout(getSessionAndProfile(), 8000, 'profil');
    profile = res?.profile ?? null;
  } catch (err) {
    console.warn('Gagal mengambil profile:', err);
  }

  const user = session?.user ?? null;
  const effectiveProfile =
    profile ||
    (user
      ? {
          id: user.id,
          email: user.email,
          full_name: user.user_metadata?.full_name || user.user_metadata?.name || user.email,
          avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
          role: 'viewer',
          is_banned: false,
        }
      : null);

  state.profile = effectiveProfile;
  const loggedIn = Boolean(user || profile);
  const isStaff = isStaffProfile(effectiveProfile);
  const canNews = canManageNewsProfile(effectiveProfile);

  el.btnAddNews?.classList.toggle('hidden', !canNews);
  el.accountIconLogin?.classList.toggle('hidden', loggedIn);
  el.accountAvatarWrap?.classList.toggle('hidden', !loggedIn);
  el.accountRoleBadge?.classList.toggle('hidden', !isStaff);
  el.accountGuestNote?.classList.toggle('hidden', loggedIn);

  if (el.menuActionLogin) el.menuActionLogin.classList.toggle('hidden', loggedIn);
  if (el.menuActionProfile) el.menuActionProfile.disabled = !loggedIn;
  if (el.menuActionAdmin) el.menuActionAdmin.classList.toggle('hidden', !isStaff);
  if (el.menuActionLogout) el.menuActionLogout.classList.toggle('hidden', !loggedIn);
  if (el.drawerAdminSection) el.drawerAdminSection.classList.toggle('hidden', !isStaff);

  if (loggedIn && effectiveProfile) {
    const displayName = effectiveProfile.full_name || effectiveProfile.email || 'Pengguna';
    const roleLabel = effectiveProfile.role || 'viewer';
    if (el.accountName) el.accountName.textContent = displayName;
    if (el.accountSub) el.accountSub.textContent = `${effectiveProfile.email || ''} • ${roleLabel}`;
    if (el.accountAvatarFallback) el.accountAvatarFallback.textContent = getInitials(effectiveProfile);

    if (effectiveProfile.avatar_url && el.accountAvatarImg) {
      el.accountAvatarImg.src = effectiveProfile.avatar_url;
      el.accountAvatarImg.alt = displayName;
      el.accountAvatarImg.classList.remove('hidden');
      el.accountAvatarFallback?.classList.add('hidden');
    } else {
      el.accountAvatarImg?.classList.add('hidden');
      el.accountAvatarFallback?.classList.remove('hidden');
    }

    if (el.profileContent) {
      el.profileContent.innerHTML = `
        <div><strong>Email:</strong> ${escapeHtml(effectiveProfile.email || '-')}</div>
        <div><strong>Peran:</strong> ${escapeHtml(roleLabel)}</div>
        <form id="profileNameForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <label style="flex:1;min-width:200px;">
            Nama Tampilan
            <input name="full_name" type="text" value="${escapeHtml(effectiveProfile.full_name || '')}" maxlength="80" required />
          </label>
          <button type="submit" class="btn-primary" style="align-self:flex-end;">Simpan</button>
        </form>
        <p id="profileSaveMsg" class="comment-note" style="margin-top:6px;"></p>
      `;
    }
  } else {
    if (el.accountName) el.accountName.textContent = 'Tamu';
    if (el.accountSub) el.accountSub.textContent = 'Belum masuk';
    el.accountAvatarImg?.classList.add('hidden');
    el.accountAvatarFallback?.classList.remove('hidden');
    el.profileModal?.classList.add('hidden');
    if (el.profileContent) el.profileContent.textContent = 'Silakan masuk untuk melihat profil.';
  }

  if (!isStaff) {
    el.adminPanel?.classList.add('hidden');
    if (state.modalContext?.mode === 'comment') closeEditorModal();
  } else if (el.adminPanel && !el.adminPanel.classList.contains('hidden')) {
    await adminController.refreshAdmin();
  }
}

function renderFeedError(message) {
  if (!el.newsFeed) return;
  el.newsFeed.innerHTML = `
    <div class="skeleton-card">
      <p class="muted">Gagal memuat berita: ${escapeHtml(message)}</p>
      <div style="margin-top:10px;">
        <button type="button" class="btn-subtle" data-retry-feed>Coba Lagi</button>
      </div>
    </div>
  `;
}

async function loadFeed() {
  if (!el.newsFeed) return;
  if (!supabase) {
    renderFeedError('Klien Supabase belum termuat (cek ./assets/js/supabase-client.js).');
    return;
  }

  const canNews = canManageNewsProfile(state.profile);

  const runQuery = async (orderCol) => {
    let q = supabase
      .from('news')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order(orderCol, { ascending: false, nullsFirst: false });

    if (!canNews) q = q.eq('status', 'published');
    if (state.category !== 'Semua') q = q.eq('category', state.category);
    return withTimeout(q, 12000, 'berita');
  };

  let { data: items, error } = await runQuery('published_at');
  if (error && /published_at/i.test(error.message || '')) {
    ({ data: items, error } = await runQuery('created_at'));
  }

  if (error) {
    renderFeedError(error.message);
    return;
  }

  if (!items?.length) {
    el.newsFeed.innerHTML = `
      <div class="skeleton-card">
        <p class="muted">Belum ada berita untuk kategori ini.</p>
      </div>
    `;
    return;
  }

  state.newsById.clear();
  el.newsFeed.innerHTML = '';

  const canComment = state.commentsEnabled && state.profile && !state.profile.is_banned;

  for (const item of items) {
    state.newsById.set(item.id, item);

    const article = document.createElement('article');
    article.className = 'news-card';
    article.innerHTML = `
      <div class="media-section">
        <div class="player-slot"></div>
        ${
          canNews
            ? `<button type="button" class="section-edit-btn" data-open-editor="media" data-id="${escapeHtml(item.id)}" title="Edit video" aria-label="Edit video">${EDIT_PENCIL_SVG}</button>`
            : ''
        }
      </div>

      <div class="card-topbar">
        <div class="meta">
          ${item.is_pinned ? '<span class="badge-pin">UTAMA</span>' : ''}
          ${canNews && item.status !== 'published' ? `<span class="badge-pin">${escapeHtml(item.status)}</span>` : ''}
          <span>${escapeHtml(item.category || 'Umum')}</span>
          <span>•</span>
          <span>${escapeHtml(String(item.source_type || 'mp4').toUpperCase())}</span>
        </div>
        ${
          canNews
            ? `<button type="button" class="btn-subtle" data-action="delete-news" data-id="${escapeHtml(item.id)}">Hapus</button>`
            : ''
        }
      </div>

      <div class="narration-section">
        ${
          canNews
            ? `<button type="button" class="section-edit-btn" data-open-editor="narration" data-id="${escapeHtml(item.id)}" title="Edit judul &amp; narasi" aria-label="Edit judul &amp; narasi">${EDIT_PENCIL_SVG}</button>`
            : ''
        }
        <h2>${escapeHtml(item.title || '')}</h2>
        <div class="narration">${escapeHtml(item.narration || '')}</div>
      </div>

      <div class="comments-box" data-news-id="${escapeHtml(item.id)}">
        <strong>Komentar</strong>
        <div class="comments-list">Memuat komentar...</div>
        ${
          canComment
            ? `<form class="comment-form">
                 <input name="body" placeholder="Tulis komentar..." required />
                 <button type="submit" class="btn-primary">Kirim</button>
               </form>`
            : `<p class="comment-note">${
                state.commentsEnabled ? 'Login Google untuk mengirim komentar.' : 'Komentar sedang ditutup.'
              }</p>`
        }
      </div>
    `;
    el.newsFeed.appendChild(article);

    const playerSlot = article.querySelector('.player-slot');
    if (playerSlot) renderMediaPlayer(playerSlot, item);

    const commentsList = article.querySelector('.comments-list');
    if (commentsList) loadCommentsForNews(item.id, commentsList);
  }
}

async function loadCommentsForNews(newsId, targetEl) {
  if (!supabase) return;

  try {
    const { items, html } = await withTimeout(
      fetchSimpleComments({
        supabase,
        newsId,
        profile: state.profile,
        escapeHtml,
      }),
      8000,
      'komentar'
    );

    for (const c of items) {
      state.commentsById.set(c.id, { ...c, news_id: c.news_id || newsId });
    }
    targetEl.innerHTML = html;
  } catch (err) {
    console.warn('loadCommentsForNews error:', err);
    targetEl.innerHTML = `<p class="comment-note">Komentar belum dapat dimuat.</p>`;
  }
}

el.btnAddNews?.addEventListener('click', () => openEditorModal({ mode: 'create-news' }));

el.btnDrawerToggle?.addEventListener('click', () => {
  setAccountMenuOpen(false);
  setDrawerOpen(true);
});
el.btnDrawerClose?.addEventListener('click', () => setDrawerOpen(false));
el.drawerBackdrop?.addEventListener('click', () => setDrawerOpen(false));

el.drawerCategories?.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-cat]');
  if (!btn) return;
  state.category = btn.dataset.cat;
  renderDrawerCategories();
  setDrawerOpen(false);
  await loadFeed();
});

el.btnDrawerAdmin?.addEventListener('click', async () => {
  setDrawerOpen(false);
  el.profileModal?.classList.add('hidden');
  el.adminPanel?.classList.remove('hidden');
  await adminController.refreshAdmin();
});

el.btnAccountToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  setDrawerOpen(false);
  setAccountMenuOpen(el.accountDropdown?.classList.contains('hidden'));
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.account-wrap')) setAccountMenuOpen(false);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    setDrawerOpen(false);
    setAccountMenuOpen(false);
    closeEditorModal();
  }
});

el.btnCloseEditorModal?.addEventListener('click', closeEditorModal);
el.btnCancelEditorModal?.addEventListener('click', closeEditorModal);
el.editorBackdrop?.addEventListener('click', closeEditorModal);

el.menuActionLogin?.addEventListener('click', () => {
  setAccountMenuOpen(false);
  signInWithGoogle(`${window.location.origin}/`);
});

el.menuActionProfile?.addEventListener('click', () => {
  if (!state.profile) return;
  setAccountMenuOpen(false);
  el.adminPanel?.classList.add('hidden');
  el.profileModal?.classList.toggle('hidden');
});

el.btnCloseProfile?.addEventListener('click', () => el.profileModal?.classList.add('hidden'));

el.profileModal?.addEventListener('submit', async (e) => {
  const form = e.target.closest('#profileNameForm');
  if (!form || !supabase || !state.profile?.id) return;
  e.preventDefault();

  const fullName = String(form.elements.full_name?.value || '').trim();
  const msgEl = form.querySelector('#profileSaveMsg');
  const submitBtn = form.querySelector('button[type="submit"]');

  if (!fullName) {
    if (msgEl) msgEl.textContent = 'Nama tampilan wajib diisi.';
    return;
  }

  if (submitBtn) submitBtn.disabled = true;
  if (msgEl) msgEl.textContent = 'Menyimpan profil...';

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: fullName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', state.profile.id);

  if (submitBtn) submitBtn.disabled = false;

  if (error) {
    if (msgEl) msgEl.textContent = `Gagal menyimpan: ${error.message}`;
    return;
  }

  state.profile = { ...state.profile, full_name: fullName };
  await syncAuthUI();
  const updatedMsg = el.profileModal?.querySelector('#profileSaveMsg');
  if (updatedMsg) updatedMsg.textContent = 'Profil tersimpan.';
});

el.menuActionAdmin?.addEventListener('click', async () => {
  setAccountMenuOpen(false);
  el.profileModal?.classList.add('hidden');
  el.adminPanel?.classList.toggle('hidden');
  if (el.adminPanel && !el.adminPanel.classList.contains('hidden')) {
    await adminController.refreshAdmin();
  }
});

el.menuActionLogout?.addEventListener('click', async () => {
  setAccountMenuOpen(false);
  await signOut();
  await syncAuthUI();
  await loadFeed();
});

el.accountAvatarImg?.addEventListener('error', () => {
  el.accountAvatarImg.classList.add('hidden');
  el.accountAvatarFallback?.classList.remove('hidden');
});

el.newsFeed?.addEventListener('click', async (e) => {
  if (e.target.closest('[data-retry-feed]')) {
    el.newsFeed.innerHTML = `<div class="skeleton-card">Memuat edisi berita...</div>`;
    await initApp();
    return;
  }

  if (!supabase) return;
  const isStaff = isStaffProfile(state.profile);
  const canNews = canManageNewsProfile(state.profile);

  const openBtn = e.target.closest('[data-open-editor]');
  if (openBtn) {
    if (!canNews) return;
    e.preventDefault();
    e.stopPropagation();
    openEditorModal({ mode: openBtn.dataset.openEditor, id: openBtn.dataset.id });
    return;
  }

  const delNewsBtn = e.target.closest('[data-action="delete-news"]');
  if (delNewsBtn) {
    if (!canNews) return;
    if (!confirm('Hapus berita ini secara permanen?')) return;
    const { error } = await supabase.from('news').delete().eq('id', delNewsBtn.dataset.id);
    if (error) return alert(`Gagal hapus berita: ${error.message}`);
    await loadFeed();
    return;
  }

  const cBtn = e.target.closest('[data-c-action]');
  if (cBtn) {
    if (!isStaff) return;
    const cid = cBtn.dataset.cid;
    const newsId = cBtn.dataset.newsId;
    const action = cBtn.dataset.cAction;

    if (action === 'edit') {
      openEditorModal({ mode: 'comment', id: cid, newsId });
      return;
    }

    if (action === 'toggle-hide') {
      const nextStatus = cBtn.dataset.status === 'hidden' ? 'approved' : 'hidden';
      const { error } = await setCommentStatus({
        supabase,
        commentId: cid,
        profile: state.profile,
        status: nextStatus,
      });
      if (error) return alert(`Gagal mengubah status komentar: ${error.message}`);
    } else if (action === 'delete') {
      if (!confirm('Hapus komentar ini?')) return;
      const { error } = await deleteSimpleComment({
        supabase,
        commentId: cid,
        profile: state.profile,
      });
      if (error) return alert(`Gagal hapus komentar: ${error.message}`);
      state.commentsById.delete(cid);
    }

    const box = el.newsFeed.querySelector(`.comments-box[data-news-id="${CSS.escape(newsId)}"]`);
    const listEl = box?.querySelector('.comments-list');
    if (listEl) await loadCommentsForNews(newsId, listEl);
  }
});

el.editorModalForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.modalContext || !supabase) return;

  const ctx = state.modalContext;
  const fd = new FormData(el.editorModalForm);

  if (ctx.mode === 'comment') {
    if (!isStaffProfile(state.profile)) return;
    const cached = state.commentsById.get(ctx.id);
    const { error } = await updateSimpleComment({
      supabase,
      commentId: ctx.id,
      profile: state.profile,
      body: String(fd.get('body') || ''),
      status: String(fd.get('status') || cached?.status || 'approved'),
    });
    if (error) return alert(`Gagal save komentar: ${error.message}`);

    const targetNewsId = ctx.newsId || cached?.news_id;
    closeEditorModal();

    if (targetNewsId) {
      const box = el.newsFeed.querySelector(`.comments-box[data-news-id="${CSS.escape(targetNewsId)}"]`);
      const listEl = box?.querySelector('.comments-list');
      if (listEl) await loadCommentsForNews(targetNewsId, listEl);
    }
    return;
  }

  if (!canManageNewsProfile(state.profile)) return;

  if (ctx.mode === 'create-news') {
    const rawInput = String(fd.get('media_url') || '').trim();
    const detected =
      state.lastResolvedMedia?.url && rawInput.includes(state.lastResolvedMedia.url)
        ? state.lastResolvedMedia
        : await resolveMediaSource(rawInput, null, '');
    const status = String(fd.get('status') || 'published');
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from('news').insert({
      title: String(fd.get('title') || '').trim(),
      category: String(fd.get('category') || 'Umum'),
      status,
      is_pinned: fd.get('is_pinned') === 'on',
      source_type: detected.source_type,
      media_url: detected.url || rawInput,
      narration: String(fd.get('narration') || ''),
      published_at: status === 'published' ? nowIso : null,
      created_at: nowIso,
      updated_at: nowIso,
      updated_by: state.profile.id,
    });
    if (error) return alert(`Gagal menambah berita: ${error.message}`);
    closeEditorModal();
    await loadFeed();
    return;
  }

  if (ctx.mode === 'media') {
    const currentItem = state.newsById.get(ctx.id);
    const rawInput = String(fd.get('media_url') || '').trim();
    const detected =
      state.lastResolvedMedia?.url && rawInput.includes(state.lastResolvedMedia.url)
        ? state.lastResolvedMedia
        : await resolveMediaSource(rawInput, null, currentItem?.source_type || '');
    const cleanUrl = detected.url || rawInput;

    const { data: updated, error } = await supabase
      .from('news')
      .update({
        source_type: detected.source_type,
        media_url: cleanUrl,
        updated_at: new Date().toISOString(),
        updated_by: state.profile.id,
      })
      .eq('id', ctx.id)
      .select('id, source_type, media_url')
      .maybeSingle();

    if (error) return alert(`Gagal save video: ${error.message}`);
    if (!updated) {
      return alert('Update tidak tersimpan (cek policy RLS UPDATE pada tabel news).');
    }

    closeEditorModal();
    await loadFeed();
    return;
  }

  if (ctx.mode === 'narration') {
    const { error } = await supabase
      .from('news')
      .update({
        title: String(fd.get('title') || '').trim(),
        category: String(fd.get('category') || 'Umum'),
        status: String(fd.get('status') || 'published'),
        is_pinned: fd.get('is_pinned') === 'on',
        narration: String(fd.get('narration') || ''),
        updated_at: new Date().toISOString(),
        updated_by: state.profile.id,
      })
      .eq('id', ctx.id);
    if (error) return alert(`Gagal save narasi: ${error.message}`);
    closeEditorModal();
    await loadFeed();
  }
});

el.newsFeed?.addEventListener('submit', async (e) => {
  const form = e.target.closest('.comment-form');
  if (!form || !state.profile || state.profile.is_banned || !supabase) return;
  e.preventDefault();

  const body = String(form.elements.body?.value || '').trim();
  if (!body) return;

  const box = form.closest('.comments-box');
  const newsId = box?.dataset.newsId;
  if (!newsId) return;

  const { error } = await postSimpleComment({
    supabase,
    newsId,
    profile: state.profile,
    authorName: '',
    body,
  });

  if (error) {
    return alert(`Gagal mengirim komentar: ${error.message}`);
  }

  form.reset();
  const listEl = box.querySelector('.comments-list');
  if (listEl) await loadCommentsForNews(newsId, listEl);
});

async function initSupabaseModules() {
  try {
    const sbMod = await import('./supabase-client.js');
    supabase = sbMod.supabase || null;
    signInWithGoogle = sbMod.signInWithGoogle || signInWithGoogle;
    signOut = sbMod.signOut || signOut;
    getSessionAndProfile = sbMod.getSessionAndProfile || getSessionAndProfile;
  } catch (err) {
    console.warn('Gagal memuat supabase-client.js:', err);
  }

  try {
    const adminMod = await import('./admin-panel.js');
    if (typeof adminMod.mountAdminPanel === 'function' && el.adminPanel) {
      adminController = adminMod.mountAdminPanel(el.adminPanel, {
        getProfile: () => state.profile,
        onDataChanged: loadFeed,
      });
    }
  } catch (err) {
    console.warn('Gagal memuat admin-panel.js:', err);
  }

  supabase?.auth?.onAuthStateChange?.(async () => {
    try {
      await syncAuthUI();
      await loadFeed();
    } catch (err) {
      console.error('onAuthStateChange error:', err);
    }
  });
}

async function initApp() {
  await initSupabaseModules();
  await loadSettings();
  await syncAuthUI();
  try {
    await loadFeed();
  } catch (err) {
    console.error('loadFeed error:', err);
    renderFeedError(err?.message || 'kesalahan jaringan');
  }
}

initApp();
