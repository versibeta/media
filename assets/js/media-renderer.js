/**
 * Multi-source media detector & renderer untuk media.fixweb.id
 * Mendukung: youtube, tiktok, instagram, facebook, drive, mp4
 */

const ALLOWED_SOURCE_TYPES = new Set([
  'youtube',
  'tiktok',
  'instagram',
  'facebook',
  'drive',
  'mp4',
]);

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function escapeAttr(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function detectMediaSource(rawUrl, fallbackType = null) {
  if (fallbackType && ALLOWED_SOURCE_TYPES.has(fallbackType)) {
    return fallbackType;
  }
  if (!isSafeHttpUrl(rawUrl)) return 'mp4';

  const url = new URL(rawUrl.trim());
  const host = url.hostname.replace(/^www\.|^m\.|^vm\./i, '').toLowerCase();
  const path = url.pathname.toLowerCase();

  if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    return 'youtube';
  }
  if (host.endsWith('tiktok.com')) {
    return 'tiktok';
  }
  if (host.endsWith('instagram.com') || host === 'instagr.am') {
    return 'instagram';
  }
  if (host.endsWith('facebook.com') || host === 'fb.watch' || host === 'fb.com') {
    return 'facebook';
  }
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    return 'drive';
  }
  if (/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(path)) {
    return 'mp4';
  }
  return 'mp4';
}

export function parseMediaUrl(rawUrl, explicitType = null) {
  const sourceType = detectMediaSource(rawUrl, explicitType);
  const safeUrl = isSafeHttpUrl(rawUrl) ? rawUrl.trim() : '';

  if (!safeUrl) {
    return { sourceType, embedUrl: null, fallbackUrl: '#', aspect: 'landscape', mode: 'fallback' };
  }

  const parsed = new URL(safeUrl);
  const host = parsed.hostname.replace(/^www\.|^m\.|^vm\./i, '').toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);

  // 1. YouTube
  if (sourceType === 'youtube') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = segments[0] || '';
    } else if (['embed', 'shorts', 'live'].includes(segments[0])) {
      videoId = segments[1] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    const isShort = segments[0] === 'shorts';
    const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
    return {
      sourceType,
      embedUrl: cleanId ? `https://www.youtube-nocookie.com/embed/${cleanId}` : null,
      fallbackUrl: safeUrl,
      aspect: isShort ? 'portrait' : 'landscape',
      mode: cleanId ? 'iframe' : 'fallback',
    };
  }

  // 2. TikTok
  if (sourceType === 'tiktok') {
    const videoIdx = segments.indexOf('video');
    const videoId = videoIdx !== -1 ? (segments[videoIdx + 1] || '').replace(/\D/g, '') : '';
    return {
      sourceType,
      embedUrl: videoId ? `https://www.tiktok.com/player/v1/${videoId}` : null,
      fallbackUrl: safeUrl,
      aspect: 'portrait',
      mode: videoId ? 'iframe' : 'fallback',
    };
  }

  // 3. Instagram
  if (sourceType === 'instagram') {
    const kind = segments[0];
    const shortcode = segments[1] || '';
    const isValid = ['p', 'reel', 'reels', 'tv'].includes(kind) && /^[a-zA-Z0-9_-]+$/.test(shortcode);
    const normalizedKind = kind === 'reels' ? 'reel' : kind;
    return {
      sourceType,
      embedUrl: isValid ? `https://www.instagram.com/${normalizedKind}/${shortcode}/embed/` : null,
      fallbackUrl: safeUrl,
      aspect: normalizedKind === 'reel' ? 'portrait' : 'square',
      mode: isValid ? 'iframe' : 'fallback',
    };
  }

  // 4. Facebook
  if (sourceType === 'facebook') {
    const encoded = encodeURIComponent(safeUrl);
    const looksLikeVideo =
      host === 'fb.watch' ||
      parsed.pathname.includes('/videos/') ||
      parsed.pathname.includes('/reel/') ||
      parsed.pathname.includes('/watch');
    return {
      sourceType,
      embedUrl: looksLikeVideo
        ? `https://www.facebook.com/plugins/video.php?href=${encoded}&show_text=false`
        : null,
      fallbackUrl: safeUrl,
      aspect: parsed.pathname.includes('/reel/') ? 'portrait' : 'landscape',
      mode: looksLikeVideo ? 'iframe' : 'fallback',
    };
  }

  // 5. Google Drive
  if (sourceType === 'drive') {
    let fileId = '';
    const dIdx = segments.indexOf('d');
    if (dIdx !== -1 && segments[dIdx + 1]) {
      fileId = segments[dIdx + 1];
    } else {
      fileId = parsed.searchParams.get('id') || '';
    }
    const cleanId = fileId.replace(/[^a-zA-Z0-9_-]/g, '');
    return {
      sourceType,
      embedUrl: cleanId ? `https://drive.google.com/file/d/${cleanId}/preview` : null,
      fallbackUrl: safeUrl,
      aspect: 'landscape',
      mode: cleanId ? 'iframe' : 'fallback',
    };
  }

  // 6. MP4 / file mentah
  return {
    sourceType: 'mp4',
    embedUrl: safeUrl,
    fallbackUrl: safeUrl,
    aspect: 'landscape',
    mode: 'video',
  };
}

