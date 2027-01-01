const ALLOWED_TYPES = new Set(['youtube', 'drive', 'tiktok', 'instagram', 'facebook', 'mp4']);

export function extractFirstUrl(raw = '') {
  const match = String(raw || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return '';
  const cleaned = match[0].replace(/[),.;!?]+$/, '');
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function safeParseUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function normalizeTikTokUrl(url) {
  const parsed = safeParseUrl(url);
  if (!parsed) return url;
  if (/^(?:vm|vt)\.tiktok\.com$/i.test(parsed.hostname)) {
    return `https://${parsed.hostname}${parsed.pathname}`;
  }
  return parsed.toString();
}

function normalizeFacebookWatchUrl(url) {
  const parsed = safeParseUrl(url);
  if (!parsed) return url;
  if (/facebook\.com$/i.test(parsed.hostname) && /\/share\//i.test(parsed.pathname)) {
    return `https://www.facebook.com${parsed.pathname}`;
  }
  return parsed.toString();
}

export function detectMediaSource(rawUrl = '', preferredType = '') {
  const url = extractFirstUrl(rawUrl);
  const hint = ALLOWED_TYPES.has(String(preferredType || '').toLowerCase())
    ? String(preferredType).toLowerCase()
    : '';

  if (!url) {
    return { source_type: hint || 'none', kind: 'empty', embedUrl: null, url: '', videoId: null };
  }

  const parsed = safeParseUrl(url);
  const host = (parsed?.hostname || '').toLowerCase();

  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i
  );
  if (ytMatch) {
    const videoId = ytMatch[1];
    return {
      source_type: 'youtube',
      kind: 'iframe',
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      url,
      videoId,
    };
  }

  const drivePathMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i);
  const driveId =
    drivePathMatch?.[1] || (host.includes('drive.google.com') ? parsed?.searchParams.get('id') : null);
  if (driveId) {
    return {
      source_type: 'drive',
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      url,
      videoId: driveId,
    };
  }

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed?.pathname || url)) {
    return { source_type: 'mp4', kind: 'video', embedUrl: url, url, videoId: null };
  }

  if (/(?:^|\.)tiktok\.com$/i.test(host) || /^(?:vm|vt)\.tiktok\.com$/i.test(host)) {
    const ttMatch = url.match(/(?:video|photo)\/(\d+)/i);
    const videoId = ttMatch ? ttMatch[1] : null;
    return {
      source_type: 'tiktok',
      kind: videoId ? 'iframe' : 'link',
      embedUrl: videoId ? `https://www.tiktok.com/player/v1/${videoId}` : null,
      url: normalizeTikTokUrl(url),
      videoId,
    };
  }

  const igMatch = url.match(/instagram\.com\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (igMatch) {
    const igKind = igMatch[1].toLowerCase() === 'p' ? 'p' : 'reel';
    const igCode = igMatch[2];
    return {
      source_type: 'instagram',
      kind: 'iframe',
      embedUrl: `https://www.instagram.com/${igKind}/${igCode}/embed`,
      url,
      videoId: igCode,
    };
  }

  if (host.includes('facebook.com') || host.includes('fb.watch')) {
    const cleanFb = normalizeFacebookWatchUrl(url);
    const isShortShare = host.includes('fb.watch') || /facebook\.com\/share\//i.test(cleanFb);
    return {
      source_type: 'facebook',
      kind: isShortShare ? 'link' : 'iframe',
      embedUrl: isShortShare
        ? null
        : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanFb)}&show_text=false`,
      url: cleanFb,
      videoId: null,
    };
  }

  return { source_type: hint || 'mp4', kind: 'link', embedUrl: null, url, videoId: null };
}

export async function resolveMediaSource(rawUrl = '', signal = null, preferredType = '') {
  const base = detectMediaSource(rawUrl, preferredType);
  if (base.source_type !== 'tiktok' || base.videoId || !base.url) return base;

  for (const fetcher of [
    async () => {
      const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(base.url)}`, {
        signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      const match = String(data?.html || '').match(/data-video-id="(\d+)"|video\/(\d+)/i);
      const vid = match ? match[1] || match[2] : null;
      if (vid) {
        return {
          ...base,
          kind: 'iframe',
          videoId: vid,
          embedUrl: `https://www.tiktok.com/player/v1/${vid}`,
          title: data?.title || '',
          author: data?.author_name || '',
          thumbnail: data?.thumbnail_url || '',
        };
      }
      return data?.thumbnail_url
        ? {
            ...base,
            kind: 'card',
            title: data?.title || '',
            author: data?.author_name || '',
            thumbnail: data.thumbnail_url,
          }
        : null;
    },
    async () => {
      const res = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(base.url)}`, {
        signal,
      });
      if (!res.ok) return null;
      const info = (await res.json())?.data;
      const vid = info?.id ? String(info.id) : null;
      return vid
        ? {
            ...base,
            kind: 'iframe',
            videoId: vid,
            embedUrl: `https://www.tiktok.com/player/v1/${vid}`,
            title: info?.title || '',
            author: info?.author?.nickname || info?.author?.unique_id || '',
            thumbnail: info?.cover || '',
          }
        : null;
    },
  ]) {
    try {
      const resolved = await fetcher();
      if (resolved) return resolved;
    } catch {
      // Lanjut fallback berikutnya
    }
  }

  return base;
}

