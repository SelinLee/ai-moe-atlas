// The artist alternates the two designs in different orders across Pixiv posts.
function identify(filename) {
  const portrait = filename.match(/^([ab]) ([小中大])$/);
  if (portrait) {
    const size = { 小: 'small', 中: 'standard', 大: 'large' }[portrait[2]];
    return { kind: size, variant: portrait[1] === 'a' ? 'fantasy' : 'tech' };
  }
  const icon = filename.match(/^(Q版|头像) ([ab])$/);
  if (icon) return { kind: icon[1] === 'Q版' ? 'chibi' : 'avatar', variant: icon[2] === 'a' ? 'fantasy' : 'tech' };
  if (/^三视图 (?:拼接版 )?(奇幻|玄幻|a)$/.test(filename)) return { kind: 'views', variant: 'fantasy' };
  if (/^三视图 (?:拼接版 )?(科技|科幻|全息|b)$/.test(filename)) return { kind: 'views', variant: 'tech' };
  if (filename === '补充设定') return { kind: 'notes', variant: null };
  if (filename === '双线三档成长对照') return { kind: 'comparison', variant: null };
  throw new Error('Unknown gallery artwork: ' + filename);
}

export function creatorGallery(name, post, archive) {
  const pinned = 'https://github.com/' + archive.repository + '/blob/' + archive.commit + '/';
  if (!/^[a-f0-9]{40}$/.test(archive.commit) || post.repository !== 'https://github.com/' + archive.repository ||
      post.url !== 'https://www.pixiv.net/artworks/' + post.artworkId || post.files.length !== 13) {
    throw new Error('Invalid gallery source: ' + name);
  }
  const originals = new Map(archive.files.map(file => [file.path, file]));
  const seen = new Set();
  const pages = post.files.map((item, i) => {
    const file = originals.get(item.matches);
    const basename = item.matches.split('/').at(-1);
    if (item.page !== i + 1 || !item.url.endsWith('/' + post.artworkId + '_p' + i + '.png') ||
        !item.matches.startsWith('角色/' + name + '/') || !basename.startsWith(name + ' ') || !basename.endsWith('.png') ||
        !file || file.sourceSha256 !== item.sourceSha256 || !/^[a-f0-9]{64}$/.test(item.sourceSha256) ||
        file.url !== pinned + file.path.split('/').map(encodeURIComponent).join('/')) {
      throw new Error('Unverified gallery page: ' + name + ' ' + item.page);
    }
    const design = identify(basename.slice(name.length + 1, -4));
    const key = design.kind + '/' + design.variant;
    if (seen.has(key)) throw new Error('Duplicate gallery design: ' + key);
    seen.add(key);
    return { ...design, page: item.page, url: file.url, width: item.width, height: item.height, sha256: item.sourceSha256 };
  });
  return { url: post.url, pages, source: 'pixiv' };
}

