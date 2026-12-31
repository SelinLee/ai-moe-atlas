import {checkPaging} from './resource-paging-browser.mjs';
import {ready, allResults, inspectCards} from './resource-browser-helpers.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {readInteractiveStars,readPendingAnimationCandidates} from '../scripts/lib/resources.mjs';
import {readLikeArchive} from '../scripts/lib/like-archive.mjs';
import {repo} from '../src/lib/repo.mjs';
import {byPublicationTime,beijingTime} from '../src/lib/animation-ranking.mjs';
import {rankSongsByLikes} from '../src/lib/song-ranking.mjs';
import {unlistedSourceLeads} from '../src/lib/source-leads.mjs';
import {galleryGrants} from '../src/lib/usage-policy.mjs';
import {articleFiguresByPost} from './portrait-sources-browser.mjs';
const registry=JSON.parse(await readFile('content/resources.json','utf8'));
const signed=JSON.parse(await readFile('content/research/2026-12-26/signed-avatar-directory-review.json','utf8'));
const leads=JSON.parse(await readFile('content/leads.json','utf8'));
const songs=JSON.parse(await readFile('content/songs.json','utf8'));
const collections=JSON.parse(await readFile('content/resource-collections.json','utf8'));
const uploadEvidence=JSON.parse(await readFile('content/upload-cover-links.json','utf8'));
const pendingCoversByPublication=new Map(uploadEvidence.pending.map(row=>[`https://www.bilibili.com/video/${row.bvid}/`,row]));
const uploadCoverTargets=new Map([...uploadEvidence.covers, ...uploadEvidence.bilibiliFirstFrames,...uploadEvidence.bilibiliPostImages, ...uploadEvidence.githubIssueImages,...uploadEvidence.hatenaPostImages,...uploadEvidence.noteCovers, ...uploadEvidence.githubCovers, ...uploadEvidence.projectExternalPreviews, ...uploadEvidence.steamCovers, ...uploadEvidence.youtubeCovers, ...uploadEvidence.appleMusicCovers, ...uploadEvidence.niconicoCovers, ...uploadEvidence.musicPageCovers].map(cover=>[cover.publication,cover.linkUrl??cover.imageUrl]));
const registeredSourceCovers=new Map([...uploadEvidence.covers,...uploadEvidence.githubCovers,...uploadEvidence.projectExternalPreviews]
  .map(cover=>[cover.publication,cover]));
for(const link of uploadEvidence.linkedSourcePreviews){
  const cover=registeredSourceCovers.get(link.referencedPublication);
  uploadCoverTargets.set(link.publication,cover.linkUrl??cover.imageUrl);
}
for (const [publication, section] of articleFiguresByPost) {
  if (!uploadCoverTargets.has(publication)) uploadCoverTargets.set(publication,section);
}
const songCoverSources=new Map([...uploadEvidence.musicPageCovers,...uploadEvidence.youtubeCovers]
 .filter(cover=>cover.documentUrl && cover.documentUrl!==cover.publication)
 .map(cover=>[cover.publication,cover.documentUrl]));
const rankedSongs=rankSongsByLikes(songs,new Map(registry.records.map(record=>[record.id,record])));
const pending=await readPendingAnimationCandidates(registry,new URL('../',import.meta.url));
const starRecords=await readInteractiveStars(registry,new URL('../',import.meta.url));
const currentSnapshot=JSON.parse(await readFile(registry.pendingAnimationEvidence.path,'utf8'));
const animationCount=registry.records.filter(r=>r.category==='animation').length;
const ranked=registry.records.filter(r=>r.likes).sort((a,b)=>
  b.likes.count-a.likes.count||b.publicationDate.localeCompare(a.publicationDate)||a.id.localeCompare(b.id));
const likeArchives=await readLikeArchive(new URL('../',import.meta.url));
const uploaderIds=new Map(likeArchives.map(archive=>[archive.path,new Map(
  JSON.parse(archive.bytes).videos.map(video=>[video.bvid,video.publisherId])
)]));
const failureHistory=likeArchives
  .flatMap(archive=>archive.refreshFailures.map(failure=>({...failure,route:archive.route,archivedAt:archive.capturedAt})))
  .sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt)||
    Date.parse(a.archivedAt)-Date.parse(b.archivedAt)||b.route.localeCompare(a.route));