function escapeHtmlFallback(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMediaPreviewHtml(info, escapeHtml = escapeHtmlFallback) {
  if (!info || info.kind === 'empty') {
    return `<div class="preview-meta"><span>Opsional: kosongkan jika berita tanpa video, atau tempel tautan video.</span></div>`;
  }

  if (info.kind === 'video' && info.embedUrl) {
    return `
      <video src="${escapeHtml(info.embedUrl)}" controls playsinline preload="metadata"></video>
      <div class="preview-meta"><span><strong>${escapeHtml(info.source_type.toUpperCase())}</strong></span><a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a></div>
    `;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    return `
      <iframe src="${escapeHtml(info.embedUrl)}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      <div class="preview-meta"><span><strong>${escapeHtml(info.source_type.toUpperCase())}</strong>${info.author ? ` • ${escapeHtml(info.author)}` : ''}</span><a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a></div>
    `;
  }

  if (info.kind === 'card' && info.thumbnail) {
    return `
      <img src="${escapeHtml(info.thumbnail)}" alt="${escapeHtml(info.title || 'Pratinjau Media')}" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:10px;" referrerpolicy="no-referrer" />
      <div class="preview-meta"><span><strong>${escapeHtml(info.source_type.toUpperCase())}</strong>${info.title ? ` — ${escapeHtml(info.title)}` : ''}</span><a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a></div>
    `;
  }

  return `
    <div class="preview-meta"><span><strong>${escapeHtml(info.source_type.toUpperCase())}</strong> (short link / embed dibatasi, tetap bisa di-Save)</span><a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a></div>
  `;
}

export function renderMediaPreview(previewEl, info, escapeHtml = escapeHtmlFallback) {
  if (!previewEl) return;
  previewEl.innerHTML = buildMediaPreviewHtml(info, escapeHtml);
}

let activeModalState = null;

function cleanupModalListeners() {
  if (!activeModalState) return;
  const { form, btnCancel, btnClose, onSubmitHandler, onCancelHandler, onCloseHandler } =
    activeModalState;
  form?.removeEventListener('submit', onSubmitHandler);
  btnCancel?.removeEventListener('click', onCancelHandler);
  btnClose?.removeEventListener('click', onCloseHandler);
  activeModalState = null;
}

export function closeEditorModal() {
  const modal = document.getElementById('editorModal');
  const backdrop = document.getElementById('editorBackdrop');
  cleanupModalListeners();
  modal?.classList.add('hidden');
  backdrop?.classList.add('hidden');
}

export function openEditorModal({
  mode = 'create',
  categories = ['Nasional', 'Daerah', 'Ekonomi', 'Teknologi', 'Opini', 'Olahraga', 'Budaya'],
  initialValues = {},
  onSubmit,
} = {}) {
  const modal = document.getElementById('editorModal');
  const backdrop = document.getElementById('editorBackdrop');
  const titleEl = document.getElementById('editorModalTitle');
  const fieldsEl = document.getElementById('editorModalFields');
  const form = document.getElementById('editorModalForm');
  const btnCancel = document.getElementById('btnCancelEditorModal');
  const btnClose = document.getElementById('btnCloseEditorModal');

  if (!modal || !form || !fieldsEl) return;

  cleanupModalListeners();

  const isMediaOnly = mode === 'edit-media';
  if (titleEl) {
    titleEl.textContent =
      mode === 'create'
        ? 'Tambah Berita'
        : isMediaOnly
          ? 'Edit Media Berita'
          : 'Edit Berita';
  }

  const currentCat = initialValues.category || categories[0] || 'Nasional';
  const currentStatus = initialValues.status || 'published';
  const currentUrl = initialValues.media_url || '';
  const detectedInfo = detectMediaSource(currentUrl, initialValues.source_type);

  fieldsEl.innerHTML = `
    ${
      isMediaOnly
        ? ''
        : `
          <div class="field-row">
            <label for="editorTitle">Judul</label>
            <input id="editorTitle" name="title" type="text" required value="${escapeHtmlFallback(initialValues.title || '')}" />
          </div>
          <div class="field-row">
            <label for="editorCategory">Kategori</label>
            <select id="editorCategory" name="category">
              ${categories
                .map(
                  (c) =>
                    `<option value="${escapeHtmlFallback(c)}" ${c === currentCat ? 'selected' : ''}>${escapeHtmlFallback(c)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="field-row">
            <label for="editorStatus">Status</label>
            <select id="editorStatus" name="status">
              <option value="published" ${currentStatus === 'published' ? 'selected' : ''}>Published</option>
              <option value="draft" ${currentStatus === 'draft' ? 'selected' : ''}>Draft</option>
              <option value="archived" ${currentStatus === 'archived' ? 'selected' : ''}>Archived</option>
            </select>
          </div>
          <div class="field-row">
            <label for="editorAuthor">Nama Penulis / Redaksi</label>
            <input id="editorAuthor" name="author_name" type="text" value="${escapeHtmlFallback(initialValues.author_name || '')}" />
          </div>
          <div class="field-row">
            <label for="editorBody">Isi Berita</label>
            <textarea id="editorBody" name="body" rows="6" required>${escapeHtmlFallback(initialValues.body || initialValues.narration || '')}</textarea>
          </div>
          <div class="field-row">
            <label style="display:flex;align-items:center;gap:8px;">
              <input id="editorPinned" name="is_pinned" type="checkbox" ${initialValues.is_pinned ? 'checked' : ''} />
              Sematkan di atas (PIN)
            </label>
          </div>
        `
    }
    <div class="field-row">
      <label for="editorMediaUrl">Tautan Media (opsional)</label>
      <input id="editorMediaUrl" name="media_url" type="url" placeholder="https://..." value="${escapeHtmlFallback(currentUrl)}" />
    </div>
    <div id="editorMediaPreview" class="media-preview-box">${buildMediaPreviewHtml(detectedInfo)}</div>
  `;

  const mediaInput = fieldsEl.querySelector('#editorMediaUrl');
  const previewBox = fieldsEl.querySelector('#editorMediaPreview');
  let latestSourceType = currentUrl ? detectedInfo.source_type : 'none';
  let previewTimer = null;
  let previewRequestId = 0;
  let previewAbortController = null;

  // Preview editor memakai resolver yang sama dengan halaman utama.
  // Ini penting untuk URL pendek TikTok (vm.tiktok.com / vt.tiktok.com).
  const updateEditorPreview = async (rawUrl) => {
    const requestId = ++previewRequestId;
    previewAbortController?.abort();
    previewAbortController = new AbortController();

    const cleanUrl = String(rawUrl || '').trim();
    if (!cleanUrl) {
      latestSourceType = 'none';
      renderMediaPreview(previewBox, detectMediaSource(''));
      return;
    }

    const basicInfo = detectMediaSource(cleanUrl);
    latestSourceType = basicInfo.source_type;
    previewBox.innerHTML = '<div class="preview-meta">Memuat pratinjau media…</div>';

    try {
      const resolvedInfo = await resolveMediaSource(
        cleanUrl,
        previewAbortController.signal
      );
      if (requestId !== previewRequestId || !previewBox?.isConnected) return;
      latestSourceType = resolvedInfo.source_type || basicInfo.source_type;
      renderMediaPreview(previewBox, resolvedInfo);
    } catch (error) {
      if (error?.name === 'AbortError' || requestId !== previewRequestId) return;
      renderMediaPreview(previewBox, basicInfo);
    }
  };

  mediaInput?.addEventListener('input', () => {
    const val = String(mediaInput.value || '').trim();
    // Batalkan preview lama segera saat pengguna mulai mengganti URL.
    previewRequestId++;
    previewAbortController?.abort();
    clearTimeout(previewTimer);

    if (!val) {
      updateEditorPreview('');
      return;
    }

    const info = detectMediaSource(val);
    latestSourceType = info.source_type;
    if (!extractFirstUrl(val)) {
      renderMediaPreview(previewBox, info);
      return;
    }

    // Tunggu sebentar agar tidak mengirim permintaan untuk setiap karakter.
    previewTimer = setTimeout(() => updateEditorPreview(val), 400);
  });

  // Saat mengedit media yang sudah tersimpan, muat juga preview awalnya.
  if (currentUrl) updateEditorPreview(currentUrl);

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    const mediaUrl = String(mediaInput?.value || '').trim();
    const info = detectMediaSource(mediaUrl, latestSourceType);

    const values = isMediaOnly
      ? {
          ...initialValues,
          media_url: mediaUrl,
          source_type: mediaUrl ? info.source_type : 'none',
        }
      : {
          title: fieldsEl.querySelector('#editorTitle')?.value || '',
          category: fieldsEl.querySelector('#editorCategory')?.value || currentCat,
          status: fieldsEl.querySelector('#editorStatus')?.value || currentStatus,
          author_name: fieldsEl.querySelector('#editorAuthor')?.value || '',
          body: fieldsEl.querySelector('#editorBody')?.value || '',
          is_pinned: Boolean(fieldsEl.querySelector('#editorPinned')?.checked),
          media_url: mediaUrl,
          source_type: mediaUrl ? info.source_type : 'none',
        };

    if (typeof onSubmit === 'function') {
      await onSubmit(values);
    }
  };

  const onCancelHandler = () => closeEditorModal();
  const onCloseHandler = () => closeEditorModal();

  form.addEventListener('submit', onSubmitHandler);
  btnCancel?.addEventListener('click', onCancelHandler);
  btnClose?.addEventListener('click', onCloseHandler);

  activeModalState = {
    form,
    btnCancel,
    btnClose,
    onSubmitHandler,
    onCancelHandler,
    onCloseHandler,
  };

  backdrop?.classList.remove('hidden');
  modal.classList.remove('hidden');
}
