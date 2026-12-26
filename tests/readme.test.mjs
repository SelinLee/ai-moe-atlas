import test from 'node:test';
import {readmeOverview} from '../scripts/lib/readme-overview.mjs';
import {allowsUse} from '../src/lib/usage-policy.mjs';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {beijingTime,byCumulativeLikes} from '../src/lib/animation-ranking.mjs';
import {rankSongsByLikes} from '../src/lib/song-ranking.mjs';
import {unlistedSourceLeads} from '../src/lib/source-leads.mjs';
import {readInteractiveStars} from '../scripts/lib/resources.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const chibi=JSON.parse(await read('public/generated/super-chibi-v1/manifest.json'));
const references=JSON.parse(await read('public/generated/ai-models-v5/manifest.json'));
const doodles=JSON.parse(await read('public/generated/rough-doodle-v1/manifest.json'));
const {screenshots}=JSON.parse(await read('docs/screenshots/manifest.json'));
const emotes = JSON.parse(await read('public/generated/doodle-emotes-v1/manifest.json'));
const projectChannels=JSON.parse(await read('content/project-video-channels.json'));
const registry=JSON.parse(await read('content/resources.json'));
const {records}=registry;
const stars=await readInteractiveStars(registry,root);
const leads=JSON.parse(await read('content/leads.json'));
const characters=JSON.parse(await read('content/characters.json'));
const songs=JSON.parse(await read('content/songs.json'));
const collections=JSON.parse(await read('content/resource-collections.json'));
const resourceById=new Map(records.map(record=>[record.id,record]));
const topVideos=records.filter(record=>record.likes).sort(byCumulativeLikes).slice(0,10);
const topSongs=rankSongsByLikes(songs,resourceById)
 .filter(({leading})=>leading).slice(0,10);
