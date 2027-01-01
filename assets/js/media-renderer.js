import { resolveMediaSource } from './media-editor.js';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderFallback(slot, info, rawUrl, preferredType) {
  const url = info?.url || rawUrl;
  const label = String(info?.source_type || preferredType || 'media').toUpperCase();
  slot.innerHTML = `
    <div class="media-link-fallback">
      <span>Pratinjau ${escapeHtml(label)} tidak tersedia.</span>
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
        Buka media (${escapeHtml(label)})
      </a>
    </div>
  `;
}

export async function renderMediaIntoSlot(options = {}) {
  const slot = options.slot;
  if (!slot) return;

  const rawUrl = String(options.url || '').trim();
  const preferredType = String(options.sourceType || '').trim().toLowerCase();

  if (!rawUrl || preferredType === 'none') {
    slot.innerHTML = '';
    return;
  }

  slot.innerHTML = '<div class="media-loading">Memuat media…</div>';

  let info;
  try {
    // Penting: URL pendek TikTok (vm.tiktok.com / vt.tiktok.com)
    // harus di-resolve dahulu untuk memperoleh ID video sebelum membuat iframe.
    info = await resolveMediaSource(rawUrl, null, preferredType);
  } catch (error) {
    console.warn('Resolusi sumber media gagal:', error);
    renderFallback(slot, { source_type: preferredType }, rawUrl, preferredType);
    return;
  }

  // Hindari mengisi slot yang sudah dilepas saat feed dirender ulang.
  if (!slot.isConnected) return;

  if (info.kind === 'video' && info.embedUrl) {
    slot.innerHTML = `
      <video
        src="${escapeHtml(info.embedUrl)}"
        controls
        playsinline
        preload="metadata"
      ></video>
    `;
    return;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    slot.innerHTML = `
      <iframe
        src="${escapeHtml(info.embedUrl)}"
        title="${escapeHtml(info.source_type || 'Media')}"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
    `;
    return;
  }

  if (info.kind === 'card' && info.thumbnail) {
    slot.innerHTML = `
      <a class="media-thumbnail-link" href="${escapeHtml(info.url || rawUrl)}" target="_blank" rel="noopener noreferrer">
        <img
          src="${escapeHtml(info.thumbnail)}"
          alt="${escapeHtml(info.title || 'Pratinjau Media')}"
          style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:10px;"
          referrerpolicy="no-referrer"
        />
      </a>
    `;
    return;
  }

  renderFallback(slot, info, rawUrl, preferredType);
}
