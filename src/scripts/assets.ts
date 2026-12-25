import { normalizeSearch } from '../lib/search-text';

const search = document.querySelector<HTMLInputElement>('#asset-query')!;
const kind = document.querySelector<HTMLSelectElement>('#asset-kind')!;
const size = document.querySelector<HTMLSelectElement>('#asset-size')!;
const license = document.querySelector<HTMLSelectElement>('#asset-license')!;
const reset = document.querySelector<HTMLButtonElement>('#asset-reset')!;
const jump = document.querySelector<HTMLDetailsElement>('.pack-jumps')!;
const selectors = {kind, min: size, license};
const packs = [...document.querySelectorAll<HTMLElement>('.asset-section')].map(section => ({
  section,
  shortcut: jump.querySelector<HTMLAnchorElement>(`a[href="#${CSS.escape(section.id)}"]`)!.closest('li')!,
  matched: section.querySelector<HTMLElement>('[data-matching]')!,
  cards: [...section.querySelectorAll<HTMLElement>('.expression-card')],
}));
let typing = false;

function update(write?: 'pushState' | 'replaceState', hash = '') {
  const terms = normalizeSearch(search.value.trim()).split(/\s+/).filter(Boolean);
  let packCount = 0, artworkCount = 0;
  for (const {section, shortcut, matched, cards} of packs) {
    const eligible = !license.value || section.dataset.license === license.value;
    const fileTerms = terms.filter(term => !section.dataset.keywords!.includes(term));
    let visible = 0;
    for (const card of cards) {
      card.hidden = !eligible || (kind.value !== '' && card.dataset.kind !== kind.value)
        || Number(card.dataset.edge) < Number(size.value)
        || !fileTerms.every(term => card.dataset.label!.includes(term));
      if (!card.hidden) visible++;
    }
    section.hidden = shortcut.hidden = visible === 0;
    section.dataset.visible = String(visible);
    matched.textContent = visible === cards.length ? '' : visible + ' / ';
    if (visible) packCount++;
    artworkCount += visible;
  }
  jump.hidden = packCount === 0;
  document.getElementById('asset-count')!.textContent = String(artworkCount);
  document.getElementById('pack-count')!.textContent = String(packCount);
  document.getElementById('asset-empty')!.hidden = artworkCount > 0;
  if (write) {
    const url = new URL(location.href);
    const values = {q: search.value.trim(), kind: kind.value, min: size.value, license: license.value};
    for (const [key, value] of Object.entries(values)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    url.hash = hash;
    if (url.href !== location.href) history[write](null, '', url);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.language-switch a')) {
    link.search = location.search;
    link.hash = location.hash;
  }
}

function clear() {
  search.value = '';
  for (const select of Object.values(selectors)) select.value = '';
  typing = false;
}

function restore() {
  const params = new URLSearchParams(location.search);
  search.value = (params.get('q') ?? '').slice(0, search.maxLength);
  for (const [key, select] of Object.entries(selectors)) {
    select.value = params.get(key) ?? '';
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }
  typing = false;
  update();
  // A bookmarked file or pack should always win over obsolete filters.
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (target && target.closest('.asset-section') && target.closest('[hidden]')) {
    clear();
    update('replaceState', location.hash);
    target.scrollIntoView({block:'start'});
  }
}

for (const select of Object.values(selectors)) select.addEventListener('change', () => update('pushState'));
search.addEventListener('input', () => {
  update(typing ? 'replaceState' : 'pushState');
  typing = true;
});
search.addEventListener('blur', () => { typing = false; });
reset.addEventListener('click', () => {
  clear();
  update('pushState');
  search.focus();
});
window.addEventListener('popstate', restore);
document.getElementById('asset-filters')!.hidden = false;
restore();
