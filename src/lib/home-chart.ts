import { beijingTime } from './animation-ranking.mjs';
import type { SearchResult } from './directory';

type ChartRow = Pick<SearchResult, 'title' | 'sourceHref' | 'ranking'>;

export function isRanked<T extends ChartRow>(row: T): row is T & Required<ChartRow> {
  return !!row.ranking;
}

// The static fallback and every client-side draw use the same ranks and snapshot dates.
export function formatChart(rows: Required<ChartRow>[], lang: string, likes: string) {
  const dates = new Intl.DateTimeFormat(lang, {timeZone:'Asia/Shanghai', dateStyle:'short'});
  const number = new Intl.NumberFormat(lang, {notation:'compact', maximumFractionDigits:1});
  const times = rows.map(row => Date.parse(row.ranking.observedAt));
  const period = times.length ? dates.formatRange(Math.min(...times), Math.max(...times)) : '';
  const entries = rows.slice().sort((a, b) => a.ranking.place - b.ranking.place).map(({sourceHref, title, ranking}) => {
    const label = `${ranking.count.toLocaleString(lang)} ${likes}`;
    return {
      sourceHref, title, place:ranking.place, rank:String(ranking.place).padStart(2, '0'),
      count:number.format(ranking.count), label,
      tooltip:`${label} · ${beijingTime.format(new Date(ranking.observedAt))} UTC+8`,
    };
  });
  return {period, entries};
}
