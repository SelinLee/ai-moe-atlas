import { coverDesign } from '../lib/cover-design';
import { sourcePlatform } from '../lib/source-platform';
import type { SearchResult } from '../lib/directory';

export type CardData = Omit<SearchResult, 'keywords' | 'action'>;
const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai'});

export function loadExternalCover(image: HTMLImageElement, src: string) {
  if (image.hasAttribute('src')) return;
  const card = image.closest<HTMLLIElement>('.directory-card')!;
  image.dataset.externalSrc = src;
  image.referrerPolicy = 'no-referrer';
  image.hidden = false;
  image.addEventListener('load', () => {
    delete image.dataset.externalSrc;
    delete card.dataset.palette;
    card.dataset.externalCoverLoaded = '';
    card.querySelector<HTMLElement>('.cover-scene')!.hidden = true;
    card.querySelector<HTMLElement>('.cover-title')!.hidden = true;
    card.querySelector<HTMLAnchorElement>('.directory-credit')!.hidden = false;
  }, { once: true });
  image.addEventListener('error', () => image.remove(), { once: true });
  image.src = src;
}

export function renderCard(cardTemplate: HTMLTemplateElement, row: CardData, kind: string, categoryLabel: string, likesLabel: string) {
  const item = cardTemplate.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
  item.dataset.kind = kind;
  const image = item.querySelector<HTMLImageElement>('.cover-resource')!;
  const credit = item.querySelector<HTMLAnchorElement>('.directory-credit')!;
  const picture = row.image ?? row.avatarDetail;
  if (picture) {
    item.dataset.picture = '';
    if (row.avatarDetail) item.dataset.avatarExcerpt = row.avatarDetail.characterId;
    item.querySelector('.cover-scene')!.remove();
    image.src = picture.src;
    image.hidden = false;
    credit.href = picture.source;
    credit.textContent = picture.credit;
    credit.hidden = false;
  } else {
    if (row.externalCover) {
      credit.href = row.externalCover.source;
      credit.textContent = row.externalCover.credit;
      loadExternalCover(image, row.externalCover.src);
    } else {
      image.remove();
    }
    const design = coverDesign(row);
    item.dataset.palette = String(design.palette);
    item.dataset.layout = String(design.layout);
    item.querySelector<HTMLImageElement>('.cover-prop')!.src = design.graphic;
    item.querySelector<HTMLElement>('.cover-scene')!.hidden = false;
    if (row.uploadCover) {
      item.dataset.linkedCover = '';
      item.querySelector('.cover-mascot')!.remove();
    } else {
      item.querySelector<HTMLElement>('.cover-default')!.hidden = false;
      item.querySelector<HTMLElement>('.directory-cover-credit')!.hidden = false;
    }
  }
  const uploadCover = item.querySelector<HTMLAnchorElement>('.upload-cover-link')!;
  if (row.uploadCover) {
    uploadCover.href = row.uploadCover;
    if (row.uploadCoverLabel) uploadCover.textContent = row.uploadCoverLabel + ' ↗';
    uploadCover.hidden = false;
  } else {
    uploadCover.remove();
  }
  const coverSource = item.querySelector<HTMLAnchorElement>('.cover-source-link')!;
  if (row.uploadCoverSource) {
    coverSource.href = row.uploadCoverSource;
    coverSource.hidden = false;
  } else {
    coverSource.remove();
  }
  const coverTitle = item.querySelector<HTMLElement>('.cover-title')!;
  coverTitle.hidden = !!picture;
  coverTitle.textContent = row.title;
  item.querySelector('.cover-category')!.textContent = categoryLabel;
  item.querySelector('.cover-platform')!.textContent = sourcePlatform(row.sourceHref);
  const format = item.querySelector<HTMLElement>('.cover-format')!;
  format.hidden = !row.mediaLabel;
  format.textContent = row.mediaLabel ?? '';
  const primary = item.querySelector<HTMLAnchorElement>('.directory-entry')!;
  primary.href = row.sourceHref;
  if (row.sourceHref.startsWith('/')) primary.removeAttribute('target');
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
  if (kind !== 'references' && target.origin === location.origin && target.searchParams.has('category')) {
    target.searchParams.set('category', kind);
  }
  const action = item.querySelector<HTMLAnchorElement>('.directory-action')!;
  action.href = target.href;
  action.hidden = target.href === primary.href;
  return item;
}