const topSongIds=topSongs.map(({song})=>song.id);
const contributors = JSON.parse(await read('content/community-contributors.json'));
const reviews = JSON.parse(await read('content/reviews/artwork-uses.json'));
const baselines = JSON.parse(await read('content/baselines.json'));
const layouts = [
 ['README.md', 'zh', '资源目录', '收录时间线与待补项', '角色图集'],
 ['README.en.md', 'en', 'Resource directory', 'Timeline and open items', 'Character galleries'],
 ['README.ja.md', 'ja', 'リソース一覧', '収録の経緯と今後の調査項目', 'キャラクターギャラリー']
];
const categories = ['references', 'characters', 'personas', 'songs', ...Object.keys(collections), 'animations', 'desktop-pets', 'sources'];
const directEntryLinks = {
 ...Object.fromEntries(Object.entries(collections).map(([category, entries]) =>
  [category, new Set(entries.map(entry => resourceById.get(entry.id).url))])),
 personas: new Set(records.filter(record => record.category === 'personas').map(record => record.url)),
 songs: new Set(songs.flatMap(song => song.versions.map(version => resourceById.get(version.id).url))),
 animations: new Set(records.filter(record => record.category === 'animation').map(record => record.url)),
 'desktop-pets': new Set(records.filter(record => record.category === 'interactive').map(record => record.url)),
 sources: new Set([
  ...leads.map(lead => lead.url),
  ...records.filter(record => record.category === 'sources').flatMap(record => [record.url, ...record.relations.map(link => link.url)])
 ])
};
for (const [file, lang, directory, timeline, galleries] of layouts) {
 test(`${file}: compact previews match the video and song rankings`,async()=>{
  const markdown=await read(file);
  const videos=markdown.split('<!-- animation-ranking:start -->')[1].split('<!-- animation-ranking:end -->')[0];
  const videoRows=videos.split('\n').filter(row=>/^\| \d+ \|/.test(row));
  assert.equal(videoRows.length,topVideos.length);
  for(const [index,record] of topVideos.entries()){
   assert.ok(videoRows[index].includes(`(${record.likes.sourceUrl}) · ${beijingTime.format(new Date(record.likes.observedAt))}`));
  }
  const songTable=markdown.split('<!-- song-ranking:start -->')[1].split('<!-- song-ranking:end -->')[0];
  assert.deepEqual([...songTable.matchAll(/\/songs\/#([a-z0-9-]+)/g)].map(match=>match[1]),topSongIds);
  for (const [table, leaders] of [[videos, topVideos], [songTable, topSongs.map(({leading}) => leading)]]) {
   const paths = [...new Set(leaders.map(record => record.likes.evidence?.path ?? record.evidence.path))];
   assert.ok(table.includes(`(${paths.length === 1 ? paths[0] : 'content/research/'})`));
  }
 });
 test(`${file}: the desktop-pet section shows the ranked ten and links to the full catalog`,async()=>{
  const markdown=await read(file);
  const desktop=markdown.split('<!-- interactive-ranking:start -->')[1].split('<!-- interactive-ranking:end -->')[0];
  const evidence=desktop.match(/\((content\/research\/\d{4}-\d{2}-\d{2}\/github-interactive-stars-[a-z0-9-]+\.json)\)/);
  assert.equal(evidence?.[1],registry.interactiveStarEvidence.path);
  const table=desktop.split('\n').filter(line=>line.startsWith('| '));
  assert.equal(table.length,12);
  const expected=stars.slice(0,10);
  assert.equal(expected.length,10);
  assert.deepEqual(table.slice(2).map(row=>{
   const match=row.match(/^\| (\d+) \| \[[^\]]+\]\(https:\/\/[^)]+\) \| \[([\d,]+)\]\((https:\/\/[^)]+)\) \|$/);
   assert.ok(match,row);
   return [Number(match[1]), Number(match[2].replaceAll(',','')), match[3]];
  }),expected.map((row,index)=>[index+1,row.stars,row.url]));
  assert.ok(desktop.includes(`(https://selinlee.github.io/ai-moe-atlas/${lang}/resources/?category=interactive)`));
 });
 test(`${file}: the overview, featured links and contributor credits match the published entries`,async()=>{
  const markdown = await read(file);
  const archive = await read(`docs/UPDATES.${lang}.md`);
  const contents = markdown.split('<!-- overview:start -->')[1].split('<!-- overview:end -->')[0].trim();
  const categorySections = archive.slice(archive.indexOf('<a id="references"></a>'), archive.indexOf(`## ${timeline}\n`));
  assert.ok(markdown.includes(`(docs/UPDATES.${lang}.md)`));
  assert.ok(archive.includes(`## ${timeline}\n`));
  assert.ok(!markdown.includes(timeline));
  const visible = markdown.replace(/<details>[\s\S]*?<\/details>/g, '');
  assert.doesNotMatch(visible, /-ranking:start|content\/research\//);
  assert.ok(visible.includes(contents));
  const counts = {
   characters: characters.length,
   personas: directEntryLinks.personas.size,
   songs: songs.length,
   references: chibi.assets.length + references.assets.length + doodles.assets.length + emotes.characters.length + projectChannels.length +
    records.filter(r=>r.awemeId && r.relations.some(link=>link.role==='publisher-profile' && projectChannels.some(channel=>channel.url===link.url))).length,
   ...Object.fromEntries(Object.entries(collections).map(([category, entries]) => [category, entries.length])),
   animations: records.filter(record => record.category === 'animation').length,
   'desktop-pets': records.filter(record => record.category === 'interactive').length,
   sources: records.filter(record => record.category === 'sources').length + unlistedSourceLeads(records, leads).length
  };
  const generated = readmeOverview(lang, {characters, baselines, reviews, contributors, counts, resourceById, projectChannels});
  assert.equal(contents, generated.markdown);
  assert.equal(await read(`docs/screenshots/overview-${lang}.svg`), generated.svg);
  const coverage = generated.svg.match(/<g id="coverage">([\s\S]*?)<\/g>/)[1];
  assert.equal((coverage.match(/<rect /g) ?? []).length, baselines.length);
  assert.ok(contents.includes('models/?state=portrait)'));
  assert.equal((coverage.match(/#83c9be/g) ?? []).length, baselines.filter(b =>
    reviews.some(r => r.characterId === b.characterId && r.avatarExcerpt?.decision === 'allowed')).length);
  const whale = emotes.characters.find(c => c.id === 'deepseek');
  const {image} = whale.emotes.find(e => e.id === 'heart');
  assert.ok(generated.svg.includes(image.sha256) && generated.svg.includes(image.path));
  assert.ok(contents.includes(whale.rights.licenseUrl));
  assert.doesNotMatch(generated.svg, /<image\b|href="(?!#)/, 'GitHub raw blocks embedded images');
  const credits = contents.split('<a id="contributors"></a>')[1];
  assert.ok(credits && credits.trim().split('\n').length === 1);
  assert.doesNotMatch(credits, /<table|<img|<h[1-6]/);
  const expected = new Map([['YukiTojo', [5, 'reiyuki-gemini-chan']], ['Me109K4C3', [4, 'mk21-muse-miemie']]]);
  for (const [login, [issue, characterId]] of expected) {
    const person = contributors.find(c => c.login === login);
    assert.equal(person.issue, issue);
    assert.equal(person.characterId, characterId);
    const c = characters.find(c => c.id === characterId);
    assert.ok(allowsUse(reviews, characterId, 'featured'));
    assert.ok(person.title[lang]?.trim() && person.contribution[lang]?.trim());
    for (const link of [`https://github.com/${login}`, `https://github.com/SelinLee/ai-moe-atlas/issues/${issue}`,
                       `https://selinlee.github.io/ai-moe-atlas/${lang}/characters/${characterId}/`]) {
      assert.ok(credits.includes(`href="${link}"`), link);
    }
    assert.ok(credits.includes(person.title[lang]));
    assert.ok(archive.includes(c.originalPublication), c.originalPublication);
    assert.ok((markdown + archive).includes(c.licenseUrl), c.licenseUrl);
  }
  const picks = archive.split('<a id="references"></a>')[0].split('\n').filter(line => line.startsWith('**['));
  assert.equal(picks.length, categories.length);
  for (const category of categories) {
   assert.ok(categorySections.includes(`<a id="${category}"></a>\n\n### `), category);
   const key = {animations:'animation', 'desktop-pets':'interactive'}[category] ?? category;
   assert.ok(contents.includes(`href="https://selinlee.github.io/ai-moe-atlas/${lang}/collection/?category=${key}"`));
   assert.ok(contents.includes(`<a id="${category}"></a>`));
   const entries = picks.find(row => row.includes(`](#${category})`)).split('** · ')[1];
   const targets = [...entries.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map(match=>match[1]);
   const row = contents.split('\n').find(line => line.includes(`<a id="${category}"></a>`));
   const featured = [...row.split('</td><td>')[1].matchAll(/href="([^"]+)"/g)].map(match => match[1]);
   assert.deepEqual(featured, targets.map(url => url.startsWith('DOODLE.') ? 'docs/' + url : url), category);
   if (category === 'references') {
    assert.deepEqual(targets, [
     `https://selinlee.github.io/ai-moe-atlas/${lang}/chibi/`, `DOODLE.${lang}.md`, `https://selinlee.github.io/ai-moe-atlas/${lang}/emotes/`,
     `https://selinlee.github.io/ai-moe-atlas/${lang}/douyin/`, ...projectChannels.map(channel=>channel.url),
    ]);
    assert.ok(categorySections.includes(`(../public/generated/README.md#${lang})`));
    continue;
   }
   const links = targets.map(target => {
    const url = new URL(target);
    if (url.hostname === 'selinlee.github.io') {
     assert.ok(url.pathname.startsWith(`/ai-moe-atlas/${lang}/`), url.href);
    }
    if (directEntryLinks[category]) {
     assert.ok(directEntryLinks[category].has(url.href), `${category}: ${url.href}`);
    }
    if (category === 'characters') {
     assert.ok(characters.some(character => url.href === `https://selinlee.github.io/ai-moe-atlas/${lang}/characters/${character.id}/`), url.href);
    }
    return url.href;
   });
   assert.equal(links.length, 3, category);
   assert.equal(new Set(links).size, 3, category);
  }
 });
 test(`${file}: selected reference sheets lead with provenance and working local links`,async()=>{
  const markdown=await read(file);
  const sections = [directory, galleries].map(title => markdown.indexOf(`## ${title}\n`));
  const [directoryStart, galleryStart] = sections;
  assert.ok(0 < directoryStart && directoryStart < galleryStart);
  const intro = markdown.slice(0, directoryStart);
  for (const route of ['', 'assets/', 'collection/']) {
   assert.ok(intro.includes(`(https://selinlee.github.io/ai-moe-atlas/${lang}/${route})`));
  }
  const preview = screenshots[lang];
  const path = `docs/screenshots/${preview.file}`;
  assert.equal(preview.url, `https://selinlee.github.io/ai-moe-atlas/${lang}/`);
  assert.ok(intro.includes(`](${path})](${preview.url})`), 'The original screenshot links to the homepage above the directory');
  assert.ok(intro.indexOf(path) < intro.indexOf('rough-doodle-v1'));
  assert.doesNotMatch(intro, /<details/);
  assert.equal(markdown.split(path).length, 2);
  assert.equal(createHash('sha256').update(await readFile(new URL(path,root))).digest('hex'), preview.sha256);
  assert.match(intro, /<img src="public\/generated\/rough-doodle-v1\//);
  const gallery = markdown.slice(galleryStart);
  assert.ok(gallery.indexOf('super-chibi-v1')<gallery.indexOf('ai-models-v5'),'Chibi sheets are the primary visual');
  const chibiImages=[...gallery.matchAll(/<img src="(public\/generated\/super-chibi-v1\/[^"]+)"/g)];
  assert.deepEqual(chibiImages.map(i=>i[1]),chibi.assets.map(a=>`public/${a.preview.path}`));
  const sheetGuide = await read(`docs/CHIBI.${lang}.md`);
  const notice = sheetGuide.split('\n\n').find(block => block.startsWith({zh:'本项目基于',en:'This project used AI',ja:'本プロジェクトが'}[lang]));
  assert.ok(notice && gallery.includes(notice));
  assert.ok(!markdown.includes('ai_video'));
  assert.ok(gallery.includes(chibi.attributionNote[lang]));
  for(const a of chibi.assets){
   assert.ok(gallery.includes(`href="public/${a.original.path}"`),'Full turnaround is linked');
   assert.equal(createHash('sha256').update(await readFile(new URL(`public/${a.preview.path}`,root))).digest('hex'),a.preview.sha256);
  }
  assert.ok(gallery.includes('ai-models-v5'));
  const images=[...gallery.matchAll(/!\[[^\]]+\]\((public\/generated\/[^)]+)\)/g)];
  assert.equal(images.length,6);
  assert.deepEqual(images.map(i=>i[1]),references.assets.map(a=>`public/${a.preview.path}`));
  assert.ok(gallery.includes(references.notice[lang]),'Generation and rights labels remain visible');
  for(const a of references.assets){
   const bytes=await readFile(new URL(`public/${a.preview.path}`,root));
   assert.equal(createHash('sha256').update(bytes).digest('hex'),a.preview.sha256);
   for(const author of a.attribution)assert.ok(gallery.includes(author.name));
  }
  assert.doesNotMatch(markdown, /models\/deep-whale-maid|#model-preview/);
  assert.ok(markdown.includes('RIGHTS.md'));
  for(const source of [file, `docs/UPDATES.${lang}.md`]) {
   for(const [,target] of (await read(source)).matchAll(/(?:\]\(|(?:href|src)=")([^\s"\)]+)/g)){
   if(/^(?:https?:|#)/.test(target))continue;
   await stat(new URL(target.split('#')[0], new URL(source, root)));
   }
  }
 });
}
