import { supabase } from './supabase-client.js';
import { detectMediaSource } from './media-renderer.js';

const slugify = (text) =>
  text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `berita-${Date.now()}`;

export function mountAdminPanel(container, { getProfile, onDataChanged }) {
  container.innerHTML = `
    <h2>Panel Admin — Kelola Berita & Moderasi</h2>
    <form id="newsForm">
      <input type="hidden" id="newsId" />
      <div class="grid-2">
        <input id="newsTitle" placeholder="Judul berita video" required />
        <input id="newsSlug" placeholder="slug-berita (otomatis jika kosong)" />
        <select id="newsCategory">
          <option value="Umum">Umum</option>
          <option value="Liputan">Liputan</option>
          <option value="Singkat">Singkat</option>
          <option value="Arsip">Arsip</option>
        </select>
        <select id="newsSourceType">
          <option value="youtube">youtube</option>
          <option value="tiktok">tiktok</option>
          <option value="instagram">instagram</option>
          <option value="facebook">facebook</option>
          <option value="drive">drive</option>
          <option value="mp4">mp4</option>
        </select>
        <input id="newsMediaUrl" placeholder="URL video (YouTube, TikTok, IG, FB, Drive, MP4)" required />
        <input id="newsPosterUrl" placeholder="URL poster/cover (opsional)" />
        <select id="newsStatus">
          <option value="published">published</option>
          <option value="draft">draft</option>
          <option value="archived">archived</option>
        </select>
        <label class="checkbox-inline">
          <input type="checkbox" id="newsPinned" /> Berita utama (pin)
        </label>
      </div>
      <div class="field-full">
        <input id="newsSummary" placeholder="Ringkasan singkat (opsional)" />
      </div>
      <div class="field-full">
        <textarea id="newsNarration" rows="5" placeholder="Narasi berita di bawah video..." required></textarea>
      </div>
      <div class="form-actions">
        <button class="primary" type="submit">Simpan Berita</button>
        <button id="btnResetForm" class="ghost" type="button">Reset Form</button>
      </div>
      <div id="adminFeedback" class="status-msg"></div>
    </form>

    <h3>Daftar Semua Berita</h3>
    <div id="adminNewsList" class="admin-list"></div>

    <h3>Antrean Moderasi Komentar</h3>
    <div id="adminCommentsList" class="admin-list"></div>
  `;

  const form = container.querySelector('#newsForm');
  const feedback = container.querySelector('#adminFeedback');
  const newsListEl = container.querySelector('#adminNewsList');
  const commentsListEl = container.querySelector('#adminCommentsList');

  const resetForm = () => {
    form.reset();
    container.querySelector('#newsId').value = '';
    feedback.textContent = '';
  };

  container.querySelector('#newsMediaUrl').addEventListener('change', (e) => {
    container.querySelector('#newsSourceType').value = detectMediaSource(e.target.value);
  });

  container.querySelector('#btnResetForm').addEventListener('click', resetForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const profile = getProfile();
    if (profile?.role !== 'admin') return;

    const id = container.querySelector('#newsId').value || undefined;
    const title = container.querySelector('#newsTitle').value.trim();
    const status = container.querySelector('#newsStatus').value;

    const payload = {
      ...(id ? { id } : {}),
      title,
      slug: container.querySelector('#newsSlug').value.trim() || slugify(title),
      category: container.querySelector('#newsCategory').value,
      source_type: container.querySelector('#newsSourceType').value,
      media_url: container.querySelector('#newsMediaUrl').value.trim(),
      poster_url: container.querySelector('#newsPosterUrl').value.trim() || null,
      status,
      is_pinned: container.querySelector('#newsPinned').checked,
      summary: container.querySelector('#newsSummary').value.trim() || null,
      narration: container.querySelector('#newsNarration').value.trim(),
      author_id: profile.id,
      published_at: status === 'published' ? new Date().toISOString() : null,
    };

    const { error } = await supabase.from('news').upsert(payload);
    feedback.textContent = error ? `Gagal simpan: ${error.message}` : 'Berita tersimpan.';
    if (!error) {
      resetForm();
      await refreshAdmin();
      await onDataChanged?.();
    }
  });

  async function refreshAdmin() {
    const { data: newsRows } = await supabase
      .from('news')
      .select('id, title, status, source_type, category, media_url, poster_url, slug, summary, narration, is_pinned')
      .order('created_at', { ascending: false });

    newsListEl.innerHTML = (newsRows || [])
      .map((n) => `
        <div class="admin-row">
          <div>
            <strong>${n.title}</strong>
            <div class="admin-meta">${n.status} • ${n.source_type} • ${n.category}</div>
          </div>
          <div class="admin-actions">
            <button type="button" data-edit-id="${n.id}">Edit</button>
            <button type="button" data-del-news="${n.id}">Hapus</button>
          </div>
        </div>
      `)
      .join('') || '<p class="muted">Belum ada berita.</p>';

    newsListEl.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = (newsRows || []).find((r) => r.id === btn.dataset.editId);
        if (!row) return;
        container.querySelector('#newsId').value = row.id;
        container.querySelector('#newsTitle').value = row.title;
        container.querySelector('#newsSlug').value = row.slug;
        container.querySelector('#newsCategory').value = row.category;
        container.querySelector('#newsSourceType').value = row.source_type;
        container.querySelector('#newsMediaUrl').value = row.media_url;
        container.querySelector('#newsPosterUrl').value = row.poster_url || '';
        container.querySelector('#newsStatus').value = row.status;
        container.querySelector('#newsPinned').checked = Boolean(row.is_pinned);
        container.querySelector('#newsSummary').value = row.summary || '';
        container.querySelector('#newsNarration').value = row.narration;
        feedback.textContent = `Mode edit: ${row.title}`;
      });
    });

    newsListEl.querySelectorAll('[data-del-news]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await supabase.from('news').delete().eq('id', btn.dataset.delNews);
        await refreshAdmin();
        await onDataChanged?.();
      });
    });

    const { data: comments } = await supabase
      .from('comments')
      .select('id, body, status, news(title), profiles(email)')
      .order('created_at', { ascending: false })
      .limit(30);

    commentsListEl.innerHTML = (comments || [])
      .map((c) => `
        <div class="admin-row">
          <div>
            <strong>[${c.status}]</strong> ${c.profiles?.email || 'user'} — ${c.body}
            <div class="admin-meta">Berita: ${c.news?.title || '-'}</div>
          </div>
          <div class="admin-actions">
            <button type="button" data-mod="${c.id}" data-status="approved">Approve</button>
            <button type="button" data-mod="${c.id}" data-status="hidden">Hide</button>
            <button type="button" data-del-comment="${c.id}">Hapus</button>
          </div>
        </div>
      `)
      .join('') || '<p class="muted">Belum ada komentar.</p>';

    commentsListEl.querySelectorAll('[data-mod]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await supabase.from('comments').update({ status: btn.dataset.status }).eq('id', btn.dataset.mod);
        await refreshAdmin();
        await onDataChanged?.();
      });
    });

    commentsListEl.querySelectorAll('[data-del-comment]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await supabase.from('comments').delete().eq('id', btn.dataset.delComment);
        await refreshAdmin();
        await onDataChanged?.();
      });
    });
  }

  return { refreshAdmin };
}
