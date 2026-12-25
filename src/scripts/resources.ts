import type { ResourceRow } from '../lib/resource-pages';
import { matchResources, pageOf, unpackRows } from '../lib/resource-paging.mjs';
import { resourceLoader } from './resource-loader';
import { normalizeSearch, searchText } from '../lib/search-text';
const categorySelect = document.querySelector<HTMLSelectElement>('#resource-category')!;
const heading = document.querySelector<HTMLElement>('#resource-heading')!;
const compactType = document.querySelector<HTMLSelectElement>('#resource-type-compact')!;
const typeFilters = [...document.querySelectorAll<HTMLButtonElement>('[data-resource-type-filter]')];
const typeGroups = [...document.querySelectorAll<HTMLElement>('[data-resource-type-group]')];
const intros = [...document.querySelectorAll<HTMLElement>('[data-resource-intro]')];
const input = document.querySelector<HTMLInputElement>('#resource-search')!;
const sort = document.querySelector<HTMLSelectElement>('#resource-sort')!;
const sortLabel = document.querySelector<HTMLElement>('#resource-sort-label')!;
const list = document.querySelector<HTMLElement>('#resource-list')!;
const countOutput = document.querySelector<HTMLElement>('#resource-count')!;
const empty = document.querySelector<HTMLElement>('#resource-empty')!;
const archive = document.querySelector<HTMLDetailsElement>('#like-evidence');
const pending = document.querySelector<HTMLDetailsElement>('#pending-animation-evidence');
const pendingCount = document.querySelector<HTMLElement>('#pending-animation-count');
const pendingRows = [...document.querySelectorAll<HTMLElement>('[data-pending-search]')];
const pendingSearch = pendingRows.map(row => searchText(row.dataset.pendingSearch ?? ''));
const source = document.getElementById('resource-rows')!;
const table = JSON.parse(source.textContent!);
const rows: ResourceRow[] = unpackRows(table);
const pageSize = Number(source.dataset.size);
const loader = resourceLoader(list, source, rows, pageSize, table.names);
const pagers = [...document.querySelectorAll<HTMLElement>('.resource-pager')];
const summary = document.getElementById('resource-summary')!;
const total = document.getElementById('resource-total')!;
const message = document.getElementById('resource-message')!;
const errorPanel = document.getElementById('resource-error')!;
let category = 'all', type = 'all', request = 0;
let typing = false;

function activeTypeGroup() {
  return typeGroups.find(group => group.dataset.resourceTypeGroup === category);
}

function readURL() {
  const params = new URLSearchParams(location.search);
  categorySelect.value = params.get('category') ?? 'all';
  category = categorySelect.value || 'all';
  const group = activeTypeGroup();
  type = typeFilters.find(button => group?.contains(button) && button.dataset.resourceTypeFilter === params.get('type'))?.dataset.resourceTypeFilter ?? 'all';
  sort.value = category === 'animation' && params.get('sort') === 'recent' ? 'recent' : 'likes';
  input.value = (params.get('q') ?? '').slice(0, 200);
  if (archive && location.hash === '#like-evidence') archive.open = true;
  if (pending && location.hash === '#pending-animation-evidence') pending.open = true;
}

function syncLanguageLinks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.language-switch a')) {
    link.search = location.search;
    link.hash = location.hash;
  }
}

function pageURL(page: number) {
  const url = new URL(location.href);
  url.hash = '';
  if (page > 1) url.searchParams.set('page', String(page));
  else url.searchParams.delete('page');
  return url;
}

