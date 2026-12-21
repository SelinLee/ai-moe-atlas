import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const atlas = process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const songs = JSON.parse(await readFile(new URL('../content/songs.json', import.meta.url), 'utf8'));
const catTrack = songs.find(row=>row.id==='humans-are-cats');
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const page = await browser.newPage({viewport:{width:1440,height:960}});
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  const snapshotResponse = await page.request.get(atlas+'/analysis/snapshot.json');
  assert.equal(snapshotResponse.status(),200);
  const snapshot = await snapshotResponse.json();
  const all = snapshot.periods[0];
  assert.ok(all.observedCount>0);
  const knownMonth = snapshot.periods.find(row=>row.id!=='all'&&row.observedCount>0);

  async function open(url) {
    const response = await page.goto(url,{waitUntil:'domcontentloaded'});
    assert.equal(response?.status(),200,url);
  }

  for (const [lang, htmlLang, query] of [
    ['zh','zh-CN','人是猫 白饭'],['en','en','Humans Are Cats plain rice'],['ja','ja','人は猫 白いご飯'],
  ]) {
    const root=atlas+'/'+lang+'/';
    const analysis=root+'analysis/';
    const song=root+'features/humans-are-cats/';
    const rice=root+'memes/plain-rice/';

    await open(root);
    const features=page.locator('.reading-features a');
    assert.deepEqual(await features.evaluateAll(items=>items.map(a=>a.href)),[analysis,song,rice]);
    await open(analysis);
    assert.equal(await page.locator('html').getAttribute('lang'),htmlLang);
    const select=page.locator('#analysis-period');
    assert.equal(await select.inputValue(),'all');
    assert.equal(await page.locator('[data-analysis-group]:visible .chart-type').count(),all.types.length);
    await select.selectOption(knownMonth.id);
    assert.ok(page.url().endsWith('?month='+knownMonth.id));
    assert.equal(await page.locator('[data-analysis-group]:visible').getAttribute('data-analysis-group'),knownMonth.id);
    assert.equal(await page.locator('[data-analysis-group]:visible details ol li').count(),knownMonth.top.length);
    assert.ok((await page.locator('.language-switch a').first().getAttribute('href')).endsWith('?month='+knownMonth.id));
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await select.inputValue(),knownMonth.id);
    if (snapshot.periods.some(row=>row.id==='unknown'&&row.observedCount===0)) {
      await select.selectOption('unknown');
      assert.equal(await page.locator('[data-analysis-group]:visible details').count(),0);
    }

    await open(song);
    assert.equal(await page.locator('[data-cat-version]').count(),catTrack.versions.length);
    assert.equal(await page.locator('#credits ol>li').count(),4);
    assert.equal(await page.locator('#branches a[href*="BV1KmMy6tEJd"]').count(),1);
    assert.ok(await page.locator('#bv1ppkyzrem3 h3').evaluate(el=>el.textContent.includes('Gemini')===false));
    await open(rice);
    assert.ok(await page.locator('[data-meme-example]').count()>=6);
    assert.equal(await page.locator('#origin #bv1bjbu6oem2 time').getAttribute('datetime'),'2026-08-16');
    assert.match(await page.locator('#artwork time').getAttribute('datetime'),/^\d{4}-\d{2}-\d{2}$/);

    await page.setViewportSize({width:320,height:880});
    await page.emulateMedia({colorScheme:'dark'});
    for (const url of [analysis,song,rice]) {
      await open(url);
      const result = await page.evaluate(()=>document.documentElement.scrollWidth);
      assert.equal(result,320,url);
      const og = await page.locator('meta[property="og:image"]').getAttribute('content');
      assert.ok(!og.endsWith('/index.png'));
    }
    await page.setViewportSize({width:1440,height:960});
    await page.emulateMedia({colorScheme:'light'});

    await open(root+'resources/?category=animation#bv1tujd63ejp');
    await page.locator('#bv1tujd63ejp .reading-record-links a').click();
    await page.waitForURL(song+'#bv1tujd63ejp');
    await open(root+'resources/?category=animation#bv1bjbu6oem2');
    await page.locator('#bv1bjbu6oem2 .reading-record-links a').click();
    await page.waitForURL(rice+'#bv1bjbu6oem2');
    await open(root+'songs/#humans-are-cats');
    assert.equal(await page.locator('#humans-are-cats .song-reading a[href$="/features/humans-are-cats/"]').count(),1);
    await open(root+'collection/?q='+encodeURIComponent(query));
    assert.equal(await page.locator('#directory-reading a:visible').count(),2);
    console.log(`Analysis, song and meme checked in ${lang}`);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
