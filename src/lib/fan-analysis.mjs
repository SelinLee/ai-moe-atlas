import { byCumulativeLikes, likesObservedDate } from './animation-ranking.mjs';

// The directory classifies videos and songs separately. A posted video can also be a song version.
const videoTypes = ['story', 'mv', 'commentary', 'dance', 'op', 'game', 'other'];
const monthOf = record => /^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(record.publicationDate ?? '')
  ? record.publicationDate.slice(0, 7) : 'unknown';

function platformOf({url}) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv') return 'bilibili';
  if (host === 'douyin.com' || host.endsWith('.douyin.com')) return 'douyin';
  return host;
}

const typeOf = row => videoTypes.includes(row.subtype) ? row.subtype : 'other';
const counts = (items, key) => Object.fromEntries(Object.entries(Object.groupBy(items, key))
  .map(([k, values]) => [k, values.length]));

function isBilibiliObservation(row) {
  return row.bvid && Number.isSafeInteger(row.likes?.count) && row.likes.count >= 0
    && Number.isFinite(Date.parse(row.likes.observedAt)) && row.likes.evidence?.path;
}

function summarizeVideos(id, rows) {
  const bilibili = rows.filter(row => platformOf(row) === 'bilibili');
  const ranked = bilibili.filter(isBilibiliObservation).sort(byCumulativeLikes);
  const top = ranked.slice(0, 10);
  const observedDates = ranked.map(row => likesObservedDate.format(new Date(row.likes.observedAt))).sort();
  const sampleCounts = counts(rows, typeOf);
  const rankedCounts = counts(ranked, typeOf);
  const topCounts = counts(top, typeOf);

  return {
    id,
    count: rows.length,
    bilibiliCount: bilibili.length,
    observedCount: ranked.length,
    platformCounts: counts(rows, platformOf),
    observedFrom: observedDates[0] ?? null,
    observedTo: observedDates.at(-1) ?? null,
    types: videoTypes.map(type => ({
      type,
      count: sampleCounts[type] ?? 0,
      observedCount: rankedCounts[type] ?? 0,
      topCount: topCounts[type] ?? 0,
    })).filter(row => row.count > 0).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
    top: top.map(row => ({
      id: row.id, likes: row.likes.count, observedAt: row.likes.observedAt,
      published: row.publicationDate,
    })),
  };
}

export function analyzeFanCatalog(registry, songs) {
  const videos = registry.records.filter(record => record.category === 'animation');
  const months = Object.groupBy(videos, monthOf);
  const chronological = Object.keys(months).filter(key => key !== 'unknown').sort().reverse();
  const periods = [summarizeVideos('all', videos),
    ...chronological.map(id => summarizeVideos(id, months[id]))];
  if (months.unknown?.length) periods.push(summarizeVideos('unknown', months.unknown));

  const songGroups = songs.map(song => ({id: song.id, versions: new Set(song.versions.map(v => v.id)).size}));
  const multiVersion = songGroups.filter(group => group.versions > 1)
    .sort((a, b) => b.versions - a.versions || a.id.localeCompare(b.id));
  return {
    schemaVersion: 1,
    scope: 'atlas-catalog',
    updatedAt: registry.updatedAt,
    periods,
    songs: {
      count: songs.length,
      versionCount: songGroups.reduce((sum, group) => sum + group.versions, 0),
      multipleVersionGroups: multiVersion.length,
      mostVersions: multiVersion.slice(0, 6),
    },
  };
}
