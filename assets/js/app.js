import { supabase, signInWithGoogle, signOut, getSessionAndProfile } from './supabase-client.js';
import { renderMediaPlayer } from './media-renderer.js';
import { mountAdminPanel } from './admin-panel.js';

const state = {
  category: 'Semua',
  categories: ['Umum', 'Liputan', 'Singkat', 'Arsip'],
  commentsEnabled: true,
  profile: null,
};

const el = {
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
  menuActionLogin: document.getElementById('menuActionLogin'),
  menuActionProfile: document.getElementById('menuActionProfile'),
  menuActionAdmin: document.getElementById('menuActionAdmin'),
  menuActionLogout: document.getElementById('menuActionLogout'),

  profileModal: document.getElementById('profileModal'),
  profileContent: document.getElementById('profileContent'),
  btnCloseProfile: document.getElementById('btnCloseProfile'),
  adminPanel: document.getElementById('adminPanel'),
  newsFeed: document.getElementById('newsFeed'),
};

const adminController = mountAdminPanel(el.adminPanel, {
  getProfile: () => state.profile,
  onDataChanged: loadFeed,
});

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  try {
    const { data, error } = await supabase.from('site_settings').select('key, value');
    if (error) {
      console.warn('Gagal memuat site_settings:', error.message);
    } else {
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
  let session = null;
  let profile = null;

  try {
    const { data } = await supabase.auth.getSession();
    session = data?.session ?? null;
  } catch (err) {
    console.warn('Gagal mengambil session:', err);
  }

  try {
    const res = await getSessionAndProfile();
    profile = res?.profile ?? null;
  } catch (err) {
    console.warn('Gagal mengambil profile:', err);
  }

  const user = session?.user ?? null;
  const effectiveProfile = profile || (user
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
  const isAdmin = Boolean(profile && profile.role === 'admin' && !profile.is_banned);

  el.accountIconLogin?.classList.toggle('hidden', loggedIn);
  el.accountAvatarWrap?.classList.toggle('hidden', !loggedIn);
  el.accountRoleBadge?.classList.toggle('hidden', !isAdmin);

  if (el.menuActionLogin) el.menuActionLogin.classList.toggle('hidden', loggedIn);
  if (el.menuActionProfile) el.menuActionProfile.disabled = !loggedIn;
  if (el.menuActionAdmin) el.menuActionAdmin.classList.toggle('hidden', !isAdmin);
  if (el.menuActionLogout) el.menuActionLogout.classList.toggle('hidden', !loggedIn);
  if (el.drawerAdminSection) el.drawerAdminSection.classList.toggle('hidden', !isAdmin);

  if (loggedIn && effectiveProfile) {
    const displayName = effectiveProfile.full_name || effectiveProfile.email || 'Pengguna';
    const roleLabel = profile?.role || 'viewer';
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
        <div><strong>Nama:</strong> ${escapeHtml(displayName)}</div>
        <div><strong>Email:</strong> ${escapeHtml(effectiveProfile.email || '-')}</div>
        <div><strong>Peran:</strong> ${escapeHtml(roleLabel)}</div>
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

  if (!isAdmin) {
    el.adminPanel?.classList.add('hidden');
  } else if (el.adminPanel && !el.adminPanel.classList.contains('hidden')) {
    await adminController.refreshAdmin();
  }
}

async function loadFeed() {
  if (!el.newsFeed) return;

  let q = supabase
    .from('news')
    .select('*')
    .eq('status', 'published')
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false, nullsLast: true });

  if (state.category !== 'Semua') {
    q = q.eq('category', state.category);
  }

  const { data: items, error } = await q;
  if (error) {
    el.newsFeed.innerHTML = `<p>Gagal memuat berita: ${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!items?.length) {
    el.newsFeed.innerHTML = `<p class="muted">Belum ada berita terbit untuk kategori ini.</p>`;
    return;
  }

  el.newsFeed.innerHTML = '';
  for (const item of items) {
    const article = document.createElement('article');
    article.className = 'news-card';
    article.innerHTML = `
      <div class="player-slot"></div>
      <div class="meta">
        ${item.is_pinned ? '<span class="badge-pin">UTAMA</span>' : ''}
        <span>${escapeHtml(item.category || 'Umum')}</span>
        <span>•</span>
        <span>${escapeHtml(String(item.source_type || 'mp4').toUpperCase())}</span>
      </div>
      <h2>${escapeHtml(item.title || '')}</h2>
      <div class="narration">${escapeHtml(item.narration || '')}</div>
      <div class="comments-box" data-news-id="${escapeHtml(item.id)}">
        <strong>Komentar</strong>
        <div class="comments-list">Memuat komentar...</div>
        ${
          state.commentsEnabled && state.profile && !state.profile.is_banned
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
  try {
    let { data, error } = await supabase
      .from('comments')
      .select('id, body, profiles(full_name)')
      .eq('news_id', newsId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false });

    if (error) {
      const fallback = await supabase
        .from('comments')
        .select('id, body')
        .eq('news_id', newsId)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });
      data = fallback.data;
    }

    targetEl.innerHTML = data?.length
      ? data
          .map(
            (c) =>
              `<div class="comment-item"><strong>${escapeHtml(c.profiles?.full_name || 'Pembaca')}:</strong> ${escapeHtml(c.body)}</div>`
          )
          .join('')
      : `<p class="comment-note">Belum ada komentar disetujui.</p>`;
  } catch {
    targetEl.innerHTML = `<p class="comment-note">Komentar belum dapat dimuat.</p>`;
  }
}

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
  }
});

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

el.newsFeed?.addEventListener('submit', async (e) => {
  const form = e.target.closest('.comment-form');
  if (!form || !state.profile) return;
  e.preventDefault();
  const body = form.elements.body.value.trim();
  if (!body) return;
  const { error } = await supabase.from('comments').insert({
    news_id: form.closest('.comments-box').dataset.newsId,
    user_id: state.profile.id,
    body,
  });
  if (!error) {
    form.reset();
    alert('Komentar terkirim dan menunggu moderasi.');
  }
});

supabase.auth.onAuthStateChange(async () => {
  try {
    await syncAuthUI();
    await loadFeed();
  } catch (err) {
    console.error('onAuthStateChange error:', err);
  }
});

async function initApp() {
  await loadSettings();
  await syncAuthUI();
  try {
    await loadFeed();
  } catch (err) {
    console.error('loadFeed error:', err);
    if (el.newsFeed) {
      el.newsFeed.innerHTML = `<p>Gagal memuat berita: ${escapeHtml(err?.message || 'kesalahan jaringan')}</p>`;
    }
  }
}

initApp();
