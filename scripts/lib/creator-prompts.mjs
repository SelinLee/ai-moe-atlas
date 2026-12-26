import assert from 'node:assert/strict';

const digest = /^[0-9a-f]{64}$/;
const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const original = /^https:\/\/assets\.st-note\.com\/img\/\d+-[a-zA-Z0-9_-]+\.png$/;

// Multiple character profiles can share one article. Match each sheet to the
// quoted profile and its own figure, never to the article's social image.
export function assertCreatorPrompt(record, snapshot, cover) {
  const { document, section, termsDocument, files } = snapshot;
  assert.equal(record.category, 'personas');
  assert.equal(record.promptLanguage, 'ja');
  assert.equal(record.usage, 'source-only');
  assert.equal(record.promptArchive, undefined);
  assert.equal(record.id, 'persona-links-lt-' + section.key);
  assert.equal(section.language, record.promptLanguage);
  assert.match(section.anchor, id);
  assert.match(section.paragraph, id);
  assert.match(section.promptSha256, digest);
  assert.match(section.profileSha256, digest);
  assert.equal(section.heading, record.sourceTitle);
  assert.match(section.heading, /^【4】AI的設定/);
  assert.equal(document.url, 'https://note.com/links_lt/n/n601a51725cf0');
  assert.equal(record.url, document.url + '#' + section.anchor);
  assert.equal(snapshot.url, record.url);
  assert.equal(document.httpStatus, 200);
  assert.equal(document.sha256, snapshot.sourceSha256);
  assert.equal(termsDocument.sourceSha256, document.sha256);
  assert.ok(termsDocument.statement.includes('プロンプトはご自由にお使いください'));
  assert.ok(termsDocument.url.startsWith(document.url + '#'));
  assert.match(termsDocument.url.split('#')[1], id);
  const relation = role => record.relations.find(link => link.role === role)?.url;
  assert.equal(relation('usage-terms'), termsDocument.url);
  assert.equal(relation('creator-original-publication'), document.url);
  assert.equal(relation('creator-profile'), cover.publisherUrl);
  assert.equal(cover.publication, record.url);
  assert.equal(cover.publisher, record.publisher);
  assert.equal(cover.htmlSha256, document.sha256);
  assert.equal(cover.kind, 'article-figure');
  assert.equal(cover.linkUrl, undefined);
  assert.equal(new Set(files.map(f => f.anchor)).size, files.length);
  for (const [i,file] of files.entries()) {
    const {png, browserImage} = file;
    assert.match(file.anchor, id);
    assert.equal(file.source, document.url + '#' + file.anchor);
    assert.equal(file.role, i === files.length - 1 ? 'turnaround' : 'illustration');
    assert.match(png.url, original);
    assert.equal(file.declaredImage, png.url + '?width=1200');
    assert.equal(png.format, 'png');
    assert.equal(browserImage.url, png.url);
    for (const image of [png, browserImage]) {
      assert.equal(image.httpStatus, 200);
      assert.match(image.sha256, digest);
      assert.equal(image.width, png.width);
      assert.equal(image.height, png.height);
      assert.ok([image.width, image.height, image.bytes].every(n => Number.isSafeInteger(n) && n > 0));
    }
  }
  const sheet = files.at(-1);
  assert.equal(relation('creator-turnaround'), sheet.source);
  assert.equal(cover.imageUrl, sheet.png.url);
  assert.equal(cover.declaredImage, sheet.declaredImage);
  for (const key of ['width', 'height', 'bytes', 'sha256']) assert.equal(cover[key], sheet.png[key]);
  assert.equal(cover.imageObservedAt, sheet.png.observedAt);
}
