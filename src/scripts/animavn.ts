const root = document.querySelector<HTMLElement>('.expressions')!;
const controls = root.querySelector<HTMLElement>('.filter')!;
const input = controls.querySelector('input')!;
const total = controls.querySelector('output')!;
const groups = [...root.querySelectorAll<HTMLElement>('[data-person]')];
const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-expression]')];
const normalized = (value: string) => value.normalize('NFKC').trim().toLowerCase();

function filter() {
  const words = normalized(input.value).split(/\s+/);
  for (const link of links) {
    const keywords = normalized(link.dataset.words!);
    link.hidden = !words.every(word => keywords.includes(word));
  }
  for (const group of groups) group.hidden = !group.querySelector('[data-expression]:not([hidden])');
  const count = links.filter(link => !link.hidden).length;
  total.value = count ? count + ' / ' + links.length : total.dataset.empty!;
}
function clearFilter() {
  input.value = '';
  filter();
}
controls.hidden = false;
input.addEventListener('input', filter);
controls.querySelector('button')!.addEventListener('click', () => { clearFilter(); input.focus(); });
root.querySelectorAll('.people a').forEach(link => link.addEventListener('click',clearFilter));
filter();

const dialog = root.querySelector('dialog')!;
const status = dialog.querySelector<HTMLElement>('[role=status]')!;
const heading = dialog.querySelector('h2')!;
const author = dialog.querySelector<HTMLAnchorElement>('[data-author]')!;
const original = dialog.querySelector<HTMLAnchorElement>('[data-original]')!;
let picture = dialog.querySelector('img')!;
let current: HTMLAnchorElement;

function show(link: HTMLAnchorElement) {
  current = link;
  const set = link.closest<HTMLElement>('[data-person]')!;
  const label = set.dataset.person + ' · ' + link.dataset.label;
  heading.textContent = label;
  author.textContent = set.dataset.credits + ' · ' + link.dataset.size;
  author.href = set.querySelector<HTMLAnchorElement>('[data-terms]')!.href;
  author.target = '_blank';
  author.rel = 'noopener noreferrer';
  original.href = link.href;
  status.textContent = status.dataset.loading!;
  // Keep a slow request from replacing the expression selected more recently.
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.hidden = true;
  img.alt = label;
  picture.replaceWith(img);
  picture = img;
  img.onload = () => {
    if (picture !== img) return;
    status.textContent = '';
    img.hidden = false;
  };
  img.onerror = () => {
    if (picture === img) status.textContent = status.dataset.error!;
  };
  img.src = link.dataset.image!;
  if (!dialog.open) dialog.showModal();
}

function move(delta: number) {
  const siblings = [...current.closest('section')!.querySelectorAll<HTMLAnchorElement>('[data-expression]:not([hidden])')];
  if (siblings.length) show(siblings[(siblings.indexOf(current) + delta + siblings.length) % siblings.length]);
}
for (const link of links) link.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0 || !dialog.showModal) return;
  e.preventDefault();
  show(link);
});
dialog.querySelector('[data-prev]')!.addEventListener('click', () => move(-1));
dialog.querySelector('[data-next]')!.addEventListener('click', () => move(1));
dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close());
dialog.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') move(-1);
  if (e.key === 'ArrowRight') move(1);
});
export {};