export function renderMediaPlayer(container, item, options = {}) {
  if (!container) return;
  const { lazyIframe = true } = options;
  const title = item.title || 'Video berita';
  const posterUrl = isSafeHttpUrl(item.poster_url) ? item.poster_url.trim() : '';
  const info = parseMediaUrl(item.media_url, item.source_type);

  const fallbackHtml = `
    <div class="media-fallback-bar">
      <span class="media-badge">${escapeAttr(info.sourceType.toUpperCase())}</span>
      <a class="media-fallback-link" href="${escapeAttr(info.fallbackUrl)}" target="_blank" rel="noopener noreferrer">
        Buka di sumber asli
      </a>
    </div>
  `;

  if (info.mode === 'video') {
    container.innerHTML = `
      <div class="media-frame media-aspect-${info.aspect}">
        <video
          controls
          preload="metadata"
          playsinline
          ${posterUrl ? `poster="${escapeAttr(posterUrl)}"` : ''}
          src="${escapeAttr(info.embedUrl)}"
        ></video>
      </div>
      ${fallbackHtml}
    `;
    return;
  }

  if (info.mode === 'iframe' && lazyIframe) {
    container.innerHTML = `
      <div class="media-frame media-aspect-${info.aspect}">
        <button type="button" class="media-poster-btn" aria-label="Putar ${escapeAttr(title)}">
          ${posterUrl ? `<img src="${escapeAttr(posterUrl)}" alt="${escapeAttr(title)}" loading="lazy" />` : ''}
          <span class="media-play-cta">Putar Video</span>
        </button>
      </div>
      ${fallbackHtml}
    `;

    const btn = container.querySelector('.media-poster-btn');
    const frame = container.querySelector('.media-frame');
    btn?.addEventListener('click', () => {
      const iframe = document.createElement('iframe');
      iframe.src = info.embedUrl;
      iframe.title = title;
      iframe.loading = 'lazy';
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.replaceChildren(iframe);
    }, { once: true });
    return;
  }

  if (info.mode === 'iframe') {
    container.innerHTML = `
      <div class="media-frame media-aspect-${info.aspect}">
        <iframe
          src="${escapeAttr(info.embedUrl)}"
          title="${escapeAttr(title)}"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      </div>
      ${fallbackHtml}
    `;
    return;
  }

  container.innerHTML = `
    <div class="media-frame media-aspect-${info.aspect} media-frame-empty">
      ${posterUrl ? `<img src="${escapeAttr(posterUrl)}" alt="${escapeAttr(title)}" loading="lazy" />` : ''}
      <div class="media-empty-note">
        Pratinjau tersemat tidak tersedia untuk tautan ini.
      </div>
    </div>
    ${fallbackHtml}
  `;
}
