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

  async function checkTimeline(url, expected, mobile=false) {
    await open(url+'#timeline');
    const markers=page.locator('[data-chronology] .marker');
    await markers.first().waitFor();
    const events=await markers.evaluateAll(items=>items.map(item=>({
      id:item.id,date:item.querySelector('time')?.dateTime,
      x:item.getBoundingClientRect().left,y:item.getBoundingClientRect().top,
    })));
    assert.deepEqual(events.map(e=>e.id),expected);
    assert.deepEqual(events.map(e=>e.date),events.map(e=>e.date).sort());
    const axis=mobile?'y':'x';
    assert.ok(events.slice(1).every((item,i)=>item[axis]>events[i][axis]));
    for (const id of [expected.at(-1),expected[1]]) {
      await page.locator('#'+id).press('Enter');
      const detail=page.locator('[data-chronology] .event:visible');
      assert.equal(await detail.getAttribute('id'),'post-'+id);
      assert.ok(await detail.locator('a[href$="#'+id+'"]').count());
      assert.equal(await page.locator('.language-switch a[href$="#'+id+'"]').count(),3);
      assert.equal(page.url(),url+'#'+id);
    }
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#post-'+expected[1]+':visible').waitFor();
    assert.equal(await page.locator('.marker[aria-current="step"]').getAttribute('id'),expected[1]);
    assert.equal(await page.locator('[data-chronology] .event:visible').count(),1);
  }
  const riceIds=['bv1bjbu6oem2','bv1qa8o6aed1','bv1ffan68e1d','bv153ad6se1s','bv179nq6weis','bv1uhxs6ee3r'];
  const fishIds=['bv1te9xbbers','bili-original','zipzippipe-deepseek-stickers','bv1bjbu6oem2',
    'bv1pgt36veeg','bv1drpn65erx','mizuhara-fat-fish-mmd','dsh-thinking-dial-whale-poses'];

  for (const [lang, htmlLang, query] of [
    ['zh','zh-CN','人是猫 白饭'],['en','en','Humans Are Cats plain rice'],['ja','ja','人は猫 白いご飯'],
  ]) {
    const root=atlas+'/'+lang+'/';
    const analysis=root+'analysis/';
    const song=root+'features/humans-are-cats/';
    const rice=root+'memes/plain-rice/';
    const fish=root+'features/blue-fat-fish/';

    await open(root);
    const features=page.locator('.reading-features a');
    assert.deepEqual(await features.evaluateAll(items=>items.map(a=>a.href)),[root+'models/',analysis,song,rice]);
    await open(analysis);
    assert.equal(await page.locator('html').getAttribute('lang'),htmlLang);
    const select=page.locator('#analysis-period');
    assert.equal(await select.inputValue(),'all');
    assert.equal(await page.locator('[data-analysis-group]:visible .chart-type').count(),all.types.length);
    const months = snapshot.periods.filter(row=>/^\d{4}-\d{2}$/.test(row.id)).reverse();
    const chart = await page.locator('.month-plot .column').evaluateAll(items=>items.map(col=>[
      col.querySelector('time').dateTime, Number(col.querySelector('strong').innerText.replace(/\D/g,'')),
    ]));
    assert.deepEqual(chart,months.map(m=>[m.id,m.count]));
    const bar=page.locator('[data-month="'+knownMonth.id+'"]');
    await bar.click();
    assert.equal(await bar.getAttribute('aria-pressed'),'true');
    assert.equal(await select.inputValue(),knownMonth.id);
    assert.ok(page.url().endsWith('?month='+knownMonth.id));
    assert.equal(await page.locator('[data-analysis-group]:visible').getAttribute('data-analysis-group'),knownMonth.id);
    assert.equal(await page.locator('[data-analysis-group]:visible details ol li').count(),knownMonth.top.length);
    assert.ok((await page.locator('.language-switch a').first().getAttribute('href')).endsWith('?month='+knownMonth.id));
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await select.inputValue(),knownMonth.id);
    assert.equal(await bar.getAttribute('aria-pressed'),'true');
    await bar.click();
    assert.equal(await select.inputValue(),'all');
    assert.equal(page.url(),analysis);
    if (snapshot.periods.some(row=>row.id==='unknown'&&row.observedCount===0)) {
      await select.selectOption('unknown');
      assert.equal(await page.locator('[data-month="unknown"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-analysis-group]:visible details').count(),0);
    }

    await open(song);
    assert.equal(await page.locator('[data-cat-version]').count(),catTrack.versions.length);
    assert.equal(await page.locator('#credits ol>li').count(),4);
    assert.equal(await page.locator('#branches a[href*="BV1KmMy6tEJd"]').count(),1);
    assert.equal(await page.locator('#branches a[href="#bv1kmmy6tejd"]').count(),1);
    assert.equal(await page.locator('#bv1kmmy6tejd time').getAttribute('datetime'),'2026-08-05T10:30:24.000Z');
    assert.equal(await page.locator('#sources a[href$="/2026-12-22/humans-are-cats-early-deepseek-reference.json"]').count(),1);
    assert.ok(await page.locator('#bv1ppkyzrem3 h3').evaluate(el=>el.textContent.includes('Gemini')===false));
    assert.deepEqual(await page.locator('#credits .carry').evaluateAll(items=>items.map(el=>[
      el.parentElement.id, el.classList.contains('audio')?'audio':'visual',
    ])),[['credit-bv1drpn65erx','audio'],['credit-bv1fypn6sek9','visual'],['credit-bv1tujd63ejp','audio']]);
    const stamps=await page.locator('[data-cat-version] time').evaluateAll(items=>items.map(el=>el.dateTime));
    assert.deepEqual(stamps,stamps.toSorted());
    assert.match(await page.locator('#bv1drpn65erx time').innerText(),/20:35:52/);
    assert.match(await page.locator('#bv1fypn6sek9 time').innerText(),/22:17:12/);
    await page.locator('#credits a[href="#bv1fypn6sek9"]').click();
    await page.waitForURL(song+'#bv1fypn6sek9');
    await page.locator('#bv1fypn6sek9 a[href="#credit-bv1fypn6sek9"]').click();
    await page.waitForURL(song+'#credit-bv1fypn6sek9');
    await checkTimeline(fish,fishIds);
    await checkTimeline(rice,riceIds);
    assert.equal(await page.locator('#origin .event a[href*="/content/research/"]').count(),riceIds.length);
    assert.equal(await page.locator('#origin #bv1bjbu6oem2 time').getAttribute('datetime'),'2026-08-16');
    assert.match(await page.locator('#artwork time').getAttribute('datetime'),/^\d{4}-\d{2}-\d{2}$/);

    await page.setViewportSize({width:320,height:880});
    await page.emulateMedia({colorScheme:'dark'});
    for (const url of [analysis,song,rice,fish]) {
      await open(url);
      const result = await page.evaluate(()=>document.documentElement.scrollWidth);
      assert.equal(result,320,url);
      const og = await page.locator('meta[property="og:image"]').getAttribute('content');
      assert.ok(!og.endsWith('/index.png'));
    }
    await checkTimeline(rice,riceIds,true);
    await checkTimeline(fish,fishIds,true);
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
  const staticPage=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:850}});
  await staticPage.goto(atlas+'/zh/memes/plain-rice/#bv1uhxs6ee3r');
  assert.equal(await staticPage.locator('.event:visible').count(),riceIds.length);
  await staticPage.close();
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
