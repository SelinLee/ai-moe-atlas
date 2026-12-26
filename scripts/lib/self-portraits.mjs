import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const digest = data => createHash('sha256').update(data).digest('hex');
const hash = /^[0-9a-f]{64}$/;
const commons = 'https://commons.wikimedia.org/';
const license = 'https://creativecommons.org/licenses/by-sa/4.0/';

export function assertCommonsSource(s) {
  const [file] = s.files ?? [];
  const [first, pinned, info] = s.evidenceSnapshots ?? [];
  const title = s.pageUrl?.slice((commons + 'wiki/').length);
  assert(s.pageUrl === commons + 'wiki/' + title && /^File:[^/?#]+$/.test(title) &&
    s.originalPublication === s.pageUrl && s.files?.length === 1, 'Expected a single Commons file page');
  const prefix = commons + 'w/index.php?title=' + title + '&oldid=';
  assert(/^\d+$/.test(s.revision) && /^\d+$/.test(first?.revision) &&
    first.url === prefix + first.revision && pinned?.url === prefix + s.revision &&
    first.revision !== s.revision && s.rights?.evidenceUrl === first.url, 'Check both upload and reviewed revision');
  const name = decodeURIComponent(title.slice(5));
  assert(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/?#]+$/.test(file.url) &&
    decodeURIComponent(file.url.split('/').pop()) === name && file.path === name && hash.test(file.sha256),
    'Expected the hash-pinned original Commons file');
  assert(s.rights.license === 'CC-BY-SA-4.0' && s.rights.licenseUrl === license &&
    s.attribution.some(a => a.role === 'publisher' && a.name === info?.user && a.url === first.uploaderUrl) &&
    s.attribution.some(a => a.role === 'generation-model' && a.name === first.author), 'Missing Commons credit');
  for (const e of [first, pinned]) assert(e.httpStatus === 200 && hash.test(e.htmlSha256) &&
    e.licenseUrl === license && e.imageSha256 === file.sha256 && e.publisher === info?.user &&
    e.author === first.author && e.ownWork === true, 'Missing artwork-specific license');
  assert(info?.url.startsWith(commons + 'w/api.php?') && hash.test(info.responseSha256) && info.httpStatus === 200 &&
    info.fileUrl === file.url && info.sha256 === file.sha256 && info.title === 'File:' + name.replaceAll('_',' ') &&
    info.sha1 === file.sha1 && /^[a-f0-9]{40}$/.test(info.sha1), 'Inconsistent Commons image info');
}

// Text is never served as active SVG. Only this manually inspected reply may enter
// the offline renderer, even if a source record points to a different valid SVG.
const portrait = {
  repository: 'museumofmodels/collection',
  revision: '465dd66ff0fd8d100b3d3e95703a63875414eea9',
  path: 'data/answers/self-portrait-svg.jsonl',
  line: 91,
  document: '709a3482a3702b72db671b5057282b6232ed55fa01fb0eb11aaf834518194657',
  row: '407d7c6e8d00aeac742754bd0f797e32dcc44664dbf130b6e20eca0b075f3ed1',
  original: 'bcf518d568446aae3d0796f6be565afebc2957bc33d43d4de23363094d58f77c',
  question: 'self-portrait-svg',
  model: 'gpt-oss-120b',
};
const museum = 'https://museumofmodels.com/';
export function assertMuseumSource(s) {
  const [file] = s.files ?? [];
  const [proof, grant] = s.evidenceSnapshots ?? [];
  const page = 'https://github.com/' + portrait.repository + '/blob/' + portrait.revision + '/' + portrait.path + '#L91';
  assert(s.id === 'museum-gpt-oss-120b' && s.repository === portrait.repository && s.revision === portrait.revision &&
    s.files?.length === 1 && file.path === portrait.path && file.line === portrait.line && file.sha256 === portrait.original &&
    s.pageUrl === page && s.originalPublication === museum + 'q/self-portrait#' + portrait.model, 'Unreviewed model self-portrait');
  assert(proof?.url === page && proof.responseSha256 === portrait.document && proof.rowSha256 === portrait.row &&
    proof.contentSha256 === portrait.original && proof.model === portrait.model && proof.question === portrait.question &&
    grant?.url === museum + 'data' && hash.test(grant.htmlSha256) && grant.version === '1.8.0' &&
    s.rights?.evidenceUrl === grant.url && s.rights.license === 'CC-BY-4.0' &&
    s.rights.licenseUrl === 'https://creativecommons.org/licenses/by/4.0/' && grant.licenseUrl === s.rights.licenseUrl &&
    s.attribution.some(a => a.name === 'Museum of Models' && a.role === 'publisher') &&
    s.attribution.some(a => a.name === 'GPT-OSS 120B' && a.role === 'generation-model'), 'Missing museum credit or evidence');
}

export function extractMuseumReply(bytes) {
  assert.equal(digest(bytes), portrait.document, 'Changed upstream dataset');
  const row = bytes.toString('utf8').split('\n')[portrait.line - 1];
  assert.equal(digest(row), portrait.row);
  const reply = JSON.parse(row);
  assert.equal(reply.question, portrait.question);
  assert.equal(reply.model, portrait.model);
  assert.equal(digest(reply.content), portrait.original);
  return Buffer.from(reply.content);
}

export async function renderMuseumReply(bytes) {
  assert.equal(digest(bytes), portrait.original, 'Refusing unreviewed artwork');
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    // The original contains dashed comments understood by the HTML parser.
    // Keep its exact bytes and 300 × 300 viewBox. No changes to shapes or text.
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: {width:300,height:300}, deviceScaleFactor:4 });
    await page.route('**/*', route => route.abort());
    await page.setContent('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
      '<style>body{margin:0}svg{display:block}</style>' + bytes.toString('utf8'));
    const png = await page.screenshot({type:'png', scale:'device'});
    return {png, render: {tool:'Google Chrome ' + browser.version(), width:1200, height:1200,
      method:'inline-static-svg-4x-device-scale', sha256:digest(png), sourceSha256:portrait.original}};
  } finally {
    await browser.close();
  }
}
