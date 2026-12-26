import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import sharp from 'sharp';
const origin=process.env.ATLAS_TEST_URL??'http://127.0.0.1:4322/ai-moe-atlas';
const chars=JSON.parse(await readFile('content/characters.json','utf8'));
const selections=JSON.parse(await readFile('content/baselines.json','utf8'));
const avatarIds=new Set(JSON.parse(await readFile('content/reviews/artwork-uses.json','utf8'))
 .filter(r=>r.avatarExcerpt?.decision==='allowed').map(r=>r.characterId));
const baselineStates=selections.map(selection=>{
 const character=chars.find(c=>c.id===selection.characterId);
 return !character?'missing':character.preview&&character.downloadable?'ready':avatarIds.has(character.id)?'portrait':'candidate';
});
await mkdir('.qa',{recursive:true});
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true});
const errors=[];
try {
 for(const [lang,htmlLang] of [['zh','zh-CN'],['en','en'],['ja','ja']]){
  // Release the previous locale's cached images, responses and downloads.
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  const page=await context.newPage();
  async function openCharacter(card,id){
   const link=card.locator(`a[href$="/characters/${id}/"]`).first();
   await Promise.all([
    page.waitForURL(`${origin}/${lang}/characters/${id}/`,{waitUntil:'domcontentloaded'}),
    link.click(),
   ]);
  }
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  console.log(`Checking ${lang} routes and downloads`);
  for(const route of ['', 'catalog/', 'references/','chibi/', 'assets/','models/','collection/','contribute/',...chars.map(c=>`characters/${c.id}/`)]){
   const response=await page.goto(`${origin}/${lang}/${route}`,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);assert.equal(await page.locator('html').getAttribute('lang'),htmlLang);
   assert.ok((await page.locator('h1').textContent()).trim());
   const canonical=await page.locator('link[rel="canonical"]').getAttribute('href');
   assert.equal(canonical,`https://selinlee.github.io/ai-moe-atlas/${lang}/${route}`);
   assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),canonical);
   const cover=await page.locator('meta[property="og:image"]').getAttribute('content');
   assert.equal(cover,`https://selinlee.github.io/ai-moe-atlas/og/${lang}/${route.startsWith('characters/')?route.split('/')[1]:'index'}.png`);
   const coverResponse=await context.request.get(`${new URL(origin).origin}${new URL(cover).pathname}`);
   assert.equal(coverResponse.status(),200);
   const coverMeta=await sharp(await coverResponse.body()).metadata();assert.equal(coverMeta.width,1200);assert.equal(coverMeta.height,630);
   await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(async i=>{
    i.loading='eager';
    // Switching a lazy image to eager can precede its new fetch. Wait for load
    // before decode, and fail on real load errors instead of swallowing them.
    if(!i.complete)await new Promise((resolve,reject)=>{
     i.addEventListener('load',resolve,{once:true});
     i.addEventListener('error',()=>reject(new Error(`Image failed: ${i.src}`)),{once:true});
    });
    await i.decode();
   })));
   assert.deepEqual(await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>!i.naturalWidth).map(i=>i.src)),[]);
  }
  await page.goto(`${origin}/${lang}/`,{waitUntil:'domcontentloaded'});
  await page.goto(`${origin}/${lang}/models/`,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('[data-baseline]').count(),baselineStates.length);
  assert.equal(await page.locator('[data-state="ready"]').count(),baselineStates.filter(state=>state==='ready').length);
  assert.equal(await page.locator('[data-state="candidate"]').count(),baselineStates.filter(state=>state==='candidate').length);
  assert.equal(await page.locator('[data-state="missing"]').count(),baselineStates.filter(state=>state==='missing').length);
  assert.equal(await page.locator('[data-state="candidate"] img').count(),0);
  assert.equal(await page.locator('[data-state="portrait"] [data-avatar-excerpt] img').count(),avatarIds.size);
  assert.equal(await page.locator('[data-on-site]').getAttribute('data-on-site'),String(baselineStates.filter(state=>state==='ready'||state==='portrait').length));
  await page.goto(`${origin}/${lang}/assets/`,{waitUntil:'domcontentloaded'});
  const qwenPack=page.locator('.asset-section').filter({has:page.locator('a[href$="/packs/mx1951-qwen.zip"]')});
  const olderQwenPack=page.locator('.asset-section').filter({has:page.locator('a[href$="/packs/zipzippipe-qwen.zip"]')});
  const claudePack=page.locator('.asset-section').filter({has:page.locator('a[href$="/packs/mx1951-claude.zip"]')});
  const qinvPack=page.locator('.asset-section').filter({has:page.locator('a[href$="/packs/qinv-gemini-pro.zip"]')});
  const noncommercial={zh:'仅限非商业用途',en:'Non-commercial only',ja:'非営利利用のみ'}[lang];
  assert.match(await qwenPack.innerText(),/CC0 1\.0/);
  assert.ok(!(await qwenPack.innerText()).includes(noncommercial));
  assert.ok((await olderQwenPack.innerText()).includes(noncommercial));
  assert.match(await claudePack.innerText(),/CC0 1\.0/);
  assert.ok(!(await claudePack.innerText()).includes(noncommercial));
  assert.match(await qinvPack.innerText(),/CC BY-NC-SA 4\.0/);
  assert.ok((await qinvPack.innerText()).includes(noncommercial));
  const qinvResponse=await context.request.get(await qinvPack.locator('a[href$="/packs/qinv-gemini-pro.zip"]').evaluate(a=>a.href));
  assert.equal(qinvResponse.status(),200);
  const qinvZip=await JSZip.loadAsync(await qinvResponse.body());
  const qinvManifest=JSON.parse(await qinvZip.file('manifest.json').async('string'));
  assert.equal(qinvManifest.source.rights.license,'CC-BY-NC-SA-4.0');
  assert.equal(qinvManifest.source.rights.commercial,false);
  assert.equal(qinvManifest.source.pageUrl,'https://github.com/lmy414/ai-girl-stickers/issues/118');
  assert.equal(qinvManifest.source.originalPublication,'https://www.pixiv.net/artworks/150323370');
  assert.deepEqual(qinvManifest.assets.map(a=>a.id),['portrait','smiling','dizzy']);
  for(const o of qinvManifest.source.originals){
   const bytes=await qinvZip.file(o.id+'/original.png').async('nodebuffer');
   assert.equal(createHash('sha256').update(bytes).digest('hex'),o.sha256);
   assert.equal(createHash('sha256').update(await readFile('public/'+o.localPath)).digest('hex'),o.sha256);
  }
  assert.equal(await page.locator('a[href$="/packs/mx1951-deepseek.zip"]').count(),0);
  const claudeArchive=await context.request.get(await claudePack.locator('a[href$="/packs/mx1951-claude.zip"]').evaluate(a=>a.href));
  assert.equal(claudeArchive.status(),200);
  const claudeZip=await JSZip.loadAsync(await claudeArchive.body());
  const claudeManifest=JSON.parse(await claudeZip.file('manifest.json').async('string'));
  assert.equal(claudeManifest.source.rights.license,'CC0-1.0');
  assert.equal(claudeManifest.source.originalPublication,'https://github.com/lmy414/ai-girl-stickers/issues/8');
  assert.deepEqual(await claudeZip.file('portrait/original.png').async('nodebuffer'),await readFile('public/collected/mx1951-claude/portrait/original.png'));
  await page.goto(`${origin}/${lang}/characters/mx1951-deepseek/`,{waitUntil:'domcontentloaded'});
  assert.ok(await page.locator('main a[href="https://github.com/lmy414/ai-girl-stickers/issues/7"]').first().isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?model=stepfun`,{waitUntil:'domcontentloaded'});
  const stepfunCards=page.locator('[data-card]:visible');
  assert.equal(await stepfunCards.count(),3);
  assert.ok(await stepfunCards.locator('a[href$="/characters/fuh-stepfun-dual-forms/"]').first().isVisible());
  assert.ok(await stepfunCards.locator('a[href$="/characters/zipzippipe-stepfun/"]').first().isVisible());
  await openCharacter(stepfunCards,'fuh-stepfun');
  assert.ok(await page.locator('main a[href="https://www.bilibili.com/opus/1250303372583501829"]').first().isVisible());
  assert.ok(await page.locator('main a[href="https://github.com/lmy414/ai-girl-stickers/issues/19"]').isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?model=rwkv`,{waitUntil:'domcontentloaded'});
  const rwkvCard=page.locator('[data-card]:visible');
  assert.equal(await rwkvCard.count(),1);
  await openCharacter(rwkvCard,'zipzippipe-rwkv');
  await page.locator('main a[href="https://www.pixiv.net/artworks/148186519"]').first().waitFor({state:'visible'});
  assert.ok(await page.locator('.detail-art img').isVisible());
  assert.ok(await page.locator('main a[download][href$="/packs/zipzippipe-rwkv.zip"]').isVisible());
  await page.goto(`${origin}/${lang}/?model=muse`,{waitUntil:'domcontentloaded'});
  const museCard=page.locator('[data-card]:visible');
  assert.equal(await museCard.count(),chars.filter(c=>c.entity==='muse').length);
  assert.ok(await museCard.locator('a[href$="/characters/fuh-muse-dual-forms/"]').first().isVisible());
  await openCharacter(museCard,'mk21-muse-miemie');
  const miemieCredit=await page.locator('#credit').innerText();
  assert.ok(miemieCredit.includes('MK-21 与咩咩 (Muse)'));
  assert.ok(miemieCredit.includes('https://github.com/Me109K4C3/miemie-persona'));
  assert.ok(miemieCredit.includes('https://creativecommons.org/licenses/by/4.0/'));
  assert.equal(await page.locator('a[download][href$="/original.png"]').count(),13);
  assert.ok(await page.locator('a[download][href$="/sticker-sheet/original.png"]').isVisible());
  assert.ok(await page.locator('a[download][href$="/packs/mk21-muse-miemie.zip"]').isVisible());
  await page.goto(`${origin}/${lang}/?model=muse`,{waitUntil:'domcontentloaded'});
  await openCharacter(museCard,'shizhi-muse');
  assert.ok(await page.locator('a[href="https://www.bilibili.com/video/BV1jEnD6RE1t/"]').first().isVisible());
  assert.ok(await page.locator('a[href="https://creativecommons.org/licenses/by/4.0/"]').isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?model=mistral`,{waitUntil:'domcontentloaded'});
  const mistralCard=page.locator('[data-card]:visible');
  assert.equal(await mistralCard.count(),3);
  assert.ok(await mistralCard.locator('a[href$="/characters/zipzippipe-mistral-first-portrait/"]').first().isVisible());
  assert.ok(await mistralCard.locator('a[href$="/characters/green-thursday-mistral-chorale/"]').first().isVisible());
  await openCharacter(mistralCard,'zipzippipe-mistral');
  assert.ok(await page.locator('a[href="https://www.bilibili.com/opus/1236803362705375305"]').first().isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?style=mascot`,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#style-filter').inputValue(),'mascot');
  const mascotCards=page.locator('[data-card]:visible');
  assert.equal(await mascotCards.count(),chars.filter(c=>c.style==='mascot').length);
  const official={zh:'官方',en:'Official',ja:'公式'}[lang];
  const mascot={zh:'吉祥物',en:'Mascot',ja:'マスコット'}[lang];
  const mico=mascotCards.filter({has:page.locator('h2 a[href$="/characters/microsoft-mico/"]')});
  assert.equal(await mico.locator('.card-meta span').innerText(),`${official} · ${mascot}`);
  await openCharacter(mico,'microsoft-mico');
  assert.deepEqual((await page.locator('.detail-info .pill').allTextContents()).slice(1),[official,mascot]);
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?model=opencode`,{waitUntil:'domcontentloaded'});
  const opencodeCard=page.locator('[data-card]:visible');
  assert.equal(await opencodeCard.count(),1);
  await openCharacter(opencodeCard,'zipzippipe-opencode');
  assert.ok(await page.locator('a[href="https://www.bilibili.com/opus/1233069202138464289"]').first().isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/?model=mimo`,{waitUntil:'domcontentloaded'});
  const mimoCard=page.locator('[data-card]:visible');
  assert.equal(await mimoCard.count(),1);
  await openCharacter(mimoCard,'fuh-mimo');
  assert.ok(await page.locator('a[href="https://www.bilibili.com/opus/1242097128919007239"]').first().isVisible());
  assert.ok(await page.locator('a[href="https://github.com/lmy414/ai-girl-stickers/issues/35"]').isVisible());
  assert.ok(await page.locator('.detail-art img').isVisible());
  assert.ok(await page.locator('main a[download][href$="/packs/fuh-mimo.zip"]').isVisible());
  assert.equal(await page.locator('main a[download][href$="/original.png"]').count(),5);
  for (const asset of ['fantasy-portrait','round-avatar']) {
    assert.ok(await page.locator(`main a[download][href$="/fuh-mimo/${asset}/original.png"]`).isVisible());
  }
  await page.goto(`${origin}/${lang}/?model=hunyuan`,{waitUntil:'domcontentloaded'});
  const hunyuanCards=page.locator('[data-card]:visible');
  assert.equal(await hunyuanCards.count(),4);
  assert.ok(await hunyuanCards.locator('a[href$="/characters/fuh-hunyuan/"]').first().isVisible());
  assert.ok(await hunyuanCards.locator('a[href$="/characters/fuh-hunyuan-dual-forms/"]').first().isVisible());
  await openCharacter(hunyuanCards,'aliang-hunyuan');
  assert.ok(await page.locator('main a[href="https://creativecommons.org/licenses/by-nc-sa/4.0/"]').isVisible());
  assert.ok(await page.locator('main a[href="https://www.bilibili.com/opus/1270053526331981826"]').first().isVisible());
  assert.equal(await page.locator('main a[download], .detail-art img').count(),0);
  await page.goto(`${origin}/${lang}/characters/zipzippipe-chatgpt/`,{waitUntil:'domcontentloaded'});
  assert.ok(await page.locator('.observation-panel a[href="https://www.bilibili.com/video/BV14phK66Ejw/"]').isVisible());
  await page.goto(`${origin}/${lang}/catalog/`,{waitUntil:'domcontentloaded'});
  await page.locator('#search').fill('ZipZipPipe');
  const expectedCreatorMatches=chars.filter(c=>[c.author,...c.attribution.map(a=>a.name),...Object.values(c.name),...Object.values(c.description)]
    .some(text=>text.toLowerCase().includes('zipzippipe'))).map(c=>c.id).sort();
  const creatorMatches=await page.locator('[data-card]:visible h2 a').evaluateAll(links=>
    links.map(link=>new URL(link.href).pathname.split('/').at(-2)).sort());
  assert.deepEqual(creatorMatches,expectedCreatorMatches);
  const pictured=await page.locator('[data-card]:visible [data-avatar-excerpt] .picture').evaluateAll(links=>
    links.map(link=>new URL(link.href).pathname.split('/').at(-2)).sort());
  assert.deepEqual(pictured,expectedCreatorMatches.filter(id=>avatarIds.has(id)));
  await page.locator('#search').fill('nothing-matches-xyz');await page.locator('#empty-state').waitFor({state:'visible'});
  await page.locator('#clear-filters').click();assert.equal(await page.locator('[data-card]:visible').count(),chars.length);
  await page.locator('[data-kind-filter="collected"]').click();assert.equal(await page.locator('[data-card]:visible').count(),chars.filter(c=>c.kind==='collected').length);
  await page.locator('[data-kind-filter="all"]').click();await page.screenshot({path:`.qa/atlas-${lang}-desktop.png`,fullPage:false});
  await page.setViewportSize({width:390,height:844});
  for(const route of ['','references/','chibi/','assets/','studio/','models/','collection/','characters/deep-whale-maid/']){
   await page.goto(`${origin}/${lang}/${route}`,{waitUntil:'domcontentloaded'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`Mobile overflow: ${lang}/${route}`);
  }
  await page.goto(`${origin}/${lang}/`,{waitUntil:'domcontentloaded'});await page.screenshot({path:`.qa/atlas-${lang}-mobile.png`,fullPage:false});
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`${origin}/${lang}/?model=claude&style=pixel&q=Clawd`,{waitUntil:'domcontentloaded'});
  const clawdMatches=page.locator('[data-card]:visible');
  assert.equal(await clawdMatches.count(),2);
  assert.ok(await clawdMatches.locator('h2 a[href$="/characters/anthropic-clawd-pixel/"]').isVisible());
  assert.ok(await clawdMatches.locator('h2 a[href$="/characters/clawd-desktop/"]').isVisible());
  assert.equal(await page.locator('#style-filter').inputValue(),'pixel');
  const saved=page.url();await page.reload();assert.equal(await clawdMatches.count(),2);
  const other=await context.newPage();await other.goto(saved);assert.equal(await other.locator('[data-card]:visible').count(),2);await other.close();
  await page.locator('#style-filter').selectOption('anime');
  const animeMatches=page.locator('[data-card]:visible');
  assert.equal(await animeMatches.count(),1);
  assert.ok(await animeMatches.locator('a[href$="/characters/ninon-coco/"]').first().isVisible());
  await page.goBack({waitUntil:'domcontentloaded'});assert.equal(await page.locator('#style-filter').inputValue(),'pixel');assert.equal(await clawdMatches.count(),2);
  await page.goForward({waitUntil:'domcontentloaded'});assert.equal(await page.locator('#style-filter').inputValue(),'anime');
  const to=lang==='ja'?'en':'ja';
  const localizedCatalog=new URL(`${origin}/${to}/catalog/`);
  localizedCatalog.search=new URL(page.url()).search;
  await Promise.all([
   page.waitForURL(localizedCatalog.href,{waitUntil:'domcontentloaded'}),
   page.locator(`.language-switch a[hreflang="${to}"]`).click(),
  ]);
  assert.equal(await page.locator('#style-filter').inputValue(),'anime');assert.equal(await page.locator('#search').inputValue(),'Clawd');
  await page.locator('#reset-filters').click();assert.equal(new URL(page.url()).search,'');assert.equal(await page.locator('[data-card]:visible').count(),chars.length);
  await page.locator('#search').pressSequentially('Clawd');
  await page.goBack({waitUntil:'domcontentloaded'});assert.equal(await page.locator('#search').inputValue(),'');
  await page.goForward({waitUntil:'domcontentloaded'});assert.equal(await page.locator('#search').inputValue(),'Clawd');
  await page.goto(`${origin}/${lang}/?model=bad&style=bad&kind=bad`);
  await page.waitForURL(`${origin}/${lang}/catalog/`);
  await page.goto(`${origin}/${lang}/`);
  assert.equal(await page.locator('#featured .directory-card').count(),4);
  assert.equal(await page.locator('#identities .directory-card[data-picture]').count(),6);
  assert.equal(await page.locator('#chibi .directory-card[data-picture]').count(),7);
  await Promise.all([
   page.waitForURL(`${origin}/${lang}/chibi/#gemini`,{waitUntil:'domcontentloaded'}),
   page.locator('#chibi .directory-action[href$="/chibi/#gemini"]').click(),
  ]);
  assert.ok(page.url().endsWith(`/${lang}/chibi/#gemini`));
  assert.equal(await page.locator('[data-chibi-record]').count(),7);
  assert.ok((await page.locator('#gemini > a').getAttribute('href')).endsWith('turnaround-v2.png'));
  await page.goto(`${origin}/${lang}/`);
  await Promise.all([
   page.waitForURL(`${origin}/${lang}/references/#openai`,{waitUntil:'domcontentloaded'}),
   page.locator('#identities .directory-action[href$="/references/#openai"]').click(),
  ]);
  assert.ok(page.url().endsWith(`/${lang}/references/#openai`));
  assert.equal(await page.locator('[data-reference-record]').count(),6);
  await page.goto(`${origin}/${lang}/`);
  await page.locator('a[href$="/catalog/"]').click();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  const shareButton=page.locator('#copy-results');
  const copiedMessage=await shareButton.getAttribute('data-done');
  await shareButton.click();
  await page.locator('#share-status').filter({hasText:copiedMessage}).waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),page.url());
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:()=>Promise.reject(new Error('Denied'))}));
  await shareButton.click();await page.locator('#results-link').waitFor({state:'visible'});assert.equal(await page.locator('#results-link').inputValue(),page.url());
  await page.goto(`${origin}/${lang}/characters/deep-whale-maid/`);
  const packDownload = page.waitForEvent('download');
  await page.locator('.detail-info a[download]').click();
  assert.equal((await packDownload).suggestedFilename(),'deep-whale-maid.zip');
  const imageDownload = page.waitForEvent('download');
  await page.locator('[id="deep-whale-maid--sleepy"] a[download]').click();
  assert.equal((await imageDownload).suggestedFilename(),'standard.png');
  await context.close();
 }
 assert.deepEqual(errors,[]);console.log('Chrome QA passed: localized routes, images, search, filters, mobile layout and downloads.');
}finally{await browser.close();}
