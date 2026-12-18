export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type HomeCard = { sourceHref: string; by: string; categories: string[] };

export function pickHomeCards<T extends HomeCard>(candidates: T[], seen: Set<string>, shelf?: string, limit = 4) {
  const picks: T[] = [];
  if (shelf === 'references') {
    const available = candidates.filter(row => !seen.has(row.sourceHref));
    const video = available.find(row => row.categories.includes('animation'));
    const album = available.find(row => row.sourceHref.includes('/emotes/#'));
    if (video) picks.push(video);
    if (album) picks.push(album);
    for (const row of picks) seen.add(row.sourceHref);
  }
  const authors = new Set(picks.map(row => row.by));
  for (const differentAuthors of [true, false]) {
    for (const row of candidates) {
      if (seen.has(row.sourceHref) || (differentAuthors && authors.has(row.by))) continue;
      picks.push(row);
      seen.add(row.sourceHref);
      authors.add(row.by);
      if (picks.length === limit) return picks;
    }
  }
  return picks;
}

export function pickHomeShelfCards<T extends HomeCard & { image?: unknown; externalCover?: unknown }>(candidates: T[], seen: Set<string>, shelf: string) {
  const illustrated = candidates.find(row => (row.image || row.externalCover) && !seen.has(row.sourceHref));
  const ordered = illustrated ? [illustrated, ...candidates.filter(row => row !== illustrated)] : candidates;
  return pickHomeCards(ordered, seen, shelf);
}
