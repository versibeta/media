import { detectMediaSource, extractFirstUrl } from './media-editor.js';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderFallback(container, info, message = '') {
  const safeUrl = info?.url && /^https?:\/\//i.test(info.url) ? info.url : '#';
  const label = String(info?.source_type || 'MEDIA').toUpperCase();
  const note =
    message || `Pratinjau tersemat tidak tersedia untuk tautan ${label} ini.`;

  container.innerHTML = `
    <div class="embed-fallback">
      <p class="muted">${escapeHtml(note)}</p>
      ${
        safeUrl !== '#'
          ? `<a class="btn-subtle" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Buka di Tab Baru</a>`
          : ''
      }
    </div>
  `;
}

function getFrameClass(info) {
  if (info?.source_type === 'tiktok' || info?.source_type === 'instagram') {
    return 'media-frame media-frame-vertical';
  }
  return 'media-frame';
}

export function renderMediaPlayer(container, item = {}) {
  if (!container) return;

  const cleanUrl = extractFirstUrl(item?.media_url || '');
  const info = detectMediaSource(cleanUrl, item?.source_type || '');

  if (info.kind === 'empty' || !info.url) {
    renderFallback(container, info, 'Belum ada tautan media.');
    return;
  }

  if (info.kind === 'video' && info.embedUrl) {
    container.innerHTML = `
      <div class="media-frame">
        <video
          src="${escapeHtml(info.embedUrl)}"
          ${item?.poster_url && /^https?:\/\//i.test(item.poster_url) ? `poster="${escapeHtml(item.poster_url)}"` : ''}
          controls
          playsinline
          preload="metadata"
        ></video>
      </div>
    `;
    return;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    const frameClass = getFrameClass(info);
    container.innerHTML = `
      <div class="${frameClass}">
        <iframe
          src="${escapeHtml(info.embedUrl)}"
          title="${escapeHtml(item?.title || `Pratinjau ${info.source_type}`)}"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen
        ></iframe>
      </div>
    `;
    return;
  }

  renderFallback(container, info);
}
