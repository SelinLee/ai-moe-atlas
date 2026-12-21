import type { SearchResult } from '../lib/directory';
import { renderCard } from './resource-card';
import { normalizeSearch, isWhaleTopic } from '../lib/search-text';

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
const tabs = [...document.querySelectorAll<HTMLAnchorElement>('.directory-sidebar a')];
const scopes = new Map(tabs.map(tab => [tab.dataset.scope!, {
  label: tab.getAttribute('aria-label') ?? tab.textContent.trim(),
  page: tab.href,
  short: tab.querySelector('.scope-short')?.textContent,
}]));
const cardTemplate = document.querySelector<HTMLTemplateElement>('#directory-card-template')!;
const pageSize = Number(area.dataset.pageSize);
let index: Promise<SearchResult[]> | undefined;
let category = '', revision = 0, ranked = false;
let matches: SearchResult[] = [], shown = list.children.length;

function loadIndex() {
  return index ??= fetch(area.dataset.index!).then(response => {
    if (!response.ok) throw new Error(String(response.status));
    return response.json() as Promise<SearchResult[]>;
  }).catch(error => {
    index = undefined;
    throw error;
  });
}

function urlFor(scope: string, query: string, sortByLikes = ranked) {
  const url = new URL(form.action);
  if (scope) url.searchParams.set('category', scope);
  if (scope === 'animation' && sortByLikes) url.searchParams.set('sort', 'likes');
  if (query.trim()) url.searchParams.set('q', query.trim());
  return url;
}

function appendResults() {
  const batch = matches.slice(shown, shown + pageSize);
  const fragment = document.createDocumentFragment();
  for (const row of batch) {
    const kind = category || row.categories[0];
    fragment.append(renderCard(cardTemplate, row, kind, scopes.get(kind)!.short!, area.dataset.likes!));
  }
  list.append(fragment);
  shown += batch.length;
  more.hidden = shown >= matches.length;
}

async function refresh(keepFirstPage = false) {
  const request = ++revision;
  const params = new URLSearchParams(location.search);
  category = params.get('category') ?? '';
  if (!scopes.has(category)) category = '';
  ranked = category === 'animation' && params.get('sort') === 'likes';
  box.value = (params.get('q') ?? '').slice(0, box.maxLength);
  const query = normalizeSearch(box.value.trim());
  whaleEntrance.hidden = !isWhaleTopic(query);
  songEntrance.hidden = !/人是[猫貓]|人は猫|humans\s+are\s+cats/.test(query);
  riceEntrance.hidden = !/白[饭飯米]|白いご飯|白ご飯|plain rice/.test(query);
  const current = scopes.get(category)!;
  title.textContent = ranked ? area.dataset.chart! : current.label;
  chartLink.hidden = category !== 'animation';
  chartLink.href = urlFor('animation', box.value, !ranked).href;
  chartLink.textContent = ranked ? area.dataset.allVideos! : area.dataset.chart!;
  categoryPage.hidden = !category;
  categoryPage.href = current.page;
  clear.hidden = !query;
  clear.href = urlFor(category, '').href;
  for (const tab of tabs) {
    tab.href = urlFor(tab.dataset.scope!, box.value).href;
    if (tab.dataset.scope === category) tab.setAttribute('aria-current','true');
    else tab.removeAttribute('aria-current');
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.language-switch a')) link.search = location.search;
  retry.hidden = true;
  if (keepFirstPage && !query && !category) {
    more.hidden = shown >= Number(area.dataset.total);
    return;
  }
  more.hidden = true;
  list.replaceChildren();
  shown = 0;
  status.textContent = area.dataset.loading!;
  try {
    const rows = await loadIndex();
    if (request !== revision) return;
    const terms = query.split(/\s+/).filter(Boolean);
    matches = rows.filter(row =>
      (!category || row.categories.some(c => c === category)) && terms.every(term => row.keywords.includes(term)));
    if (ranked) {
      matches = matches.filter(row => row.ranking).sort((a,b) => a.ranking!.place - b.ranking!.place);
    } else if (query) {
      const rank = (row: SearchResult) => {
        const name = normalizeSearch(row.title);
        return name === query ? 0 : name.includes(query) ? 1 : 2;
      };
      matches.sort((a, b) => rank(a) - rank(b));
    }
    status.textContent = matches.length ? `${matches.length} ${area.dataset.units}` : area.dataset.empty!;
    if (ranked && matches.length) status.textContent += ' · ' + area.dataset.snapshot;
    appendResults();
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
more.addEventListener('click', async () => {
  const request = revision;
  more.disabled = true;
  try {
    // The first page is already in the static HTML on a fresh, unfiltered visit.
    if (!matches.length) {
      const rows = await loadIndex();
      if (request !== revision) return;
      matches = rows;
    }
    appendResults();
  } catch {
    if (request === revision) {
      status.textContent = area.dataset.failure!;
      retry.hidden = false;
      more.hidden = true;
    }
  } finally {
    more.disabled = false;
  }
});
retry.addEventListener('click', () => refresh());
window.addEventListener('popstate', () => refresh());
refresh(true);
