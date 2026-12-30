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
  authStatus: document.getElementById('authStatus'),
  btnLogin: document.getElementById('btnLoginGoogle'),
  btnLogout: document.getElementById('btnLogout'),
  btnAdminToggle: document.getElementById('btnAdminToggle'),
  adminPanel: document.getElementById('adminPanel'),
  categoryChips: document.getElementById('categoryChips'),
  newsFeed: document.getElementById('newsFeed'),
};

const adminController = mountAdminPanel(el.adminPanel, {
  getProfile: () => state.profile,
  onDataChanged: loadFeed,
});

async function loadSettings() {
  const { data } = await supabase.from('site_settings').select('key, value');
  if (!data) return;
  for (const row of data) {
    if (row.key === 'categories' && Array.isArray(row.value)) state.categories = row.value;
    if (row.key === 'comments_enabled') state.commentsEnabled = Boolean(row.value);
  }
  renderCategoryChips();
}

function renderCategoryChips() {
  const all = ['Semua', ...state.categories];
  el.categoryChips.innerHTML = all
    .map((cat) => `<button type="button" class="chip ${state.category === cat ? 'active' : ''}" data-cat="${cat}">${cat}</button>`)
    .join('');
}

async function syncAuthUI() {
  const { profile } = await getSessionAndProfile();
  state.profile = profile;
  const isAdmin = profile?.role === 'admin' && !profile?.is_banned;

  if (profile) {
    el.authStatus.textContent = `${profile.full_name || profile.email} (${profile.role})`;
    el.authStatus.classList.remove('hidden');
    el.btnLogin.classList.add('hidden');
    el.btnLogout.classList.remove('hidden');
    el.btnAdminToggle.classList.toggle('hidden', !isAdmin);
  } else {
    el.authStatus.classList.add('hidden');
    el.btnLogin.classList.remove('hidden');
    el.btnLogout.classList.add('hidden');
    el.btnAdminToggle.classList.add('hidden');
    el.adminPanel.classList.add('hidden');
  }

  if (isAdmin && !el.adminPanel.classList.contains('hidden')) {
    await adminController.refreshAdmin();
  }
}

async function loadFeed() {
  let query = supabase
    .from('news')
    .select('*')
    .eq('status', 'published')
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false, nullsLast: true });

  if (state.category !== 'Semua') query = query.eq('category', state.category);

  const { data: items, error } = await query;
  if (error) {
    el.newsFeed.innerHTML = `<p>Gagal memuat berita: ${error.message}</p>`;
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
        <span>${item.category}</span>
        <span>•</span>
        <span>${item.source_type.toUpperCase()}</span>
      </div>
      <h2>${item.title}</h2>
      <div class="narration">${item.narration}</div>
      <div class="comments-box" data-news-id="${item.id}">
        <strong>Komentar</strong>
        <div class="comments-list">Memuat komentar...</div>
        ${
          state.commentsEnabled && state.profile && !state.profile.is_banned
            ? `<form class="comment-form">
                 <input name="body" placeholder="Tulis komentar..." required />
                 <button type="submit" class="primary">Kirim</button>
               </form>`
            : `<p class="comment-note">
                 ${state.commentsEnabled ? 'Login Google untuk mengirim komentar.' : 'Komentar sedang ditutup.'}
               </p>`
        }
      </div>
    `;
    el.newsFeed.appendChild(article);
    renderMediaPlayer(article.querySelector('.player-slot'), item);
    loadCommentsForNews(item.id, article.querySelector('.comments-list'));
  }
}

async function loadCommentsForNews(newsId, targetEl) {
  const { data } = await supabase
    .from('comments')
    .select('id, body, created_at, profiles(full_name)')
    .eq('news_id', newsId)
    .eq('status', 'approved')
    .order('created_at', { ascending: false });

  if (!data?.length) {
    targetEl.innerHTML = `<p class="comment-note">Belum ada komentar disetujui.</p>`;
    return;
  }
  targetEl.innerHTML = data
    .map((c) => `<div class="comment-item"><strong>${c.profiles?.full_name || 'Pembaca'}:</strong> ${c.body}</div>`)
    .join('');
}

el.btnLogin.addEventListener('click', () => signInWithGoogle(`${window.location.origin}/`));
el.btnLogout.addEventListener('click', async () => {
  await signOut();
  await syncAuthUI();
  await loadFeed();
});
el.btnAdminToggle.addEventListener('click', async () => {
  el.adminPanel.classList.toggle('hidden');
  if (!el.adminPanel.classList.contains('hidden')) {
    await adminController.refreshAdmin();
  }
});
el.categoryChips.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-cat]');
  if (!btn) return;
  state.category = btn.dataset.cat;
  renderCategoryChips();
  await loadFeed();
});

el.newsFeed.addEventListener('submit', async (e) => {
  const form = e.target.closest('.comment-form');
  if (!form || !state.profile) return;
  e.preventDefault();
  const newsId = form.closest('.comments-box').dataset.newsId;
  const body = form.elements.body.value.trim();
  if (!body) return;

  const { error } = await supabase.from('comments').insert({
    news_id: newsId,
    user_id: state.profile.id,
    body,
  });
  if (!error) {
    form.reset();
    alert('Komentar terkirim dan menunggu moderasi.');
  }
});

supabase.auth.onAuthStateChange(async () => {
  await syncAuthUI();
  await loadFeed();
});

await loadSettings();
await syncAuthUI();
await loadFeed();
