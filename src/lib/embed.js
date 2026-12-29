import { asset } from './i18n.js';

const MOVIE = /\.(mp4|webm|mov|m4v)$/i, SOUND = /\.(mp3|m4a|ogg|wav|flac)$/i;

/**
 * Ссылка из админки → плеер. Понимает YouTube (watch, youtu.be, shorts, live), Vimeo, Google Диск,
 * SoundCloud, Spotify, прямые файлы и файлы, загруженные в админку. Незнакомая ссылка остаётся обычной ссылкой.
 */
export function embed(url) {
  let raw = String(url || '').trim();
  // вместо ссылки могли вставить код плеера целиком
  if (raw.startsWith('<')) raw = (raw.match(/<iframe[^>]*\ssrc=["']([^"']+)/i)?.[1] || '').replace(/&amp;/g, '&').replace(/^\/\//, 'https://');
  if (!raw) return null;
  if (/^\/(?!\/)/.test(raw)) {
    const href = asset(raw.replace(/^\/public\//, '/'));
    if (SOUND.test(raw)) return { kind: 'audio', name: '', id: slugId(raw), href, src: href, audio: true };
    return MOVIE.test(raw) ? { kind: 'file', name: '', id: slugId(raw), href, src: href } : null;
  }
  let u;
  try { u = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  if (!u.hostname.includes('.')) return null;
  const host = u.hostname.replace(/^(www|m|music)\./, ''), path = u.pathname;
  const ok = (id) => (/^[\w-]{6,}$/.test(id || '') ? id : null);

  if (host === 'youtu.be' || host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
    const id = ok(host === 'youtu.be' ? path.slice(1).split('/')[0] : u.searchParams.get('v') || path.match(/\/(?:shorts|live|embed|v)\/([\w-]+)/)?.[1]);
    if (id) {
      const at = seconds(u.searchParams.get('t') || u.searchParams.get('start'));
      return { kind: 'youtube', name: 'YouTube', id, href: `https://youtu.be/${id}`, vertical: path.includes('/shorts/'),
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${at ? `&start=${at}` : ''}` };
    }
    const list = ok(u.searchParams.get('list'));
    if (list) return { kind: 'youtube', name: 'YouTube', id: '', href: `https://www.youtube.com/playlist?list=${list}`, src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&autoplay=1&rel=0&playsinline=1` };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = path.match(/(\d{6,})(?:\/(\w+))?/);
    const h = m?.[2] || u.searchParams.get('h');
    if (m) return { kind: 'vimeo', name: 'Vimeo', id: m[1], href: `https://vimeo.com/${m[1]}${h ? `/${h}` : ''}`, src: `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1${h ? `&h=${h}` : ''}` };
  }
  if (host === 'drive.google.com') {
    const id = ok(path.match(/\/d\/([\w-]+)/)?.[1] || u.searchParams.get('id'));
    if (id) return { kind: 'drive', name: 'Google Drive', id, href: `https://drive.google.com/file/d/${id}/view`, src: `https://drive.google.com/file/d/${id}/preview` };
  }
  if (host === 'w.soundcloud.com' && u.searchParams.get('url')) {
    const inner = u.searchParams.get('url');
    if (/^https:\/\/(www\.|m\.)?soundcloud\.com\//.test(inner)) return embed(inner);
    return { kind: 'soundcloud', name: 'SoundCloud', id: slugId(inner), href: u.href, audio: true, src: u.href };
  }
  if (host === 'open.spotify.com') {
    const m = path.match(/\/(track|album|playlist|episode|show|artist)\/(\w{16,})/);
    if (m) return { kind: 'spotify', name: 'Spotify', id: m[2], href: `https://open.spotify.com/${m[1]}/${m[2]}`, audio: true, src: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  if (host === 'soundcloud.com' || host === 'on.soundcloud.com') {
    const href = u.origin + path;
    return { kind: 'soundcloud', name: 'SoundCloud', id: path, href, audio: true,
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(href)}&auto_play=true&color=%23e9e9e7&hide_related=true&show_comments=false&show_teaser=false&visual=false` };
  }
  if (MOVIE.test(path)) return { kind: 'file', name: host, id: slugId(path), href: u.href, src: u.href };
  if (SOUND.test(path)) return { kind: 'audio', name: host, id: slugId(path), href: u.href, src: u.href, audio: true };
  return { kind: 'link', name: host, href: u.href };
}

const slugId = (s) => String(s).replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(-60);
/** 90, 90s, 1m30s, 1h2m3s → секунды */
const seconds = (v) => { const m = String(v || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
