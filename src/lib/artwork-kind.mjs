// Only use explicit asset types. An unclassified image stays in the full list.
export function artworkKind(id) {
  const kind = id.split('-').at(-1);
  if (['turnaround', 'portrait', 'chibi', 'avatar'].includes(kind)) return kind;
  if (/^(?:sticker-|expression-\d+$|expressions$)/.test(id)) return 'expression';
  return '';
}
