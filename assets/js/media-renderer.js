import { detectMediaSource, extractFirstUrl, resolveMediaSource } from './media-editor.js';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFrameClass(info) {
  return info?.source_type === 'tiktok' || info?.source_type === 'instagram'
    ? 'media-frame media-frame-vertical'
    : 'media-frame';
}

function renderFallback(container, info, message = '') {
  const safeUrl = info?.url && /^https?:\/\//i.test(info.url) ? info.url : '#';
  const label = String(info?.source_type || 'MEDIA').toUpperCase();
  const note = message || `Pratinjau tersemat tidak tersedia untuk tautan ${label} ini.`;
  container.innerHTML = `
    <div class="embed-fallback">
      <p class="muted">${escapeHtml(note)}</p>
      ${safeUrl !== '#' ? `<a class="btn-subtle" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Buka di Tab Baru</a>` : ''}
    </div>
  `;
}

function renderResolved(container, info, item = {}) {
  if (info.kind === 'video' && info.embedUrl) {
    container.innerHTML = `
      <div class="media-frame">
        <video src="${escapeHtml(info.embedUrl)}" ${item?.poster_url && /^https?:\/\//i.test(item.poster_url) ? `poster="${escapeHtml(item.poster_url)}"` : ''} controls playsinline preload="metadata"></video>
      </div>
    `;
    return true;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    container.innerHTML = `
      <div class="${getFrameClass(info)}">
        <iframe src="${escapeHtml(info.embedUrl)}" title="${escapeHtml(info.title || item?.title || `Pratinjau ${info.source_type}`)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      </div>
    `;
    return true;
  }

  if (info.kind === 'card' && info.thumbnail) {
    container.innerHTML = `
      <div class="embed-fallback">
        <img src="${escapeHtml(info.thumbnail)}" alt="${escapeHtml(info.title || item?.title || 'Pratinjau TikTok')}" style="width:100%;max-height:360px;object-fit:cover;border-radius:10px;" referrerpolicy="no-referrer" />
        <p class="muted">${escapeHtml(info.title || 'Video TikTok')}</p>
        <a class="btn-subtle" href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka di TikTok</a>
      </div>
    `;
    return true;
  }

  return false;
}

export function renderMediaPlayer(container, item = {}) {
  if (!container) return;

  const cleanUrl = extractFirstUrl(item?.media_url || '');
  const info = detectMediaSource(cleanUrl, item?.source_type || '');

  if (info.kind === 'empty' || !info.url) {
    renderFallback(container, info, 'Belum ada tautan media.');
    return;
  }

  if (renderResolved(container, info, item)) return;

  renderFallback(container, info);

  if (info.source_type === 'tiktok') {
    const token = `${info.url}|${item?.id || ''}`;
    container.dataset.mediaToken = token;
    resolveMediaSource(info.url, null, 'tiktok')
      .then((resolved) => {
        if (container.dataset.mediaToken !== token) return;
        if (!renderResolved(container, resolved, item)) renderFallback(container, resolved);
      })
      .catch(() => {
        if (container.dataset.mediaToken === token) renderFallback(container, info);
      });
  }
}
