/** Картинка не пришла с первого раза (моргнула связь): просим её ещё дважды, иначе окно осталось бы пустым до перезагрузки. */
export function images() {
  const again = (img) => {
    const n = Number(img.dataset.tries || 0) + 1, from = img.currentSrc || img.src;
    if (n > 2 || !from.startsWith('http')) return;
    img.dataset.tries = n;
    // адрес чуть другой: Safari и Firefox помнят неудачу и по прежнему адресу больше не ходят
    setTimeout(() => { const url = new URL(from); url.searchParams.set('again', n); img.removeAttribute('srcset'); img.src = url.href; }, 700 * 4 ** (n - 1));
  };
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') again(e.target); }, true);
  for (const img of document.images) if (img.complete && img.currentSrc && !img.naturalWidth) again(img);
}
