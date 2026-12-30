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

function normalizeTikTokUrl(url) {
  try {
    const parsed = new URL(url);
    if (/^(?:vm|vt)\.tiktok\.com$/i.test(parsed.hostname)) {
      return `https://${parsed.hostname}${parsed.pathname}`;
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function normalizeFacebookWatchUrl(url) {
  try {
    const parsed = new URL(url);
    if (/facebook\.com$/i.test(parsed.hostname) && /\/share\//i.test(parsed.pathname)) {
      return `https://www.facebook.com${parsed.pathname}`;
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export function detectMediaSource(rawUrl = '', preferredType = '') {
  const url = extractFirstUrl(rawUrl);
  const hint = ALLOWED_TYPES.has(String(preferredType || '').toLowerCase())
    ? String(preferredType).toLowerCase()
    : '';

  if (!url) {
    return {
      source_type: hint || 'mp4',
      kind: 'empty',
      embedUrl: null,
      url: '',
      videoId: null,
    };
  }

  // YouTube (watch, youtu.be, shorts, embed, live)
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

  // Google Drive (/file/d/<id>/... atau ?id=<id>)
  const drivePathMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i);
  const driveQueryMatch = url.match(/[?&]id=([A-Za-z0-9_-]+)/i);
  const driveId = drivePathMatch?.[1] || (/drive\.google\.com/i.test(url) ? driveQueryMatch?.[1] : null);
  if (driveId) {
    return {
      source_type: 'drive',
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      url,
      videoId: driveId,
    };
  }

  // Video langsung (.mp4, .webm, .ogg)
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return {
      source_type: 'mp4',
      kind: 'video',
      embedUrl: url,
      url,
      videoId: null,
    };
  }

  // TikTok (video, photo, short link vm/vt)
  if (/(?:^|\.)tiktok\.com$|^(?:vm|vt)\.tiktok\.com$/i.test(new URL(url).hostname)) {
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

  // Instagram (reel, p, tv, reels)
  const igMatch = url.match(/instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (igMatch) {
    const igCode = igMatch[1];
    return {
      source_type: 'instagram',
      kind: 'iframe',
      embedUrl: `https://www.instagram.com/p/${igCode}/embed`,
      url,
      videoId: igCode,
    };
  }

  // Facebook (watch, /videos/, /reel/, fb.watch, /share/)
  const fbHost = new URL(url).hostname.toLowerCase();
  if (fbHost.includes('facebook.com') || fbHost.includes('fb.watch')) {
    const cleanFb = normalizeFacebookWatchUrl(url);
    const isShortShare =
      fbHost.includes('fb.watch') || /facebook\.com\/share\//i.test(cleanFb);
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

  return {
    source_type: hint || 'mp4',
    kind: 'link',
    embedUrl: null,
    url,
    videoId: null,
  };
}

export async function resolveMediaSource(rawUrl = '', signal = null, preferredType = '') {
  const base = detectMediaSource(rawUrl, preferredType);
  if (base.source_type !== 'tiktok' || base.videoId || !base.url) {
    return base;
  }

  // 1. Coba TikTok oEmbed resmi
  try {
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(base.url)}`;
    const res = await fetch(oembedUrl, { signal });
    if (res.ok) {
      const data = await res.json();
      const htmlMatch = String(data?.html || '').match(/data-video-id="(\d+)"|video\/(\d+)/i);
      const vid = htmlMatch ? (htmlMatch[1] || htmlMatch[2]) : null;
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
      if (data?.thumbnail_url) {
        return {
          ...base,
          kind: 'card',
          title: data?.title || '',
          author: data?.author_name || '',
          thumbnail: data?.thumbnail_url || '',
        };
      }
    }
  } catch {
    // Lanjut ke fallback
  }

  // 2. Fallback metadata publik bila CORS mengizinkan
  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(base.url)}`;
    const res = await fetch(apiUrl, { signal });
    if (res.ok) {
      const json = await res.json();
      const info = json?.data;
      const vid = info?.id ? String(info.id) : null;
      if (vid) {
        return {
          ...base,
          kind: 'iframe',
          videoId: vid,
          embedUrl: `https://www.tiktok.com/player/v1/${vid}`,
          title: info?.title || '',
          author: info?.author?.nickname || info?.author?.unique_id || '',
          thumbnail: info?.cover || '',
        };
      }
    }
  } catch {
    // Tetap kembalikan kartu tautan aman
  }

  return base;
}

export function renderMediaPreview(previewEl, info, escapeHtml) {
  if (!previewEl) return;

  if (!info || info.kind === 'empty') {
    previewEl.innerHTML = `
      <div class="preview-meta">
        <span>Tempel tautan atau teks share video (YouTube, TikTok, Facebook, Instagram, Drive, MP4).</span>
      </div>
    `;
    return;
  }

  if (info.kind === 'video' && info.embedUrl) {
    previewEl.innerHTML = `
      <video src="${escapeHtml(info.embedUrl)}" controls playsinline preload="metadata"></video>
      <div class="preview-meta">
        <span>Terdeteksi: <strong>${escapeHtml(info.source_type.toUpperCase())}</strong></span>
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
      </div>
    `;
    return;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    previewEl.innerHTML = `
      <iframe
        src="${escapeHtml(info.embedUrl)}"
        loading="lazy"
        allow="encrypted-media; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
      <div class="preview-meta">
        <span>Terdeteksi: <strong>${escapeHtml(info.source_type.toUpperCase())}</strong>${info.author ? ` • ${escapeHtml(info.author)}` : ''}</span>
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
      </div>
    `;
    return;
  }

  if (info.kind === 'card' && info.thumbnail) {
    previewEl.innerHTML = `
      <img src="${escapeHtml(info.thumbnail)}" alt="${escapeHtml(info.title || 'Pratinjau Media')}" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;" referrerpolicy="no-referrer" />
      <div class="preview-meta">
        <span><strong>${escapeHtml(info.source_type.toUpperCase())}</strong>${info.title ? ` — ${escapeHtml(info.title)}` : ''}</span>
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
      </div>
    `;
    return;
  }

  previewEl.innerHTML = `
    <div class="preview-meta">
      <span>Terdeteksi: <strong>${escapeHtml(info.source_type.toUpperCase())}</strong> (short link / embed dibatasi, tetap bisa di-Save)</span>
      <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
    </div>
  `;
}