const latestFailureByBvid=new Map(failureHistory.map(failure=>[failure.bvid,failure]));
const unresolvedFailures=ranked.flatMap(record=>{
  const failure=latestFailureByBvid.get(record.bvid);
  return failure && Date.parse(failure.observedAt)>Date.parse(record.likes.observedAt) ? [failure] : [];
});
const interactiveCount=registry.records.filter(r=>r.category==='interactive').length;
const personas=registry.records.filter(r=>r.category==='personas');
const projectChannels=JSON.parse(await readFile('content/project-video-channels.json','utf8'));
const remainingLeads=unlistedSourceLeads(registry.records,leads);
const sourceCount=registry.records.filter(r=>r.category==='sources').length+remainingLeads.length;
const origin=process.env.ATLAS_TEST_URL??'http://127.0.0.1:4322/ai-moe-atlas';
await mkdir('.qa',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await checkPaging(browser,origin);
 for(const lang of ['zh','en','ja']){
  const response=await page.goto(`${origin}/${lang}/`,{waitUntil:'networkidle'});assert.equal(response.status(),200);
  assert.equal(await page.locator('[data-category-link]').count(),10);
  const chart=page.locator('.portal-chart');
  const shuffle=chart.getByRole('button',{name:{zh:'换一批',en:'Shuffle',ja:'入れ替え'}[lang]});
  assert.ok(await shuffle.isVisible());
  assert.equal(await chart.locator('.feed-heading a').evaluate(a=>a.href),`${origin}/${lang}/collection/?category=animation&sort=likes`);
  const shelves=await page.locator('.home-channels .directory-entry').evaluateAll(links=>links.map(a=>a.href));
  const seen=new Set(shelves);
  const compact=new Intl.NumberFormat(lang,{notation:'compact',maximumFractionDigits:1});
  for(let draw=0;draw<3;draw++){
   if(draw)await shuffle.click();
   const entries=await chart.locator('li').evaluateAll(items=>items.map(item=>({
    place:item.value,rank:item.querySelector('.chart-number').textContent,href:item.querySelector('a').href,
    title:item.querySelector('strong').textContent,count:item.querySelector('.chart-count').textContent,
    tooltip:item.querySelector('.chart-count').title,
   })));
   assert.equal(entries.length,5);
   const times=[];
   for(const [i,entry] of entries.entries()){
    assert.ok(!seen.has(entry.href),'Chart entries should be new across shelves and draws');
    seen.add(entry.href);
    assert.ok(!i||entry.place>entries[i-1].place);
    const video=ranked[entry.place-1];
    assert.equal(entry.href,video.url);
    assert.equal(entry.rank,String(entry.place).padStart(2,'0'));
    assert.equal(entry.title,video.title[lang]);
    assert.equal(entry.count,compact.format(video.likes.count));
    assert.ok(entry.tooltip.endsWith(beijingTime.format(new Date(video.likes.observedAt))+' UTC+8'));
    times.push(Date.parse(video.likes.observedAt));
   }
   const period=new Intl.DateTimeFormat(lang,{timeZone:'Asia/Shanghai',dateStyle:'short'}).formatRange(Math.min(...times),Math.max(...times));
   // Chrome and Node use different space widths around the English range separator.
   const caption = await chart.locator('p').textContent();
   assert.ok(caption.replaceAll('\u2009', ' ').endsWith(period.replaceAll('\u2009', ' ')), `${caption} / ${period}`);
  }
  await page.route('**/home/*.json',route=>route.fulfill({status:503,body:''}),{times:1});
  await page.reload({waitUntil:'networkidle'});
  assert.ok(await shuffle.isHidden());
  assert.deepEqual(await chart.locator('ol a').evaluateAll(links=>links.map(a=>a.href)),ranked.slice(0,5).map(r=>r.url));
  async function openCategory(key){
    await page.locator(`[data-category-link="${key}"]`).click();
    await page.waitForFunction(c=>document.querySelector('.directory-sidebar [aria-current="true"]')?.dataset.scope===c,key);
    const link=page.locator('#directory-category-page');
    const destination=await link.evaluate(anchor=>anchor.href);
    await link.click();
    await page.waitForURL(destination);
    if(destination.includes('/resources/')) await ready(page);
  }
  await openCategory('references');
  const projectWorks=page.locator('#reference-resources');
  const entries=await projectWorks.locator('.project-links a').evaluateAll(links=>links.map(link=>link.href));
  assert.deepEqual(entries, [
   `${origin}/${lang}/chibi/`, `https://github.com/SelinLee/ai-moe-atlas/blob/889e2cc17f5f3da3a064c3dfe627a55c68ac1b05/docs/DOODLE.${lang}.md`, `${origin}/${lang}/emotes/`,
   `${origin}/${lang}/references/`, `https://github.com/SelinLee/ai-moe-atlas/blob/main/public/generated/README.md#${lang}`,
   `${origin}/${lang}/douyin/`,
   ...projectChannels.map(channel=>channel.url),
  ]);
  assert.equal(await projectWorks.locator(`a[href$="/README.md#${lang}"]`).count(),1);
  const galleryPage=await context.newPage();
  await galleryPage.goto(`${origin}/${lang}/douyin/`);
  const posts=registry.records.filter(r=>r.awemeId && r.relations.some(link=>projectChannels.some(channel=>channel.url===link.url)));
  assert.ok(posts.length>0);
  assert.deepEqual(await galleryPage.locator('.directory-entry').evaluateAll(links=>links.map(a=>[a.href,a.querySelector('strong').textContent])),
    posts.map(r=>[r.url,r.title[lang]]));
  await galleryPage.goto(`${origin}/${lang}/emotes/`);
  const sets=galleryPage.locator('.emote-set');
  assert.equal(await sets.count(),7);
  for(const set of await sets.all()){
    assert.equal(await set.locator('.emote-grid a').count(),12);
    const id=await set.getAttribute('id');
    const banner=set.locator('.album-banner');
    const url=`${origin}/generated/doodle-emotes-v1/wechat/${id}/banner-750x400.jpg`;
    assert.equal(await banner.evaluate(link=>link.href),url);
    const image=await banner.locator('img').evaluate(async img=>{
      img.loading='eager';
      if(!img.complete)await new Promise((resolve,reject)=>{
        img.addEventListener('load',resolve,{once:true});
        img.addEventListener('error',()=>reject(new Error(`Cannot load ${img.src}`)),{once:true});
      });
      await img.decode();
      return {src:img.currentSrc,width:img.naturalWidth,height:img.naturalHeight,alt:img.alt};
    });
    assert.equal(image.src,url);
    assert.deepEqual([image.width,image.height],[750,400]);
    assert.ok(image.alt.trim());
  }
  await galleryPage.locator('.emote-grid img').evaluateAll(images=>Promise.all(images.map(async image=>{
    image.loading='eager';
    if(!image.complete)await new Promise((resolve,reject)=>{
      image.addEventListener('load',resolve,{once:true});
      image.addEventListener('error',()=>reject(new Error(`Cannot load ${image.src}`)),{once:true});
    });
    await image.decode();
    if(image.naturalWidth!==192)throw Error('Invalid emote preview');
  })));
  await galleryPage.locator('.character-links a[href="#qwen"]').click();
  const sleepy=galleryPage.locator('#qwen-sleepy a');
  assert.ok(await sleepy.isVisible());
  await sleepy.click();
  assert.equal(new URL(galleryPage.url()).pathname,'/ai-moe-atlas/generated/doodle-emotes-v1/qwen/10-sleepy.png');
  assert.equal(await galleryPage.locator('img').evaluate(image=>image.naturalWidth),512);
  await galleryPage.close();
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  const collectionOrder=await page.locator('[data-category-link]').evaluateAll(links=>links.slice(4,7).map(link=>link.dataset.categoryLink));
  assert.deepEqual(collectionOrder,['stickers','rigs','comics']);
  assert.equal(await page.locator('main h1').count(),1);
  assert.equal(await page.locator('[data-category-link="sources"] .resource-category-count strong').innerText(),String(sourceCount));
  assert.ok(await page.locator('[data-category-link="sources"]').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight),'All categories fit the desktop first screen');
  const cards=await page.locator('[data-category-link]').evaluateAll(links=>links.map(a=>a.href));
  for(const url of cards){const r=await context.request.get(url);assert.equal(r.status(),200,url);}
  await page.screenshot({path:`.qa/resources-home-${lang}-desktop.png`});
  const visibleRecords=page.locator('[data-resource-category]:visible');
  for(const [category, entries] of Object.entries(collections)){
   await openCategory(category);
   await page.waitForFunction(c=>document.querySelector("#resource-category")?.value===c, category);
   const ids=await allResults(page);
   const expectedIds=entries.map(entry=>entry.id);
   assert.deepEqual(category==='comics'?ids:[...ids].sort(),category==='comics'?expectedIds:[...expectedIds].sort());
   assert.equal(await page.locator('#resource-count').innerText(),String(entries.length));
   if(category==='stickers'){
    const mood={zh:'害羞',en:'Shy',ja:'照れ'}[lang];
    await page.locator('#resource-search').fill('GPT '+mood);await ready(page);
    assert.deepEqual(await visibleRecords.evaluateAll(cards=>cards.map(card=>card.id)),['kiriyuki-nekowhale-sticker-source']);
   }
   if(category==='rigs'){
    for(const format of ['mmd','vrm','warudo','vrchat','blender','ysm','2.5d','langcore','live2d']){
     const button=page.locator(`[data-resource-type-filter="${format}"]`);
     await button.click();
     await ready(page);
     assert.equal(new URL(page.url()).searchParams.get('type'),format);
     assert.equal((await allResults(page)).length,entries.filter(entry=>entry.format===format).length);
    }
    await page.reload();
    await page.waitForSelector('[data-resource-type-filter="live2d"][aria-pressed="true"]:visible');
    await page.locator('#resource-category').selectOption('sources');
    assert.equal(new URL(page.url()).searchParams.has('type'),false);
   }
   if(category==='comics'){
    await page.goto(`${origin}/${lang}/resources/?category=comics#ai-girls-upload-43-original`);
    await ready(page);
    const sequenceLabel=page.locator('#ai-girls-upload-43-original .pill').filter({hasText:'AI GIRLS'});
    assert.equal(await sequenceLabel.innerText(),{zh:'AI GIRLS · 投稿顺序 43 · 第 39 话',en:'AI GIRLS · Upload 43 · Episode 39',ja:'AI GIRLS · 投稿順 43 · 第39話'}[lang]);
    await page.goto(`${origin}/${lang}/resources/?category=comics#ai-girls-upload-38-original`);
    await ready(page);
    assert.equal(await page.locator('#ai-girls-upload-38-original .pill').filter({hasText:'AI GIRLS'}).innerText(),{zh:'AI GIRLS · 投稿顺序 38',en:'AI GIRLS · Upload 38',ja:'AI GIRLS · 投稿順 38'}[lang]);
    const original=entries[1];
    await page.goto(`${origin}/${lang}/resources/?category=comics#${original.id}`);
    await ready(page);
    await page.locator(`#${original.id} [data-comic-adaptation]`).click();
    await page.waitForFunction(()=>document.querySelector('#resource-category')?.value==='animation');
    assert.equal(new URL(page.url()).hash,'#'+original.adaptation);
    await ready(page);
    assert.ok(await page.locator('#'+original.adaptation).isVisible());
   }
   await page.goto(`${origin}/${lang}/`,{waitUntil:'domcontentloaded'});
  }
  const personaLink=page.locator('[data-category-link="personas"]');
  assert.equal(await personaLink.locator('strong').innerText(),String(personas.length));
  await openCategory('personas');
  await page.waitForFunction(()=>document.querySelector('#resource-category')?.value==='personas');
  const personaCards=await allResults(page, cards=>cards.map(card=>({
    id:card.id,href:card.querySelector('.resource-original').href,
    copies:card.querySelectorAll('[data-copy-prompt]').length,
    label:card.querySelector('.resource-original').textContent,
    cover:card.querySelector('.upload-cover-link')?.href,
  })));
  assert.equal(personaCards.length,personas.length);
  for(const record of personas){
   const card=personaCards.find(c=>c.id===record.id);
   assert.equal(card.href,record.url);
   assert.equal(card.copies,record.promptArchive?1:0);
   if(record.promptLanguage==='ja'){
    assert.match(card.label,/第 ?4|section 4/);
    assert.equal(card.cover,uploadCoverTargets.get(record.url));
   }
  }
  await page.locator('#resource-search').fill({zh:'日文',en:'Japanese',ja:'日本語'}[lang]);
  await ready(page);
  const matches = new Set(await allResults(page));
  for (const r of personas.filter(r=>r.promptLanguage==='ja')) assert.ok(matches.has(r.id),r.id);
  await page.locator('#resource-search').fill('glm');await ready(page);
  assert.ok(await page.locator('#persona-glm-zcode').isVisible());
  assert.ok(await page.locator('#persona-gpt-coopanion').isHidden());
  const prompt=page.locator('#persona-glm-zcode .prompt');
  await prompt.locator('summary').click();
  const write=prompt.locator('button');
  await page.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async text=>{window.copiedPrompt=text;}
   }});
  });
  await write.click();
  const {path:promptPath,bodyStartLine}=personas.find(record=>record.id==='persona-glm-zcode').promptArchive;
  const expected=(await readFile('public/'+promptPath,'utf8')).split(/\r?\n/).slice(bodyStartLine-1).join('\n');
  assert.equal(await page.evaluate(()=>window.copiedPrompt),expected);
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Clipboard unavailable');};});
  await write.click();
  assert.equal(await page.evaluate(()=>window.getSelection().toString().trim()),expected.trim());
  await page.goto(`${origin}/${lang}/`);
  await openCategory('songs');
  assert.ok(page.url().endsWith(`/${lang}/songs/`));
  await page.locator('[data-song]').first().waitFor({state:'attached'});
  assert.deepEqual(await page.locator('[data-song]').evaluateAll(cards=>cards.map(card=>card.id)),rankedSongs.map(({song})=>song.id));
  const songCovers=await page.locator('[data-song-original] ~ .upload-cover-link').evaluateAll(links=>links.map(a=>[a.closest('article').id,a.href]).sort());
  assert.deepEqual(songCovers,songs.filter(song=>uploadCoverTargets.has(song.original.url)).map(song=>[song.id,uploadCoverTargets.get(song.original.url)]).sort());
  const frameLabel={zh:'视频首帧',en:'First video frame',ja:'動画の最初のフレーム'}[lang];
  for(const frame of uploadEvidence.bilibiliFirstFrames){
    for(const song of songs.filter(s=>s.original.url===frame.publication)){
      assert.equal(await page.locator('#'+song.id+' [data-song-original] ~ .upload-cover-link').textContent(),frameLabel+' ↗');
    }
  }
  const [firstSong]=rankedSongs;
  const firstSongRanking=page.locator('#'+firstSong.song.id+' [data-song-ranking]');
  assert.equal(await firstSongRanking.locator('time').innerText(),beijingTime.format(new Date(firstSong.leading.likes.observedAt)));
  assert.ok((await firstSongRanking.locator('a').getAttribute('href')).endsWith('#'+firstSong.leading.id));
  for(const song of songs){
   const card=page.locator('#'+song.id);
   assert.equal(await card.locator('[data-song-original]').getAttribute('href'),song.original.url);
   const coverSource=songCoverSources.get(song.original.url);
   const sourceLink=card.locator('[data-song-cover-source]');
   assert.equal(await sourceLink.count(),coverSource?1:0);
   if(coverSource)assert.equal(await sourceLink.getAttribute('href'),coverSource);
   assert.deepEqual(await card.locator('[data-song-version]').evaluateAll(links=>links.map(link=>link.href)),
    song.versions.map(version=>registry.records.find(record=>record.id===version.id).url));
  }
  const songVersionCovers = await page.locator('[data-song-version] + .upload-cover-link').evaluateAll(links =>
   links.map(link=>[link.closest('article').id,link.previousElementSibling.dataset.songVersion,link.href]));
  const expectedVersionCovers = rankedSongs.flatMap(({song}) => song.versions.flatMap(version => {
   const record = registry.records.find(record=>record.id===version.id);
   const alternate = uploadEvidence.linkedSourcePreviews.some(link =>
     link.publication===record.url && link.relationRole==='verified-creator-publication');
   const cover = !alternate && uploadCoverTargets.get(record.url);
   return cover && record.url !== song.original.url ? [[song.id,version.id,cover]] : [];
  }));
  assert.deepEqual(songVersionCovers,expectedVersionCovers);
  const pendingSongCovers=await page.locator('[data-song-cover-pending]').evaluateAll(notes=>notes.map(note=>[
    note.closest('[data-song]').id,
    note.closest('li').querySelector('[data-song-version]').dataset.songVersion,
    note.querySelector('time').dateTime,
  ]));
  assert.deepEqual(pendingSongCovers,rankedSongs.flatMap(({song})=>song.versions.flatMap(version=>{
    const resource=registry.records.find(row=>row.id===version.id);
    const pendingCover=pendingCoversByPublication.get(resource.url);
    return pendingCover ? [[song.id,version.id,pendingCover.observedAt]] : [];
  })));
  const otherSongLanguage=lang==='ja'?'en':'ja';
  await page.locator('.language-switch a').filter({hasText:lang==='ja'?'English':'日本語'}).click();
  await page.waitForURL(`${origin}/${otherSongLanguage}/songs/`);
  await page.locator('[data-song]').first().waitFor({state:'attached'});
  assert.equal(await page.locator('[data-song]').count(),songs.length);
  await page.goto(`${origin}/${lang}/`);
  await openCategory('animation');
  const animationIds = await allResults(page);
  assert.equal(animationIds.length,animationCount);
  assert.equal(await page.locator('#resource-count').innerText(),String(animationCount));
  const visibleAnimations=page.locator('[data-resource-category="animation"]:visible');
  assert.deepEqual(animationIds.slice(0,ranked.length),ranked.map(r=>r.id));
  if(pending.length){
   const panel=page.locator('#pending-animation-evidence');
   assert.ok(await panel.isVisible());
   assert.equal(await panel.getAttribute('open'),null);
   await panel.locator('summary').click();
   const candidates=await panel.locator('li').evaluateAll(rows=>rows.map(row=>({
    original:row.querySelector('a')?.href,
    source:row.querySelector('p a')?.href,
    checked:row.querySelector('time')?.dateTime,
   })));
   assert.deepEqual(candidates,pending.map(row=>({
    original:`https://www.bilibili.com/video/${row.bvid}/`,source:row.requestUrl,checked:row.observedAt,
   })));
   const publicPages=pending.filter(row=>row.publicPage?.outcome).map(({publicPage})=>({
    outcome:publicPage.outcome,checked:publicPage.accessedAt,
    time:beijingTime.format(new Date(publicPage.accessedAt)),
   }));
   assert.deepEqual(await panel.locator('[data-pending-public-page]').evaluateAll(rows=>rows.map(row=>({
    outcome:row.getAttribute('data-pending-public-page'),
    checked:row.querySelector('time')?.dateTime,time:row.querySelector('time')?.textContent,
   }))),publicPages);
   if(publicPages.length)assert.ok(await panel.locator('[data-pending-public-page]').first().isVisible());
   const searchProofs=await panel.locator('[data-pending-search-index]').evaluateAll(rows=>rows.map(row=>({
    source:row.querySelector('a')?.href,
    checked:row.querySelector('time')?.dateTime,
    publisher:row.querySelector('[data-pending-search-publisher]')?.textContent,
    publisherUrl:row.querySelector('[data-pending-search-publisher]')?.getAttribute('href'),
   })));
   assert.deepEqual(searchProofs,pending.filter(row=>row.searchIndex).map(row=>({
    source:row.searchIndex.url,checked:row.searchIndex.observedAt,
    publisher:row.searchIndex.publisher,publisherUrl:row.searchIndex.publisherUrl,
   })));
   const musicSources=registry.records.filter(record=>record.category==='sources');
   const expectedMusic=pending.flatMap(row=>{
    const candidate=`https://www.bilibili.com/video/${row.bvid}/`;
    return musicSources.filter(record=>record.relations.some(link=>
     link.role==='pending-animation-title-reference'&&link.url===candidate
    )).map(record=>({candidate,source:record.url,title:record.title[lang]}));
   });
   assert.deepEqual(await panel.locator('[data-pending-original-music]').evaluateAll(rows=>rows.map(row=>({
    candidate:row.closest('li')?.querySelector('a')?.href,
    source:row.querySelector('a')?.href,title:row.querySelector('a')?.textContent?.trim().replace(/ ↗$/,''),
   }))),expectedMusic);
   assert.equal(await page.locator('#resource-count').innerText(),String(animationCount));
  }
  assert.match(await visibleAnimations.first().innerText(),new RegExp(ranked[0].likes.count.toLocaleString(lang)));
  const observed=visibleAnimations.first().locator(`time[datetime="${ranked[0].likes.observedAt}"]`);
  assert.equal(await observed.innerText(),beijingTime.format(new Date(ranked[0].likes.observedAt)));
  assert.ok(await visibleAnimations.first().locator(`a[href="${ranked[0].likes.sourceUrl}"]`).first().isVisible());
  const saved=visibleAnimations.first().locator('a[href*="/evidence/likes/"]');
  const savedResponse=await page.request.get(await saved.evaluate(link=>link.href));
  assert.equal(savedResponse.status(),200);
  assert.equal(createHash('sha256').update(await savedResponse.body()).digest('hex'),ranked[0].likes.evidence.sha256);
  const snapshot=await savedResponse.json();
  assert.equal(snapshot.videos.find(row=>row.bvid===ranked[0].bvid).likes,ranked[0].likes.count);
  const exactPublication=visibleAnimations.first().locator(`time[datetime="${ranked[0].publishedAt}"]`);
  assert.equal(await exactPublication.innerText(),beijingTime.format(new Date(ranked[0].publishedAt)));
  assert.equal(await page.locator('.resource-list video,.resource-list iframe').count(),0);
  const directory = await (await page.request.get(`${origin}/${lang}/collection/index.json`)).json();
  await page.locator('#resource-reset').click();
  const details = await inspectCards(page);
  for (const record of registry.records) {
    const pendingCover=pendingCoversByPublication.get(record.url);
    assert.deepEqual(details.get(record.id).coverCheck,pendingCover ? {
      reason:pendingCover.reason,observedAt:pendingCover.observedAt,href:pendingCover.snapshotUrl,
    } : null, record.id);
  }
  for(const record of ranked){
    const mid=uploaderIds.get(record.likes.evidence.path).get(record.bvid);
    assert.ok(Number.isSafeInteger(mid) && mid>0);
    assert.equal(details.get(record.id).uploader, 'https://space.bilibili.com/'+mid,record.id);
  }
  assert.equal([...details.values()].filter(card=>card.uploader).length, ranked.length);
  assert.deepEqual([...details.keys()].sort(),[...registry.records,...remainingLeads].map(r=>r.id).sort());
  assert.equal([...details.values()].filter(card=>card.failure).length,unresolvedFailures.length);
  for(const failure of unresolvedFailures){
    const notice=details.get(failure.bvid.toLowerCase()).failure;
    assert.equal(notice.observedAt,failure.observedAt);
    assert.equal(notice.text,beijingTime.format(new Date(failure.observedAt)));
    assert.equal(notice.href,origin+'/'+failure.route);
    assert.ok(notice.visible);
  }
  const detailCoverLinks=[...details.values()].filter(c=>c.cover).map(c=>[c.id,c.cover]).sort();
  assert.deepEqual(detailCoverLinks,[...registry.records,...remainingLeads].filter(r=>uploadCoverTargets.has(r.url)).map(r=>[r.id,uploadCoverTargets.get(r.url)]).sort());
  for (const cover of uploadEvidence.bilibiliPostImages.filter(entry=>entry.sourceUrl)) {
    const resource=registry.records.find(record=>record.url===cover.publication);
    const card=details.get(resource.id);
    const label={zh:'原帖配图',en:'Original post image',ja:'元投稿の添付画像'}[lang];
    assert.equal(card.label,label+' ↗');
    assert.equal(card.source,cover.sourceUrl);
    const row=directory.find(entry=>entry.sourceHref===cover.publication);
    assert.equal(row.uploadCoverLabel,label);
    assert.equal(row.uploadCoverSource,cover.sourceUrl);
  }
  const publicationImageLabels={
    'publisher-article-image':{zh:'发布配图',en:'Publication image',ja:'公開記事の画像'},
    'creator-article-cover':{zh:'作者文章封面',en:'Creator’s article cover',ja:'作者記事のカバー'},
    'publisher-release-cover':{zh:'发行封面',en:'Release cover',ja:'リリースのジャケット'},
    'publisher-model-preview':{zh:'项目预览',en:'Project preview',ja:'プロジェクトのプレビュー'},
    'booth-model-listing-image':{zh:'发行封面',en:'Release cover',ja:'リリースのジャケット'},
    'model-card-example':{zh:'生成派生图',en:'Generated adaptation',ja:'生成派生画像'},
    'pixiv-publisher-preview':{zh:'Pixiv 预览文件',en:'Pixiv preview file',ja:'Pixiv プレビュー画像ファイル'},
    'archive-publication-image':{zh:'档案配图',en:'Archive image',ja:'アーカイブ画像'},
    'weekly-editorial-image':{zh:'档案配图',en:'Archive image',ja:'アーカイブ画像'},
    'author-index-video-image':{zh:'档案配图',en:'Archive image',ja:'アーカイブ画像'},
    'indexed-archive-sticker':{zh:'档案配图',en:'Archive image',ja:'アーカイブ画像'},
    'pinned-project-artwork':{zh:'出处配图',en:'Source artwork',ja:'出典の画像'},
    'generated-project-artwork':{zh:'生成派生图',en:'Generated adaptation',ja:'生成派生画像'},
    'upstream-model-cover':{zh:'上游模型封面',en:'Upstream model cover',ja:'元モデルのカバー'},
    'pinned-gallery-image':{zh:'档案配图',en:'Archive image',ja:'アーカイブ画像'},
    'direct-artwork-file':{zh:'出处配图',en:'Source artwork',ja:'出典の画像'},
    'itch-artwork-preview':{zh:'出处配图',en:'Source artwork',ja:'出典の画像'},
    'bilibili-season-cover':{zh:'合集封面',en:'Playlist cover',ja:'合集のカバー'},
    'bilibili-toy-icon':{zh:'项目图标',en:'Project icon',ja:'プロジェクトのアイコン'},
  };
  for (const cover of uploadEvidence.projectExternalPreviews.filter(entry=>Object.hasOwn(publicationImageLabels,entry.sourceKind))) {
    const label=cover.sourceRole==='historical-character-publication'
      ? publicationImageLabels['archive-publication-image'][lang]
      : publicationImageLabels[cover.sourceKind][lang];
    const resource=registry.records.find(record=>record.url===cover.publication);
    const card=details.get(resource.id);
    assert.equal(card.label,label+' ↗');
    const source=cover.sourceUrl===cover.publication ? undefined : cover.sourceUrl;
    assert.equal(card.sourceCount,source ? 1 : 0);
    if (source) assert.equal(card.source,source);
    const row=directory.find(entry=>entry.sourceHref===cover.publication);
    assert.equal(row.uploadCoverLabel,label);
    assert.equal(row.uploadCoverSource,source);
  }
  const pinnedArtworkLabels={
    'character-sheet':{zh:'原作设定图',en:'Original character sheet',ja:'作者公開の設定画'},
    'source-artwork':{zh:'出处配图',en:'Source artwork',ja:'出典の画像'},
  };
  for (const cover of uploadEvidence.githubCovers.filter(entry=>Object.hasOwn(pinnedArtworkLabels,entry.kind))) {
    const label=pinnedArtworkLabels[cover.kind][lang];
    const resource=registry.records.find(record=>record.url===cover.publication);
    const card=details.get(resource.id);
    assert.equal(card.label,label+' ↗');
    assert.equal(card.sourceCount,cover.sourceUrl ? 1 : 0);
    if (cover.sourceUrl) assert.equal(card.source,cover.sourceUrl);
    const row=directory.find(entry=>entry.sourceHref===cover.publication);
    assert.equal(row.uploadCoverLabel,label);
    assert.equal(row.uploadCoverSource,cover.sourceUrl);
  }
  const linkedVideoCoverLabels={
    'creator-video-cover':{zh:'作者投稿封面',en:'Creator’s video cover',ja:'作者の動画カバー'},
    'collection-video-cover':{zh:'合集内作品封面',en:'Collection video cover',ja:'合集内作品のカバー'},
  };
  for (const cover of uploadEvidence.projectExternalPreviews.filter(entry=>Object.hasOwn(linkedVideoCoverLabels,entry.sourceKind))) {
    const label=linkedVideoCoverLabels[cover.sourceKind][lang];
    const resource=registry.records.find(record=>record.url===cover.publication);
    const card=details.get(resource.id);
    assert.equal(card.label,label+' ↗');
    assert.equal(card.source,cover.sourceUrl);
    const row=directory.find(entry=>entry.sourceHref===cover.publication);
    assert.equal(row.uploadCoverLabel,label);
    assert.equal(row.uploadCoverSource,cover.sourceUrl);
  }
  for(const frame of uploadEvidence.bilibiliFirstFrames){
    const card=details.get(registry.records.find(r=>r.url===frame.publication).id);
    assert.equal(card.label,frameLabel+' ↗');
    assert.equal(card.images.filter(([,src])=>src===frame.imageUrl).length,0);
    const rows=directory.filter(entry=>entry.sourceHref===frame.publication);
    assert.ok(rows.some(row=>row.categories.includes('animation')));
    for(const row of rows){
      assert.equal(row.uploadCoverLabel,frameLabel);
      assert.equal(row.uploadCover,frame.imageUrl);
      assert.ok(!row.image);
    }
  }
  const previewLabels = {
    'verified-creator-publication': {zh:'同一投稿人的另一版封面',en:'Cover from the same uploader’s other version',ja:'同じ投稿者による別バージョンのカバー'},
    'original-video': {zh:'作者投稿封面',en:'Creator’s video cover',ja:'作者の動画カバー'},
  };
  const sourcePreview = {zh:'出处预览',en:'Source preview',ja:'出典のプレビュー'};
  for(const link of uploadEvidence.linkedSourcePreviews){
    const registered=registeredSourceCovers.get(link.referencedPublication);
    const card=details.get(registry.records.find(record=>record.url===link.publication).id);
    const label=(previewLabels[link.relationRole] ?? sourcePreview)[lang];
    const source=registered.sourceUrl??link.referencedPublication;
    const href=registered.linkUrl??registered.imageUrl;
    assert.equal(card.label,label+' ↗');
    assert.equal(card.source,source);
    assert.equal(card.images.filter(([,src])=>src===registered.imageUrl).length,0);
    const row=directory.find(entry=>entry.sourceHref===link.publication);
    assert.equal(row.uploadCoverLabel,label);
    assert.equal(row.uploadCoverSource,source);
    assert.equal(row.uploadCover,href);
  }
  const approvedCovers = directory.filter(row=>row.image && row.href.includes('/resources/?category='))
    .map(row=>[row.href.split('#').pop(),row.image.src,row.image.credit,row.image.source]);
  const galleryDetails = [...galleryGrants].map(([characterId, grant]) => ({resource:grant.resource, characterId}));
  const approvedDetails = [...signed.bindings, ...galleryDetails].map(({resource, characterId}) => {
    const row = directory.find(r => r.href.endsWith('#' + resource));
    assert.equal(row.avatarDetail.characterId, characterId);
    assert.deepEqual(details.get(resource).avatar, {character:characterId, license:signed.licenseUrl});
    return [resource, row.avatarDetail.src, '@' + signed.publisher, signed.profile];
  });
  assert.equal([...details.values()].filter(card=>card.avatar).length,approvedDetails.length);
  assert.deepEqual([...details.values()].flatMap(card=>card.images).sort(),[...approvedCovers,...approvedDetails].sort());
  await page.locator('#resource-category').selectOption('animation');
  await ready(page);
  await page.locator('#resource-search').fill('ＱＷＥＮ ＭＶ');await ready(page);
  const qwenMvs=await allResults(page);
  assert.ok(qwenMvs.includes('bv1k1sv6jera'));
  assert.ok(!qwenMvs.includes('bv1qzwp6vehw'));
  await page.locator('#resource-search').fill('千问 MV');await ready(page);
  assert.deepEqual(await allResults(page),qwenMvs);
  await page.locator('#resource-search').fill('花水r_Official');await ready(page);
  assert.ok((await allResults(page)).includes('bv1rkje6geh2'));
  await page.locator('#resource-search').fill('BV1YFn46SEEr');await ready(page);
  assert.equal(await page.locator('[data-resource-category]:visible').count(),1);
  assert.ok((await page.locator('.language-switch a').first().getAttribute('href')).includes('q=BV1YFn46SEEr'));
  await page.reload();await ready(page);assert.equal(await page.locator('[data-resource-category]:visible').count(),1);
  await page.locator('#bv1yfn46seer summary').click();
  assert.ok(await page.locator('#bv1yfn46seer details a[href*="BV1AAnt6qEek"]').isVisible());
  const languageLink=page.locator('.language-switch a').filter({hasText:lang==='ja'?'English':'日本語'});await languageLink.click();
  await page.waitForFunction(()=>document.querySelector('#resource-category')?.value==='animation');
  await ready(page);
  assert.equal(await page.locator('[data-resource-category]:visible').count(),1);
  assert.ok(page.url().includes('category=animation'));
  await page.goto(`${origin}/${lang}/resources/?category=animation#pending-animation-evidence`,{waitUntil:'networkidle'});
  if(pending.length)assert.ok(await page.locator('#pending-animation-evidence').evaluate(panel=>panel.open));
  await page.screenshot({path:`.qa/resources-animation-${lang}-desktop.png`});
  const mvFilter=page.locator('[data-resource-type-filter="mv"]');
  const rankedMvs=ranked.filter(r=>r.subtype==='mv');
  await mvFilter.click();
  assert.equal(await mvFilter.getAttribute('aria-pressed'),'true');
  assert.equal(new URL(page.url()).searchParams.get('type'),'mv');
  const videoResults = () => allResults(page, cards => cards.map(card=>({
    id:card.id, rank:Number(card.querySelector('.resource-byline strong')?.textContent.match(/^#(\d+)/)?.[1]),
  })));
  const byLikes=await videoResults();
  assert.equal(byLikes.length,registry.records.filter(r=>r.category==='animation'&&r.subtype==='mv').length);
  assert.deepEqual(byLikes,rankedMvs.map(r=>({id:r.id,rank:ranked.indexOf(r)+1})));
  const sort=page.locator('#resource-sort');
  await sort.selectOption('recent');
  const recentMvs=[...rankedMvs].sort(byPublicationTime);
  assert.equal(new URL(page.url()).searchParams.get('sort'),'recent');
  assert.deepEqual(await videoResults(),recentMvs.map(r=>({id:r.id,rank:ranked.indexOf(r)+1})));
  await page.locator('#resource-search').fill('BV1C7h16jEHJ');await ready(page);
  await page.reload();
  await ready(page);
  assert.ok(await page.locator('#bv1c7h16jehj').isVisible());
  await languageLink.click();
  await page.waitForSelector('[data-resource-type-filter="mv"][aria-pressed="true"]');
  await ready(page);
  assert.equal(await sort.inputValue(),'recent');
  assert.equal(await page.locator('[data-resource-category]:visible').count(),1);
  await page.locator('#resource-search').fill('');await ready(page);
  await sort.selectOption('likes');
  assert.deepEqual(await allResults(page),rankedMvs.map(r=>r.id));
  if(pending.length){
   await page.locator('#resource-search').fill(pending[0].bvid);await ready(page);
   assert.ok(await page.locator('#pending-animation-evidence[open]').isVisible());
   assert.equal(await page.locator('[data-pending-search]:visible').count(),1);
   assert.equal(await page.locator('#pending-animation-count').innerText(),'1');
   assert.equal(await page.locator('#resource-count').innerText(),'0');
   assert.ok(await page.locator('#resource-empty').isHidden());
   const indexedPublisher=pending.find(row=>row.searchIndex?.publisher)?.searchIndex.publisher;
   if(indexedPublisher){
    await page.locator('#resource-search').fill(indexedPublisher);await ready(page);
    const matchingCandidates=pending.filter(row=>row.searchIndex?.publisher===indexedPublisher);
    assert.equal(await page.locator('[data-pending-search]:visible').count(),matchingCandidates.length);
    assert.equal(await page.locator('#pending-animation-count').innerText(),String(matchingCandidates.length));
   }
   await page.locator('#resource-search').fill('');await ready(page);
  }
  await page.locator('#resource-category').selectOption('interactive');
  await ready(page);
  assert.equal(Number(await page.locator('#resource-count').innerText()),interactiveCount);
  const starIntro=page.locator('[data-resource-intro="interactive"]');
  assert.ok(await starIntro.isVisible());
  assert.equal(await starIntro.locator('a').getAttribute('href'),`${repo}/blob/main/${registry.interactiveStarEvidence.path}`);
  const starCards=await allResults(page,cards=>cards.map(card=>{
   const observation=card.querySelector('[data-star-observation]');
   return {id:card.id,rank:card.dataset.starRank,stars:observation?.dataset.starObservation,
    observedAt:observation?.querySelector('time')?.dateTime,source:observation?.querySelector('a')?.href};
  }));
  assert.deepEqual(starCards.slice(0,starRecords.length),starRecords.map((record,index)=>({
   id:record.id,rank:String(index+1),stars:String(record.stars),observedAt:record.observedAt,source:record.sourceUrl,
  })));
  const unranked=registry.records.filter(record=>record.category==='interactive'&&!starRecords.some(row=>row.id===record.id));
  assert.deepEqual(starCards.slice(starRecords.length).map(card=>card.id).sort(),unranked.map(record=>record.id).sort());
  assert.ok(starCards.slice(starRecords.length).every(card=>card.rank===undefined&&card.stars===undefined));
  assert.ok(await page.locator('#pending-animation-evidence').isHidden());
  assert.ok(await page.locator('#like-evidence').isHidden());
  assert.ok(await page.locator('#resource-types').isHidden());
  assert.equal(new URL(page.url()).searchParams.has('type'),false);
  await page.locator('#resource-search').fill('no-such-work-xyz');await ready(page);assert.ok(await page.locator('#resource-empty').isVisible());
  await page.locator('#resource-reset').click();
  await ready(page);
  assert.equal(Number(await page.locator('#resource-count').innerText()),registry.records.length+remainingLeads.length);
  await page.locator('#resource-category').selectOption('sources');
  assert.equal((await allResults(page)).length,sourceCount);
  for (const [article, number] of [['meimei-ai-trio-original-designs', 1], ['meimei-notebooklm-picture-book', 5], ['meimei-notebooklm-picture-book-2', 6]]) {
    await page.goto(`${origin}/${lang}/resources/?category=sources#${article}`);
    await ready(page);
    const appearance = page.locator('#' + article + ' [data-character-appearances] a');
    assert.equal(await appearance.count(), 1);
    assert.equal(await appearance.evaluate(a => a.href),
      `${origin}/${lang}/characters/mei-notebooklm-chief-librarian/#creator-file-${number}`);
  }
  await page.goto(`${origin}/${lang}/resources/?category=sources#pixiv-ai-girls`);
  await ready(page);
  const gallery=page.locator('[data-resource-category="sources"]:visible h2 a[href="https://www.pixiv.net/artworks/148186519"]');
  assert.equal(await gallery.count(),1);
  assert.equal(await page.locator('#pixiv-ai-girls').locator('xpath=ancestor::article[1]').getAttribute('id'),'zipzippipe-pixiv-ai-girls-gallery');
  await page.goto(`${origin}/${lang}/resources/?category=unknown&q=BV1C7h16jEHJ`);
  await ready(page);
  assert.equal(await page.locator('[data-resource-category]:visible').count(),1);
  assert.ok(await page.locator('#bv1c7h16jehj').isVisible());
  await page.goto(`${origin}/${lang}/resources/?category=animation#like-evidence`);
  const archive=page.locator('#like-evidence[open]');
  await archive.waitFor({state:'visible'});
  assert.ok(await archive.locator('a[href$="/2026-11-07/bilibili-cumulative-likes.json"]').isVisible());
  const pendingArchiveRoute=registry.pendingAnimationEvidence.path.replace('content/research/','/evidence/likes/');
  const pendingArchiveRow=archive.locator('li').filter({has:page.locator(`a[href$="${pendingArchiveRoute}"]`)});
  assert.ok((await pendingArchiveRow.locator('code').innerText()).includes(registry.pendingAnimationEvidence.sha256));
  if(currentSnapshot.scope)assert.equal(await pendingArchiveRow.getAttribute('data-capture-scope'),currentSnapshot.scope);
  await page.setViewportSize({width:320,height:844});
  await page.goto(`${origin}/${lang}/songs/#gokuraku-jodo`);
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${lang}/songs overflows 320px`);
  for(const width of [390,768]){
   await page.setViewportSize({width,height:844});
   for(const route of ['', 'songs/', 'resources/?category=personas','resources/?category=animation&type=mv','resources/?category=interactive',...Object.keys(collections).map(category=>`resources/?category=${category}`)]){
    await page.goto(`${origin}/${lang}/${route}`,{waitUntil:'networkidle'});
    if(route.startsWith('resources/'))await ready(page);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${lang}/${route} overflows ${width}px`);
   }
   if(width===390){await page.goto(`${origin}/${lang}/`);await page.screenshot({path:`.qa/resources-home-${lang}-mobile.png`});}
  }
  await page.setViewportSize({width:1440,height:1000});
  console.log(`Resource navigation, filters, language links and responsive layouts passed: ${lang}`);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