export function pinnedCreatorGallery(name, archive, artworkNames = new Map()) {
  const { commit, url } = archive.pinnedDocument;
  const encode = path => path.split('/').map(encodeURIComponent).join('/');
  const folder = '角色/' + name + '/';
  const pinned = 'https://github.com/fuzhu-ai-chan/ai-chan-designs/blob/' + commit + '/';
  if (!/^[a-f0-9]{40}$/.test(commit) || url !== pinned + encode(folder + '设定.md') || archive.url !== url) {
    throw new Error('Invalid pinned gallery source: ' + name);
  }
  const verifiedFile = file => file.path.startsWith(folder) && file.path.endsWith('.png') &&
    file.commit === commit && file.url === pinned + encode(file.path) && file.httpStatus === 200 &&
    /^[a-f0-9]{64}$/.test(file.sourceSha256) && /^[a-f0-9]{40}$/.test(file.gitBlobSha) &&
    Number.isSafeInteger(file.width) && file.width > 0 && Number.isSafeInteger(file.height) && file.height > 0;
  const original = file => ({ url: file.url, width: file.width, height: file.height, sha256: file.sourceSha256 });
  const designs = new Set();
  const items = archive.files.map(file => {
    const basename = file.path.split('/').at(-1);
    const artworkName = basename.startsWith(name + ' ')
      ? basename.slice(name.length + 1, -4)
      : artworkNames.get(file.path.slice(folder.length));
    if (!artworkName || !verifiedFile(file)) {
      throw new Error('Unverified pinned gallery image: ' + file.path);
    }
    const design = identify(artworkName);
    const key = design.kind + '/' + design.variant;
    if (designs.has(key)) throw new Error('Duplicate gallery design: ' + key);
    designs.add(key);
    return { ...design, ...original(file) };
  });
  const variants = ['fantasy', 'tech', null];
  const variantKinds = ['standard', 'small', 'large', 'views', 'chibi', 'avatar'];
  const missingDesign = variants.slice(0, 2).some(variant =>
    variantKinds.some(kind => !designs.has(kind + '/' + variant)));
  if (missingDesign || !designs.has('notes/null')) throw new Error('Incomplete pinned gallery: ' + name);
  const kinds = [...variantKinds, 'notes', 'comparison'];
  items.sort((a, b) => variants.indexOf(a.variant) - variants.indexOf(b.variant) ||
    kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  const paths = new Set(archive.files.map(file => file.path));
  const supplements = (archive.supplements ?? []).map(file => {
    if (!verifiedFile(file) || paths.has(file.path) ||
        !['related-portrait', 'family-comparison'].includes(file.kind) ||
        !['zh', 'en', 'ja'].every(locale => typeof file.label?.[locale] === 'string' && file.label[locale].trim())) {
      throw new Error('Unverified pinned gallery supplement: ' + file.path);
    }
    paths.add(file.path);
    return { ...original(file), kind: file.kind, variant: null, label: file.label };
  });
  const pages = [...items, ...supplements].map((item, i) => ({ ...item, page: i + 1 }));
  const earlierFiles = archive.earlierFiles ?? [];
  const replaced = new Set();
  const earlier = earlierFiles.map(file => {
    const current = pages.find(page => page.url === pinned + encode(file.replacedPath));
    if (!current || !verifiedFile(file) || file.url === current.url || file.sourceSha256 === current.sha256 ||
        replaced.has(file.replacedPath)) {
      throw new Error('Unverified prior gallery image: ' + file.path);
    }
    replaced.add(file.replacedPath);
    return { ...current, ...original(file) };
  }).sort((a, b) => a.page - b.page);
  return { url, pages, source: 'github', earlier, terms: archive.licenseDocument?.url };
}

// Some source records center on a single illustration and keep the design
// notes separately. Bind the links to the reviewed notes and the exact files.
export function recheckedCreatorGallery(name, archive, review) {
  const notes = archive.designNotes ?? archive.pinnedDocument;
  const files = archive.gallery ?? archive.files;
  const observed = new Map(review.files.map(f => [f.path, f]));
  if (review.publisher !== archive.publisher || review.publication !== notes.url ||
      review.commit !== notes.commit || observed.size !== files.length + 1 || observed.size !== review.files.length) {
    throw new Error('Invalid gallery recheck: ' + name);
  }
  for (const file of [notes, ...files]) {
    const check = observed.get(file.path);
    if (!check?.verified || check.url !== file.rawUrl || check.sha256 !== file.sourceSha256 ||
        check.gitBlobSha !== file.gitBlobSha || check.bytes !== file.bytes ||
        check.width !== file.width || check.height !== file.height ||
        !Number.isFinite(Date.parse(check.observedAt))) {
      throw new Error('Unmatched gallery file: ' + file.path);
    }
  }
  return pinnedCreatorGallery(name, { url: notes.url, pinnedDocument: notes, files });
}
