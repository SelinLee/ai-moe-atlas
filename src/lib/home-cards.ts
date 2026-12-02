export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickHomeCards<T extends { sourceHref: string; by: string }>(candidates: T[], seen: Set<string>) {
  const picks: T[] = [];
  const authors = new Set<string>();
  for (const differentAuthors of [true, false]) {
    for (const row of candidates) {
      if (seen.has(row.sourceHref) || (differentAuthors && authors.has(row.by))) continue;
      picks.push(row);
      seen.add(row.sourceHref);
      authors.add(row.by);
      if (picks.length === 4) return picks;
    }
  }
  return picks;
}
