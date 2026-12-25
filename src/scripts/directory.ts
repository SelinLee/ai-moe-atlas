import type { SearchResult } from '../lib/directory';
import { renderCard, type CardData } from './resource-card';
import { isWhaleTopic } from '../lib/search-text';
import { isVideoId, normalizeSearch, searchDirectory } from '../lib/directory-search.mjs';
import { quickLookup, type QuickPage } from './directory-quick';

const form = document.querySelector<HTMLFormElement>('.directory-form')!;
const box = form.elements.namedItem('q') as HTMLInputElement;
const area = document.getElementById('directory-results')!;
const list = area.querySelector('ul')!;
const status = area.querySelector('[role=status]')!;
const title = document.getElementById('directory-title')!;
const categoryPage = document.querySelector<HTMLAnchorElement>('#directory-category-page')!;
const chartLink = document.querySelector<HTMLAnchorElement>('#directory-chart')!;
const more = document.querySelector<HTMLButtonElement>('#directory-more')!;
const retry = document.querySelector<HTMLButtonElement>('#directory-retry')!;
const clear = document.querySelector<HTMLAnchorElement>('#directory-clear')!;
const whaleEntrance = document.getElementById('directory-whale')!;
const songEntrance = document.querySelector<HTMLElement>('[data-reading-topic="song"]')!;
const riceEntrance = document.querySelector<HTMLElement>('[data-reading-topic="rice"]')!;
const editionLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-revision-link]')].map(link => ({
  link, terms: new Set<string>(JSON.parse(link.dataset.terms!)),
}));
const tabs = [...document.querySelectorAll<HTMLAnchorElement>('.directory-sidebar a')];
const scopes = new Map(tabs.map(tab => [tab.dataset.scope!, {
  label: tab.getAttribute('aria-label') ?? tab.textContent.trim(),
  page: tab.href,
  short: tab.querySelector('.scope-short')?.textContent,
}]));
const cardTemplate = document.querySelector<HTMLTemplateElement>('#directory-card-template')!;
const pageSize = Number(area.dataset.pageSize);
const indexURL = new URL(area.dataset.index!, location.href);
const names = new Set<string>(JSON.parse(document.getElementById('directory-names')!.textContent!));
let index: Promise<SearchResult[]> | undefined;
let shortcut: {query: string; next: NonNullable<QuickPage['next']>} | undefined;
let category = '', revision = 0, ranked = false;
let matches: SearchResult[] | undefined;
// Astro can emit a module script alongside the first server-rendered card.
let shown = list.querySelectorAll(':scope > li').length;
let total = Number(area.dataset.total);

