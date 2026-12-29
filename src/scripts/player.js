/** Плеер загружается только по нажатию: до этого сторонних скриптов и трекеров на странице нет. */
export function players(root = document) {
  root.querySelectorAll('[data-play]').forEach((el) => el.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const box = document.getElementById(el.dataset.play) ?? el.closest('[data-player]');
    if (!box) return;
    e.preventDefault();
    if (box.querySelector('iframe, video, audio')) { box.hidden = !box.hidden; el.setAttribute('aria-expanded', String(!box.hidden)); return; }
    const { src, kind, title } = el.dataset; let node;
    if (kind === 'file' || kind === 'audio') { node = document.createElement(kind === 'file' ? 'video' : 'audio'); node.controls = node.autoplay = node.playsInline = true; node.src = src; }
    else {
      node = document.createElement('iframe'); node.src = src; node.title = title || ''; node.allowFullscreen = true;
      node.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'; node.referrerPolicy = 'strict-origin-when-cross-origin';
    }
    const slot = box.querySelector('[data-slot]') ?? box; slot.replaceChildren(node); box.hidden = false; box.classList.add('on'); el.setAttribute('aria-expanded', 'true');
    node.focus?.({ preventScroll: true });
  }));
}
