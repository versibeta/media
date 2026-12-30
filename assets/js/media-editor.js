export function detectMediaSource(rawUrl = '') {
  const url = String(rawUrl || '').trim();
  if (!url) {
    return { source_type: 'mp4', kind: 'empty', embedUrl: null, url: '' };
  }

  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i
  );
  if (ytMatch) {
    return {
      source_type: 'youtube',
      kind: 'iframe',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}`,
      url,
    };
  }

  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i);
  if (driveMatch) {
    return {
      source_type: 'drive',
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      url,
    };
  }

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return { source_type: 'mp4', kind: 'video', embedUrl: url, url };
  }

  if (/tiktok\.com/i.test(url)) {
    const ttMatch = url.match(/video\/(\d+)/i);
    return {
      source_type: 'tiktok',
      kind: ttMatch ? 'iframe' : 'link',
      embedUrl: ttMatch ? `https://www.tiktok.com/embed/v2/${ttMatch[1]}` : null,
      url,
    };
  }

  if (/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/i.test(url)) {
    const igCode = url.match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/i)[1];
    return {
      source_type: 'instagram',
      kind: 'iframe',
      embedUrl: `https://www.instagram.com/p/${igCode}/embed`,
      url,
    };
  }

  if (/facebook\.com|fb\.watch/i.test(url)) {
    return {
      source_type: 'facebook',
      kind: 'iframe',
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`,
      url,
    };
  }

  return { source_type: 'mp4', kind: 'link', embedUrl: null, url };
}

export function renderMediaPreview(previewEl, rawUrl, escapeHtml) {
  if (!previewEl) return detectMediaSource(rawUrl);
  const info = detectMediaSource(rawUrl);

  if (info.kind === 'empty') {
    previewEl.innerHTML = `
      <div class="preview-meta">
        <span>Tempel tautan video untuk melihat pratinjau.</span>
      </div>
    `;
    return info;
  }

  if (info.kind === 'video') {
    previewEl.innerHTML = `
      <video src="${escapeHtml(info.embedUrl)}" controls playsinline preload="metadata"></video>
      <div class="preview-meta">
        <span>Terdeteksi: <strong>MP4</strong></span>
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
      </div>
    `;
    return info;
  }

  if (info.kind === 'iframe' && info.embedUrl) {
    previewEl.innerHTML = `
      <iframe src="${escapeHtml(info.embedUrl)}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>
      <div class="preview-meta">
        <span>Terdeteksi: <strong>${escapeHtml(info.source_type.toUpperCase())}</strong></span>
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
      </div>
    `;
    return info;
  }

  previewEl.innerHTML = `
    <div class="preview-meta">
      <span>Terdeteksi: <strong>${escapeHtml(info.source_type.toUpperCase())}</strong> (pratinjau terbatas, tetap bisa di-Save)</span>
      <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Buka</a>
    </div>
  `;
  return info;
}
