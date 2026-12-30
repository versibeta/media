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
  const note = message || `Pratinjau tersemat tidak tersedia untuk tautan ${label} ini.`;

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

function renderIframe(container, info, title = '') {
  const frameClass = getFrameClass(info);
  container.innerHTML = `
    <div class="${frameClass}">
      <iframe
        src="${escapeHtml(info.embedUrl)}"
        title="${escapeHtml(title || `Pratinjau ${info.source_type}`)}"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
    </div>
  `;
}

async function tryResolveTikTokInFeed(container, item, info) {
  try {
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(info.url)}`;
    const res = await fetch(oembedUrl);
    if (!res.ok) return false;
    const data = await res.json();
    const html = String(data?.html || '');
    const match = html.match(/data-video-id="(\d+)"|video\/(\d+)/i);
    const vid = match ? match[1] || match[2] : null;

    if (vid) {
      renderIframe(
        container,
        {
          ...info,
          source_type: 'tiktok',
          embedUrl: `https://www.tiktok.com/player/v1/${vid}`,
        },
        data?.title || item?.title || 'Video TikTok'
      );
      return true;
    }

    if (data?.thumbnail_url) {
      container.innerHTML = `
        <div class="embed-fallback">
          <img
            src="${escapeHtml(data.thumbnail_url)}"
            alt="${escapeHtml(data.title || item?.title || 'Pratinjau TikTok')}"
            style="width:100%;max-height:360px;object-fit:cover;border-radius:10px;"
            referrerpolicy="no-referrer"
          />
          <p class="muted">${escapeHtml(data.title || 'Video TikTok')}</p>
          <a class="btn-subtle" href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka di TikTok</a>
        </div>
      `;
      return true;
    }
  } catch {
    // Abaikan error CORS/jaringan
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
    renderIframe(container, info, item?.title || '');
    return;
  }

  renderFallback(container, info);

  if (info.source_type === 'tiktok') {
    const token = `${info.url}|${item?.id || ''}`;
    container.dataset.mediaToken = token;
    tryResolveTikTokInFeed(container, item, info).then((ok) => {
      if (!ok && container.dataset.mediaToken === token) {
        renderFallback(container, info);
      }
    });
  }
}
