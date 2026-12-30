/** Плеер загружается только по нажатию: до этого сторонних скриптов и трекеров на странице нет. */
const media = 'iframe, video, audio';

function stop(box) {
  const slot = box.matches('[data-slot]') ? box : box.querySelector('[data-slot]');
  if (!slot?.querySelector(media)) return;
  slot.replaceChildren(); box.classList.remove('on');
  if (slot.classList.contains('box')) slot.hidden = true;
  for (const a of box.querySelectorAll('[aria-expanded]')) a.setAttribute('aria-expanded', 'false');
}

function start(box, link) {
  const slot = box.querySelector('[data-slot]') ?? box, { src, kind, title } = link.dataset;
  let node;
  if (kind === 'file' || kind === 'audio') {
    node = document.createElement(kind === 'file' ? 'video' : 'audio');
    node.controls = node.autoplay = node.playsInline = true;
  } else {
    node = document.createElement('iframe');
    node.allowFullscreen = true; node.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'; node.referrerPolicy = 'strict-origin-when-cross-origin';
  }
  node.dataset.kind = kind; node.title = title || ''; node.src = src;
  slot.replaceChildren(node); slot.hidden = false; box.classList.add('on');
  for (const a of box.querySelectorAll('[aria-expanded]')) a.setAttribute('aria-expanded', 'true');
  node.tabIndex = 0; node.focus({ preventScroll: true });
}

export function players() {
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('[data-play]');
    if (!link?.dataset.src || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const box = (link.dataset.play && document.getElementById(link.dataset.play)) || link.closest('[data-player]');
    if (!box) return;
    e.preventDefault();
    const playing = Boolean(box.querySelector(media));
    // одновременно звучит что-то одно
    for (const other of document.querySelectorAll('[data-player]')) stop(other);
    if (playing) return;
    const go = () => start(box, link);
    // окно работы плавно превращается в экран, где браузер это умеет
    if (box.dataset.player === 'morph' && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const change = document.startViewTransition(go);
      // на телефоне высота окна меняется вместе с адресной строкой, и переход может прерваться: плеер уже на месте
      change.ready.catch(() => {});
      change.finished.catch(() => {}).then(() => reveal(box));
    } else { go(); reveal(box); }
  });
}
function reveal(box) {
  const r = box.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) (box.querySelector('[data-slot]') ?? box).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
