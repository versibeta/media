import { supabase } from './supabase-client.js';

const ROLE_OPTIONS = [
  { value: 'viewer', label: 'Pengguna Biasa (viewer)' },
  { value: 'reporter', label: 'Redaksi / Reporter (reporter)' },
  { value: 'admin', label: 'Admin (admin)' },
  { value: 'super_user', label: 'Super User (super_user)' },
];

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isStaff(profile) {
  return Boolean(
    profile &&
      !profile.is_banned &&
      (profile.role === 'super_user' || profile.role === 'admin')
  );
}

export function mountAdminPanel(container, { getProfile, onDataChanged } = {}) {
  if (!container) return { refreshAdmin: async () => {} };

  let usersCache = [];
  let commentsEnabled = true;
  let categories = ['Umum', 'Liputan', 'Singkat', 'Arsip'];

  async function refreshAdmin() {
    const profile = getProfile?.();
    if (!isStaff(profile) || !supabase) {
      container.classList.add('hidden');
      container.innerHTML = '';
      return;
    }

    container.innerHTML = `
      <div class="panel-header">
        <strong>Panel Admin &amp; Manajemen User</strong>
        <button type="button" class="btn-subtle" data-admin-close>Tutup</button>
      </div>
      <div class="panel-body">Memuat data...</div>
    `;

    try {
      const [{ data: settingsRows }, { data: profilesRows, error: usersErr }] = await Promise.all([
        supabase.from('site_settings').select('key, value'),
        supabase
          .from('profiles')
          .select('id, email, full_name, role, is_banned, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (usersErr) throw usersErr;

      for (const row of settingsRows || []) {
        if (row.key === 'comments_enabled') commentsEnabled = Boolean(row.value);
        if (row.key === 'categories' && Array.isArray(row.value)) categories = row.value;
      }
      usersCache = profilesRows || [];
      render();
    } catch (err) {
      container.innerHTML = `
        <div class="panel-header">
          <strong>Panel Admin</strong>
          <button type="button" class="btn-subtle" data-admin-close>Tutup</button>
        </div>
        <div class="panel-body comment-note">Gagal memuat panel admin: ${escapeHtml(err?.message || 'error')}</div>
      `;
    }
  }

  function render() {
    const profile = getProfile?.();
    const isSuper = profile?.role === 'super_user';

    const rowsHtml = usersCache
      .map((u) => {
        const selectOptions = ROLE_OPTIONS.map((opt) => {
          const disabledAttr = opt.value === 'super_user' && !isSuper ? 'disabled' : '';
          const selectedAttr = u.role === opt.value ? 'selected' : '';
          return `<option value="${opt.value}" ${selectedAttr} ${disabledAttr}>${escapeHtml(opt.label)}</option>`;
        }).join('');

        return `
          <tr data-user-id="${escapeHtml(u.id)}">
            <td>
              <div><strong>${escapeHtml(u.full_name || '-')}</strong></div>
              <div class="comment-note">${escapeHtml(u.email || '')}</div>
            </td>
            <td>
              <select class="admin-role-select" data-user-id="${escapeHtml(u.id)}">
                ${selectOptions}
              </select>
            </td>
            <td>
              <label class="modal-check" style="margin:0;">
                <input type="checkbox" class="admin-ban-toggle" data-user-id="${escapeHtml(u.id)}" ${u.is_banned ? 'checked' : ''} />
                Ban
              </label>
            </td>
            <td>
              <button type="button" class="btn-subtle" data-admin-save-user="${escapeHtml(u.id)}">Simpan</button>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="panel-header">
        <strong>Panel Admin &amp; Manajemen User</strong>
        <button type="button" class="btn-subtle" data-admin-close>Tutup</button>
      </div>
      <div class="panel-body" style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
          <label class="modal-check" style="margin:0;">
            <input type="checkbox" id="adminCommentsEnabled" ${commentsEnabled ? 'checked' : ''} />
            Aktifkan Komentar
          </label>
          <button type="button" class="btn-subtle" data-admin-save-settings>Simpan Pengaturan</button>
          <span id="adminStatusMsg" class="comment-note"></span>
        </div>

        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:6px;">Pengguna</th>
                <th style="text-align:left;padding:6px;">Peran</th>
                <th style="text-align:left;padding:6px;">Status</th>
                <th style="text-align:left;padding:6px;">Aksi</th>
              </tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="4" class="comment-note">Belum ada pengguna.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  container.addEventListener('click', async (e) => {
    const profile = getProfile?.();
    if (!isStaff(profile) || !supabase) return;

    if (e.target.closest('[data-admin-close]')) {
      container.classList.add('hidden');
      return;
    }

    if (e.target.closest('[data-admin-save-settings]')) {
      const enabled = Boolean(container.querySelector('#adminCommentsEnabled')?.checked);
      const msgEl = container.querySelector('#adminStatusMsg');
      const { error } = await supabase.from('site_settings').upsert(
        [
          { key: 'comments_enabled', value: enabled },
          { key: 'categories', value: categories },
        ],
        { onConflict: 'key' }
      );
      if (msgEl) {
        msgEl.textContent = error ? `Gagal: ${error.message}` : 'Pengaturan tersimpan.';
      }
      await onDataChanged?.();
      return;
    }

    const saveBtn = e.target.closest('[data-admin-save-user]');
    if (saveBtn) {
      const userId = saveBtn.dataset.adminSaveUser;
      const roleSelect = container.querySelector(`.admin-role-select[data-user-id="${CSS.escape(userId)}"]`);
      const banToggle = container.querySelector(`.admin-ban-toggle[data-user-id="${CSS.escape(userId)}"]`);
      const msgEl = container.querySelector('#adminStatusMsg');

      const nextRole = roleSelect?.value || 'viewer';
      const nextBanned = Boolean(banToggle?.checked);

      if (nextRole === 'super_user' && profile.role !== 'super_user') {
        if (msgEl) msgEl.textContent = 'Hanya super_user yang dapat menetapkan role super_user.';
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          role: nextRole,
          is_banned: nextBanned,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (msgEl) {
        msgEl.textContent = error ? `Gagal: ${error.message}` : 'Peran pengguna diperbarui.';
      }
      if (!error) {
        await refreshAdmin();
        await onDataChanged?.();
      }
    }
  });

  return { refreshAdmin };
}