async function requestJSON(url: URL) {
  const response = await fetch(url, {mode: 'same-origin', signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function loadIndex() {
  return index ??= requestJSON(indexURL).then((rows: SearchResult[]) => {
    if (!Array.isArray(rows) || rows.length !== Number(area.dataset.total) ||
        !rows.every(row => typeof row?.keywords === 'string' && Array.isArray(row.categories))) {
      throw new Error('Invalid directory index');
    }
    return rows;
  }).catch(error => {
    index = undefined;
    throw error;
  });
}

const quickSearch = quickLookup({
  pageSize, revision: indexURL.searchParams.get('v')!,
  validCategory: category => scopes.has(category), browse,
  fetchBucket(key) {
    const url = new URL('quick/' + key + '.json', indexURL);
    url.search = indexURL.search;
    // The source rows can stay identical across a search format change.
    url.searchParams.set('format', '2');
    return requestJSON(url);
  },
});

function currentScope() {
  return ranked ? 'ranked' : category || 'all';
}

async function browse(offset: number, scope = currentScope(), expected?: number) {
  const url = new URL('browse/' + scope + '-' + Math.floor(offset / pageSize) + '.json', indexURL);
  url.search = indexURL.search;
  const data = await requestJSON(url);
  if (data?.revision !== indexURL.searchParams.get('v') || data.scope !== scope || data.offset !== offset ||
      !Number.isSafeInteger(data.total) || data.total < offset || (expected !== undefined && data.total !== expected) ||
      !Array.isArray(data.items) || data.items.length !== Math.min(data.total - offset, pageSize)) {
    throw new Error('Incompatible directory page');
  }
  return data as { total: number; items: CardData[] };
}

function urlFor(scope: string, query: string, sortByLikes = ranked) {
  const url = new URL(form.action);
  if (scope) url.searchParams.set('category', scope);
  if (scope === 'animation' && sortByLikes) url.searchParams.set('sort', 'likes');
  if (query.trim()) url.searchParams.set('q', query.trim());
  return url;
}

function appendResults(batch: CardData[]) {
  const fragment = document.createDocumentFragment();
  for (const row of batch) {
    const kind = category || row.categories[0];
    fragment.append(renderCard(cardTemplate, row, kind, scopes.get(kind)!.short!, area.dataset.likes!));
  }
  list.append(fragment);
  shown += batch.length;
  more.hidden = shown >= total;
  const empty = editionLinks.some(({link}) => !link.hidden) ? area.dataset.related : area.dataset.empty;
  status.textContent = total ? `${total} ${area.dataset.units}` : empty!;
  if (ranked && total) status.textContent += ' · ' + area.dataset.snapshot;
}

async function refresh(keepFirstPage = false) {
  const request = ++revision;
  const params = new URLSearchParams(location.search);
  category = params.get('category') ?? '';
  if (!scopes.has(category)) category = '';
  ranked = category === 'animation' && params.get('sort') === 'likes';
  box.value = (params.get('q') ?? '').slice(0, box.maxLength);
  const query = normalizeSearch(box.value.trim());
  for (const {link, terms} of editionLinks) {
    link.hidden = !['','characters','sources'].includes(category) || !terms.has(query);
  }
  whaleEntrance.hidden = !isWhaleTopic(query);
  songEntrance.hidden = !/人是[猫貓]|人は猫|humans\s+are\s+cats/.test(query);
  riceEntrance.hidden = !/白[饭飯米]|白いご飯|白ご飯|plain rice/.test(query);
  const current = scopes.get(category)!;
  title.textContent = ranked ? area.dataset.chart! : current.label;
  chartLink.hidden = category !== 'animation';
  chartLink.href = urlFor('animation', box.value, !ranked).href;
  chartLink.textContent = ranked ? area.dataset.allVideos! : area.dataset.chart!;
  categoryPage.hidden = !category;
  const destination = new URL(current.page);
  if (query && !['songs', 'references'].includes(category)) destination.searchParams.set('q', box.value.trim());
  categoryPage.href = destination.href;
  clear.hidden = !query;
  clear.href = urlFor(category, '').href;
  for (const tab of tabs) {
    tab.href = urlFor(tab.dataset.scope!, box.value).href;
    if (tab.dataset.scope === category) tab.setAttribute('aria-current','true');
    else tab.removeAttribute('aria-current');
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.language-switch a')) link.search = location.search;
  retry.hidden = true;
  matches = undefined;
  shortcut = undefined;
  more.disabled = false;
  if (keepFirstPage && !query && !category) {
    more.hidden = shown >= Number(area.dataset.total);
    return;
  }
  more.hidden = true;
  list.replaceChildren();
  shown = 0;
  status.textContent = area.dataset.loading!;
  try {
    if (!query) {
      const batch = await browse(0);
      if (request !== revision) return;
      total = batch.total;
      appendResults(batch.items);
      return;
    }
    // A missing or stale shortcut always falls back to the canonical index.
    if (!index && (names.has(query) || isVideoId(query))) {
      const batch = await quickSearch(query, currentScope()).catch(() => undefined);
      if (request !== revision) return;
      if (batch) {
        if (batch.next) shortcut = {query, next: batch.next};
        total = batch.total;
        appendResults(batch.items);
        return;
      }
    }
    const rows = await loadIndex();
    if (request !== revision) return;
    matches = searchDirectory(rows, query, category, ranked);
    total = matches.length;
    appendResults(matches.slice(0, pageSize));
  } catch {
    if (request !== revision) return;
    status.textContent = area.dataset.failure!;
    retry.hidden = false;
  }
}

function navigate(url: URL) {
  if (url.href !== location.href) history.pushState(null, '', url);
  refresh();
  if (area.getBoundingClientRect().top < 0) area.scrollIntoView({block:'start'});
}

for (const tab of tabs) {
  tab.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(urlFor(tab.dataset.scope!, box.value));
  });
}
form.addEventListener('submit', event => {
  event.preventDefault();
  navigate(urlFor(category, box.value));
});
chartLink.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(urlFor('animation', box.value, !ranked));
});
clear.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(new URL(clear.href));
  box.focus();
});
async function showMore() {
  const request = revision;
  more.disabled = true;
  retry.hidden = true;
  try {
    if (!matches && shortcut) {
      const {query, next} = shortcut;
      const page = await next(shown).catch(() => undefined);
      if (request !== revision) return;
      if (page) {
        appendResults(page);
        return;
      }
      const rows = await loadIndex();
      if (request !== revision) return;
      const all = searchDirectory(rows, query, category, ranked);
      if (all.length !== total) throw new Error('Directory changed');
      matches = all;
    }
    const items = matches ? matches.slice(shown, shown + pageSize) : (await browse(shown, currentScope(), total)).items;
    if (request === revision) appendResults(items);
  } catch {
    if (request === revision) {
      status.textContent = area.dataset.failure!;
      retry.hidden = false;
      more.hidden = true;
    }
  } finally {
    if (request === revision) more.disabled = false;
  }
}
more.addEventListener('click', showMore);
retry.addEventListener('click', () => shown ? showMore() : refresh());
window.addEventListener('popstate', () => refresh());
refresh(true);
