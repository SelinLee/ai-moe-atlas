/** Keep the original row positions. They identify both the search text and the static page. */
export function matchResources(rows, {category, type, sort, terms}, keywords) {
  const matches = [];
  for (const [i, row] of rows.entries()) {
    if (category !== 'all' && row.category !== category &&
      !(category === 'stickers' && row.sticker) &&
      !(category === 'comics' && row.comic !== undefined) &&
      !(category === 'rigs' && row.rig)) continue;
    if (type !== 'all' && (category === 'rigs' ? row.rig : row.subtype) !== type) continue;
    if (terms.every(term => keywords[i].includes(term))) matches.push(i);
  }
  const order = category === 'comics' ? 'comic' : category === 'interactive' ? 'star'
    : category === 'animation' && sort === 'recent' ? 'recent' : undefined;
  const position = i => rows[i].position ?? i;
  const rank = i => rows[i][order] ?? Number.MAX_SAFE_INTEGER;
  if (category !== 'animation' || order) {
    matches.sort((a, b) => (order && rank(a) - rank(b)) || position(a) - position(b));
  }
  return matches;
}

export function pageOf(matches, pageSize, requested, target) {
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const index = matches.indexOf(target);
  const number = /^[1-9]\d*$/.test(requested) ? Math.min(Number(requested), pages) : 1;
  const page = index < 0 ? number : Math.floor(index / pageSize) + 1;
  const start = (page - 1) * pageSize;
  return { page, pages, start, items: matches.slice(start, start + pageSize) };
}
