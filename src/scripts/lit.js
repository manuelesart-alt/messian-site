/** На телефоне нет курсора: цветом горит то окно, которое ближе к середине экрана. */
export function lit(list, sideways = false) {
  if (!list || matchMedia('(hover: hover) and (min-width: 60rem)').matches) return;
  const items = [...list.children]; let wait = 0;
  const light = () => {
    wait = 0;
    const mid = sideways ? innerWidth / 2 : innerHeight * .48, area = list.getBoundingClientRect();
    const near = items.map((el) => { const r = el.getBoundingClientRect(); return Math.abs(sideways ? r.left + r.width / 2 - mid : r.top + r.height / 2 - mid); });
    const best = near.indexOf(Math.min(...near)), on = area.top < innerHeight * .72 && area.bottom > innerHeight * .3;
    items.forEach((el, i) => el.classList.toggle('on', on && i === best));
  };
  const ask = () => { wait ||= requestAnimationFrame(light); };
  for (const x of [list, window]) x.addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask); light();
  // окна за краем ряда браузер начал бы грузить только после листания: просим их, когда ряд уже близко
  if (sideways) new IntersectionObserver((seen, eye) => {
    if (!seen.some((x) => x.isIntersecting)) return;
    eye.disconnect(); for (const img of list.querySelectorAll('img')) img.loading = 'eager';
  }, { rootMargin: '100% 0px' }).observe(list);
}
