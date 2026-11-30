import { sourcePlatform } from '../lib/source-platform';
import type { SearchResult } from '../lib/directory';

export type CardData = Omit<SearchResult, 'keywords' | 'action'>;
const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai'});

export function renderCard(cardTemplate: HTMLTemplateElement, row: CardData, kind: string, categoryLabel: string, likesLabel: string) {
  const item = cardTemplate.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
  item.dataset.kind = kind;
  const media = item.querySelector('.directory-art')!;
  const credit = item.querySelector<HTMLAnchorElement>('.directory-credit')!;
  if (row.image) {
    item.dataset.picture = '';
    const image = document.createElement('img');
    image.alt = '';
    image.width = 256;
    image.height = 160;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = row.image.src;
    media.prepend(image);
    credit.href = row.image.source;
    credit.textContent = row.image.credit;
    credit.hidden = false;
  }
  const coverTitle = item.querySelector<HTMLElement>('.cover-title')!;
  coverTitle.hidden = !!row.image;
  coverTitle.textContent = row.title;
  item.querySelector('.cover-category')!.textContent = categoryLabel;
  item.querySelector('.cover-platform')!.textContent = sourcePlatform(row.sourceHref);
  const format = item.querySelector<HTMLElement>('.cover-format')!;
  format.hidden = !row.mediaLabel;
  format.textContent = row.mediaLabel ?? '';
  item.querySelector<HTMLAnchorElement>('.directory-entry')!.href = row.sourceHref;
  item.querySelector('strong')!.textContent = row.title;
  item.querySelector('.directory-byline')!.textContent = row.by;
  if (row.ranking) {
    const metric = item.querySelector<HTMLElement>('.card-metric')!;
    const time = document.createElement('time');
    time.dateTime = row.ranking.observedAt;
    time.textContent = date.format(new Date(time.dateTime));
    metric.append(`♥ ${row.ranking.count.toLocaleString(document.documentElement.lang)} ${likesLabel} · `, time);
    metric.hidden = false;
  }
  const target = new URL(row.href, location.href);
  if (target.origin === location.origin && target.searchParams.has('category')) {
    target.searchParams.set('category', kind);
  }
  const action = item.querySelector<HTMLAnchorElement>('.directory-action')!;
  action.href = target.href;
  action.hidden = target.href === row.sourceHref;
  return item;
}