function showControls(terms: string[]) {
  const group = activeTypeGroup();
  const introCategory = category === 'all' ? 'default' : category;
  for (const intro of intros) intro.hidden = intro.dataset.resourceIntro !== introCategory;
  for (const typeGroup of typeGroups) typeGroup.hidden = typeGroup !== group;
  compactType.hidden = !group;
  if (group) {
    compactType.setAttribute('aria-label', group.getAttribute('aria-label')!);
    if (compactType.dataset.group !== category) {
      const options = [...group.querySelectorAll('button')].map(b => new Option(b.firstChild!.textContent!.trim(), b.dataset.resourceTypeFilter));
      compactType.replaceChildren(...options);
      compactType.dataset.group = category;
    }
    compactType.value = type;
  }
  sortLabel.hidden = category !== 'animation';
  if (archive) archive.hidden = category !== 'all' && category !== 'animation';
  if (pending && pendingCount) {
    for (const [i, row] of pendingRows.entries()) row.hidden = !terms.every(term => pendingSearch[i].includes(term));
    const matches = pendingRows.filter(row => !row.hidden).length;
    pending.hidden = (category !== 'all' && category !== 'animation') || matches === 0;
    pendingCount.textContent = String(matches);
    if (terms.length && !pending.hidden) pending.open = true;
  }
  categorySelect.value = category;
  heading.textContent = category === 'all' ? heading.dataset.title! : categorySelect.selectedOptions[0].dataset.title!;
  list.classList.toggle('filtered-category', category !== 'all');
  for (const button of typeFilters) {
    const selected = button.dataset.resourceTypeFilter === (group?.contains(button) ? type : 'all');
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
}

function showPagers(page: number, pages: number) {
  for (const pager of pagers) {
    pager.hidden = pages < 2;
    const select = pager.querySelector('select')!;
    if (select.options.length !== pages) {
      select.replaceChildren(...Array.from({length: pages}, (_, i) => new Option(String(i+1), String(i+1))));
    }
    select.value = String(page);
    select.hidden = false;
    pager.querySelector<HTMLElement>('[data-current]')!.hidden = true;
    pager.querySelector('[data-pages]')!.textContent = String(pages);
    for (const link of pager.querySelectorAll('a')) {
      const n = link.rel === 'next' ? page + 1 : page - 1;
      const disabled = n < 1 || n > pages;
      link.setAttribute('aria-disabled', String(disabled));
      if (disabled) link.removeAttribute('href');
      else link.href = pageURL(n).href;
    }
  }
}

async function render(move = false, debounce = false): Promise<void> {
  const id = ++request;
  const current = () => id === request;
  const terms = normalizeSearch(input.value.trim()).split(/\s+/).filter(Boolean);
  const hash = location.hash.slice(1);
  const target = hash ? rows.findIndex(r => r.id === hash || r.aliases?.includes(hash)) : -1;
  showControls(terms);
  syncLanguageLinks();
  errorPanel.hidden = empty.hidden = true;
  message.textContent = message.dataset.loading!;
  message.hidden = false;
  total.hidden = true;
  list.setAttribute('aria-busy', 'true');
  list.hidden = true;
  for (const pager of pagers) pager.hidden = true;
  try {
    if (debounce && terms.length) {
      await new Promise(resolve => setTimeout(resolve, 150));
      if (!current()) return;
    }
    const keywords = terms.length ? await loader.searchIndex(terms) : [];
    if (!current()) return;
    const matches = matchResources(rows, {category, type, sort: sort.value, terms}, keywords);
    // Old bookmarks can point at a record that has since moved to a
    // different category. Preserve valid filters, but prefer an explicit ID.
    if (target >= 0 && !matches.includes(target)) {
      const url = new URL(location.href);
      url.searchParams.set('category', rows[target].category);
      for (const param of ['q', 'type', 'sort', 'page']) url.searchParams.delete(param);
      history.replaceState(null, '', url);
      readURL();
      return render();
    }
    const requested = new URLSearchParams(location.search).get('page');
    const {page, pages, items} = pageOf(matches, pageSize, requested, target);
    const unchanged = items.length === list.children.length &&
      items.every((i: number, j: number) => rows[i].id === list.children[j].id);
    if (!unchanged) {
      const cards = await loader.articles(items, current);
      if (!current()) return;
      list.replaceChildren(...cards);
    }
    list.dataset.page = String(page);
    list.hidden = !matches.length;
    message.hidden = true;
    countOutput.textContent = String(matches.length);
    total.hidden = false;
    empty.hidden = !!matches.length || Boolean(pending && terms.length && !pending.hidden);
    if (requested && !hash && requested !== String(page)) history.replaceState(null, '', pageURL(page));
    showPagers(page, pages);
    syncLanguageLinks();
    list.querySelector('[data-current-record]')?.removeAttribute('data-current-record');
    const article = hash && document.getElementById(hash)?.closest('article');
    if (article) {
      article.setAttribute('data-current-record', '');
      article.scrollIntoView({block:'start', behavior:'instant'});
    } else if (move) {
      summary.focus({preventScroll:true});
      summary.scrollIntoView({block:'start', behavior:'instant'});
    }
  } catch {
    if (!current()) return;
    message.textContent = message.dataset.error!;
    errorPanel.hidden = false;
  } finally {
    if (current()) list.setAttribute('aria-busy', 'false');
  }
}

function changeFilters(replace = false, debounce = false) {
  const url = pageURL(1);
  for (const [key, value] of [['category', category === 'all' ? '' : category], ['type', type === 'all' ? '' : type],
    ['sort', sort.value === 'recent' ? 'recent' : ''], ['q', input.value.trim()]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
  render(false, debounce);
}

function goToPage(url: URL) {
  history.pushState(null, '', url);
  render(true);
}

for (const pager of pagers) {
  pager.querySelector('select')!.addEventListener('change', event => {
    goToPage(pageURL(Number((event.target as HTMLSelectElement).value)));
  });
  for (const link of pager.querySelectorAll('a')) link.addEventListener('click', event => {
    if (!link.hasAttribute('href') || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    goToPage(new URL(link.href));
  });
}
categorySelect.addEventListener('change', () => {
  category = categorySelect.value;
  type = 'all';
  sort.value = 'likes';
  changeFilters();
});
for (const button of typeFilters) button.addEventListener('click', () => {
  type = button.dataset.resourceTypeFilter!;
  changeFilters();
});
compactType.addEventListener('change', () => {
  type = compactType.value;
  changeFilters();
});
input.maxLength = 200;
input.addEventListener('input', () => {
  changeFilters(typing, true);
  typing = true;
});
input.addEventListener('blur', () => { typing = false; });
sort.addEventListener('change', () => changeFilters());
document.getElementById('resource-reset')!.addEventListener('click', () => {
  category = type = 'all';
  sort.value = 'likes';
  input.value = '';
  changeFilters();
});
document.getElementById('resource-retry')!.addEventListener('click', () => render());
window.addEventListener('popstate', () => {
  typing = false;
  readURL();
  render();
});
document.getElementById('resource-controls')!.hidden = false;
readURL();
render();
