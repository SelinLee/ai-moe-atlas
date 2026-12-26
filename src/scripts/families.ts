import { normalizeSearch } from '../lib/search-text';

const filters = [...document.querySelectorAll<HTMLButtonElement>('[data-family-filter]')];
const cards = [...document.querySelectorAll<HTMLElement>('[data-baseline]')].map(card => ({
  card, members: [...card.querySelectorAll<HTMLElement>('[data-identity]')],
  versions: card.querySelector<HTMLDetailsElement>('.family-members'),
}));
const query = document.querySelector<HTMLInputElement>('#family-query')!;
const sheets = document.querySelector<HTMLSelectElement>('#family-sheets')!;
const count = document.getElementById('family-count')!;
const unit = document.getElementById('family-unit')!;
const empty = document.getElementById('family-empty')!;
let state = 'all', typing = false;

function update(write?: 'pushState' | 'replaceState') {
  const terms = normalizeSearch(query.value.trim()).split(/\s+/).filter(Boolean);
  const matches = cards.filter(({card, members, versions}) => {
    // Family words can match across the group. Artist and character terms
    // must refer to the same design, even when a family has many illustrators.
    const specific = terms.filter(term => !card.dataset.keywords!.includes(term));
    let hits = 0;
    for (const member of members) {
      member.hidden = !specific.every(term => member.dataset.identity!.includes(term));
      if (!member.hidden) hits++;
    }
    if (versions) {
      versions.querySelector('summary span')!.textContent = String(hits);
      if (specific.length && hits) {
        versions.open = true;
        versions.dataset.revealed = '';
      } else if ('revealed' in versions.dataset) {
        versions.open = false;
        delete versions.dataset.revealed;
      }
    }
    const matchesText = specific.length === 0 || hits > 0;
    const matchesSheets = !sheets.value || card.dataset.views?.split(' ').includes(sheets.value);
    card.hidden = !matchesText || !matchesSheets || (state !== 'all' && card.dataset.state !== state);
    return !card.hidden;
  });
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.familyFilter === state));
  count.textContent = String(matches.length);
  unit.textContent = matches.length === 1 ? unit.dataset.one! : unit.dataset.other!;
  empty.hidden = matches.length !== 0;
  if (write) {
    const url = new URL(location.href);
    for (const [key, value] of [['state', state === 'all' ? '' : state], ['views', sheets.value], ['q', query.value.trim()]]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    url.hash = '';
    if (location.href !== url.href) history[write](null, '', url);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.language-switch a')) {
    link.search = location.search;
    link.hash = location.hash;
  }
}

function restore() {
  const params = new URLSearchParams(location.search);
  state = filters.find(btn => btn.dataset.familyFilter === params.get('state'))?.dataset.familyFilter ?? 'all';
  query.value = (params.get('q') ?? '').slice(0, query.maxLength);
  const value = params.get('views');
  sheets.value = value === 'local' || value === 'external' ? value : '';
  typing = false;
  // Previously all ten external-only families were bookmarked as candidates.
  // Preserve those links until that combination has results of its own.
  if (state === 'candidate' && sheets.value === 'external' &&
      !cards.some(({card}) => card.dataset.state === 'candidate' && card.dataset.views?.includes('external')) &&
      cards.some(({card}) => card.dataset.state === 'portrait' && card.dataset.views?.includes('external'))) {
    state = 'portrait';
    const canonical = new URL(location.href);
    canonical.searchParams.set('state', state);
    history.replaceState(history.state, '', canonical);
  }
  update();
}

for (const button of filters) button.addEventListener('click', () => {
  state = button.dataset.familyFilter!;
  update('pushState');
});
sheets.addEventListener('change', () => update('pushState'));
query.addEventListener('input', () => {
  update(typing ? 'replaceState' : 'pushState');
  typing = true;
});
query.addEventListener('blur', () => { typing = false; });
document.getElementById('family-reset')!.addEventListener('click', () => {
  query.value = sheets.value = '';
  state = 'all';
  update('pushState');
  query.focus();
});
window.addEventListener('popstate', restore);
document.getElementById('family-filters')!.hidden = false;
restore();
