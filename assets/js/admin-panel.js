import { supabase } from './supabase-client.js';

let panelState = {
  client: supabase,
  container: null,
  onUpdated: null,
  bound: false,
};

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getClient(overrideClient) {
  if (overrideClient && typeof overrideClient.from === 'function') {
    return overrideClient;
  }
  return panelState.client || supabase;
}

export async function renderAdminSection(options = {}) {
  const container =
    options.container ||
    panelState.container ||
    document.getElementById('adminSection');
  if (!container) return;

  const client = getClient(options.supabase);
  container.innerHTML = `
    <div class="profile-head">
      <h2>Panel Admin</h2>
      <button type="button" class="btn-subtle" data-admin-action="refresh">Muat Ulang</button>
    </div>
    <p class="muted">Memuat ringkasan berita &amp; pengguna...</p>
  `;

  if (!client) {
    container.innerHTML = `
      <div class="profile-head"><h2>Panel Admin</h2></div>
      <p class="muted">Klien Supabase belum tersedia.</p>
    `;
    return;
  }

  try {
    const [newsRes, profilesRes] = await Promise.all([
      client
        .from('news')
        .select('id, title, status, category, created_at')
        .order('created_at', { ascending: false })
        .limit(20),
      client
        .from('profiles')
        .select('id, full_name, role, is_banned')
        .limit(20),
    ]);

    if (newsRes.error) {
      throw new Error(newsRes.error.message || 'Gagal memuat daftar berita');
    }

    const newsRows = Array.isArray(newsRes.data) ? newsRes.data : [];
    const profileRows = profilesRes.error || !Array.isArray(profilesRes.data)
      ? []
      : profilesRes.data;

    const publishedCount = newsRows.filter((n) => n.status === 'published').length;
    const draftCount = newsRows.filter((n) => n.status === 'draft').length;

    container.innerHTML = `
      <div class="profile-head">
        <h2>Panel Admin</h2>
        <button type="button" class="btn-subtle" data-admin-action="refresh">Muat Ulang</button>
      </div>
      <p class="muted">
        Total berita (terbaru): <strong>${newsRows.length}</strong> •
        Published: <strong>${publishedCount}</strong> •
        Draft: <strong>${draftCount}</strong> •
        Profil terbaca: <strong>${profileRows.length}</strong>
      </p>
      <div class="admin-list">
        ${
          newsRows.length
            ? newsRows
                .map(
                  (row) => `
                    <div class="admin-row">
                      <span><strong>${escapeHtml(row.title || 'Tanpa Judul')}</strong></span>
                      <span class="muted">${escapeHtml(row.category || '-')} • ${escapeHtml(row.status || '-')}</span>
                    </div>
                  `
                )
                .join('')
            : '<p class="muted">Belum ada data berita.</p>'
        }
      </div>
    `;
  } catch (err) {
    container.innerHTML = `
      <div class="profile-head">
        <h2>Panel Admin</h2>
        <button type="button" class="btn-subtle" data-admin-action="refresh">Muat Ulang</button>
      </div>
      <p class="muted">Gagal memuat panel admin: ${escapeHtml(err?.message || String(err))}</p>
    `;
  }
}

export function initAdminPanel(options = {}) {
  const container =
    options.container || document.getElementById('adminSection');

  panelState = {
    client: getClient(options.supabase),
    container,
    onUpdated: typeof options.onUpdated === 'function' ? options.onUpdated : null,
    bound: panelState.bound,
  };

  if (container && !panelState.bound) {
    container.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-admin-action="refresh"]');
      if (!btn) return;
      await renderAdminSection({
        supabase: panelState.client,
        container,
      });
      if (panelState.onUpdated) {
        await panelState.onUpdated();
      }
    });
    panelState.bound = true;
  }

  return {
    refresh: () =>
      renderAdminSection({
        supabase: panelState.client,
        container,
      }),
  };
}
