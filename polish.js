// Visual polish: page transitions, image skeletons, section moods, playlist styles, artist photo sizes.
import { artistPhoto } from './bodoApi.js?v=19';
const view = document.getElementById('view'), root = document.documentElement;
const size = (u, n) => u.replace(/(dzcdn\.net\/.*\/)\d+x\d+(-)/, `$1${n}x${n}$2`);
function image(i) {
  const n = i.closest('.hero') ? 1000 : i.closest('.av') ? 250 : 0; // Deezer serves any square size
  if (n && size(i.src, n) !== i.src) i.src = size(i.src, n);
  if (i.complete) return;
  i.classList.add('wait');
  const done = () => i.classList.remove('wait');
  i.addEventListener('load', done, { once: true }); i.addEventListener('error', done, { once: true });
}
let page = '';
function paint() {
  view.querySelectorAll('img:not([data-seen])').forEach(i => { i.dataset.seen = 1; image(i); });
  for (const c of view.querySelectorAll('.mc:not([data-type])')) c.dataset.type = /daily/i.test(c.textContent) ? 'daily' : /discover/i.test(c.textContent) ? 'discover' : /new|جديد/i.test(c.textContent) ? 'new' : 'mood';
  const hero = view.querySelector('.hero'), name = hero?.querySelector('h2')?.textContent;
  const face = hero?.querySelector('img.c:not([data-hd])');
  if (face) { face.dataset.hd = 1; artistPhoto(name).then(u => { if (u && face.isConnected) face.src = size(u, 1000); }).catch(() => {}); }
  const tab = document.querySelector('#nav button.on')?.dataset.go || 'home';
  root.dataset.view = hero ? 'detail' : tab;
  const now = root.dataset.view + (name || view.querySelector('h2')?.textContent || '');
  if (now !== page && !view.querySelector(':scope > .ld')) { page = now; view.animate?.(root.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches ? [] : [{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: 'ease-out' }); }
}
new MutationObserver(paint).observe(view, { childList: true, subtree: true }); paint();

// Cards drawn as divs must work from a keyboard and a screen reader too.
function reach() {
  for (const e of view.querySelectorAll('[data-act]:not(button,a,input,[tabindex]),[data-go]:not(button,a,input,[tabindex])')) {
    e.tabIndex = 0; // a card with its own buttons inside is a group, not a button
    e.setAttribute('role', e.querySelector('button') ? 'group' : 'button');
  }
}
new MutationObserver(reach).observe(view, { childList: true, subtree: true }); reach();
view.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[tabindex][data-act],[tabindex][data-go]')) { e.preventDefault(); e.target.click(); }
});
