// The page needs only this small directory to route bookmarks and filters.
// Store field names once. Missing optional data stays absent after decoding.
export function packRows(rows) {
  const fields = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const values = rows.map(row => {
    const record = fields.map(field => row[field]);
    while (record.length && record.at(-1) === undefined) record.pop();
    return record;
  });
  return {fields, values};
}

export function unpackRows({fields, values}) {
  return values.map(record => {
    const row = {};
    for (const [i, value] of record.entries()) {
      if (value != null) row[fields[i]] = value;
    }
    return row;
  });
}

/** Keep the original row positions. They identify both the search text and the static page. */
export function matchResources(rows, {category, type, sort, terms}, keywords) {
  const matches = [];
  for (const [i, row] of rows.entries()) {
    if (category !== 'all' && row.category !== category &&
      !(category === 'stickers' && row.sticker) &&
      !(category === 'comics' && row.comic !== undefined) &&
      !(category === 'rigs' && row.rig)) continue;
    if (type !== 'all' && (category === 'rigs' ? row.rig : row.subtype) !== type) continue;
    if (keywords instanceof Set ? keywords.has(i) : terms.every(term => keywords[i].includes(term))) matches.push(i);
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
