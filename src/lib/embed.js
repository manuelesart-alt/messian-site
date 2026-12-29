/**
 * Ссылка из админки → плеер. Понимает YouTube (watch, youtu.be, shorts, live), Vimeo,
 * Google Диск, SoundCloud и прямые файлы. Незнакомая ссылка остаётся обычной ссылкой.
 */
export function embed(url) {
  const raw = String(url || '').trim();
  if (!raw) return null;
  let u;
  try { u = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, ''), path = u.pathname;
  const ok = (id) => (/^[\w-]{6,}$/.test(id || '') ? id : null);

  if (host === 'youtu.be' || host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
    const id = ok(host === 'youtu.be' ? path.slice(1).split('/')[0] : u.searchParams.get('v') || path.match(/\/(?:shorts|live|embed|v)\/([\w-]+)/)?.[1]);
    if (id) {
      const at = parseInt(u.searchParams.get('t') || u.searchParams.get('start') || '0', 10);
      return { kind: 'youtube', name: 'YouTube', id, href: `https://youtu.be/${id}`, vertical: path.includes('/shorts/'),
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${at ? `&start=${at}` : ''}` };
    }
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = path.match(/(\d{6,})(?:\/(\w+))?/);
    if (m) return { kind: 'vimeo', name: 'Vimeo', id: m[1], href: u.href, src: `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1${m[2] ? `&h=${m[2]}` : ''}` };
  }
  if (host === 'drive.google.com') {
    const id = ok(path.match(/\/d\/([\w-]+)/)?.[1] || u.searchParams.get('id'));
    if (id) return { kind: 'drive', name: 'Google Drive', id, href: `https://drive.google.com/file/d/${id}/view`, src: `https://drive.google.com/file/d/${id}/preview` };
  }
  if (host === 'soundcloud.com' || host === 'on.soundcloud.com') {
    const href = u.origin + path;
    return { kind: 'soundcloud', name: 'SoundCloud', id: path, href, audio: true,
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(href)}&auto_play=true&color=%23e9e9e7&hide_related=true&show_comments=false&show_teaser=false&visual=false` };
  }
  if (/\.(mp4|webm|mov|m4v)$/i.test(path)) return { kind: 'file', name: host, href: u.href, src: u.href };
  if (/\.(mp3|m4a|ogg|wav|flac)$/i.test(path)) return { kind: 'audio', name: host, href: u.href, src: u.href, audio: true };
  return { kind: 'link', name: host, href: u.href };
}
