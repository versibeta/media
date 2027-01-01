import { detectMediaSource, resolveMediaSource } from './media-editor.js';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

  // Resolve short social-media URLs (especially vm.tiktok.com) before rendering.
  // The editor already contains the resolver; the feed renderer must use it too.
  let info;
  try {
    info = await resolveMediaSource(rawUrl, null, preferredType);
  } catch (error) {
    console.warn('Resolusi sumber media gagal; memakai deteksi dasar:', error);
    info = detectMediaSource(rawUrl, preferredType);
  }

  // The card may have been removed or rerendered while the resolver was running.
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
        loading="lazy"
        allow="encrypted-media; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
    `;
    return;
  }

  if (info.kind === 'card' && info.thumbnail) {
    slot.innerHTML = `
      <img
        src="${escapeHtml(info.thumbnail)}"
        alt="${escapeHtml(info.title || 'Pratinjau Media')}"
        style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:10px;"
        referrerpolicy="no-referrer"
      />
    `;
    return;
  }

  slot.innerHTML = `
    <div class="media-link-fallback">
      <a
        href="${escapeHtml(info.url || rawUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        Buka media (${escapeHtml((info.source_type || preferredType || 'link').toUpperCase())})
      </a>
    </div>
  `;
}
