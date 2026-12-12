import { pickHomeCards } from '../lib/home-cards';
import { formatChart, isRanked } from '../lib/home-chart';
import type { CardData } from './resource-card';

export function initHomeChart(videos: CardData[], onShelves: Set<string>, likes: string) {
  const chart = document.querySelector<HTMLElement>('.portal-chart');
  if (!chart) return;
  const slots = [...chart.querySelectorAll('li')];
  const pool = videos.filter(isRanked).filter(row => row.ranking.count > 0 && !onShelves.has(row.sourceHref));
  // Keep the static chart if there aren't enough entries for two distinct draws.
  if (!slots.length || pool.length < slots.length * 2) return;

  const button = chart.querySelector<HTMLButtonElement>('.chart-shuffle')!;
  const caption = chart.querySelector<HTMLElement>('[data-sample]')!;
  let remaining: typeof pool = [];
  let previous = new Set<string>();
  function draw() {
    if (remaining.length < slots.length) {
      // Weighted shuffle without replacement. Square roots soften the advantage of viral clips.
      const skip = new Set([...previous, ...remaining.map(row => row.sourceHref)]);
      const refill = pool.filter(row => !skip.has(row.sourceHref))
        .map(row => ({row, key: -Math.log1p(-Math.random()) / Math.sqrt(row.ranking.count)}))
        .sort((a, b) => a.key - b.key);
      remaining.push(...refill.map(item => item.row));
    }
    previous = new Set();
    const picks = pickHomeCards(remaining, previous, 'animation', slots.length);
    remaining = remaining.filter(row => !previous.has(row.sourceHref));
    const {period, entries} = formatChart(picks, document.documentElement.lang, likes);
    caption.textContent = `${caption.dataset.sample} · ${period}`;
    entries.forEach((entry, i) => {
      const item = slots[i];
      item.value = entry.place;
      const link = item.querySelector('a')!;
      link.href = entry.sourceHref;
      link.title = entry.title;
      link.querySelector('.chart-number')!.textContent = entry.rank;
      link.querySelector('strong')!.textContent = entry.title;
      const count = link.querySelector<HTMLElement>('.chart-count')!;
      count.setAttribute('aria-label', entry.label);
      count.title = entry.tooltip;
      count.querySelector('span')!.textContent = entry.count;
    });
  }
  draw();
  button.hidden = false;
  button.addEventListener('click', draw);
}
