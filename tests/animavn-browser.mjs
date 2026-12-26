import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {blobUrl} from '../src/lib/original-review.mjs';

const origin=process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const site=new URL(origin).origin;
const revision=process.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
const proof=JSON.parse(await readFile('content/research/2026-12-26/animavn-expression-review.json'));
const remote=new Map(proof.sets.slice(1).flatMap(s=>s.files.map(f=>[f.url,f])));
const hash=b=>createHash('sha256').update(b).digest('hex');
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  for(const lang of process.argv.slice(2).length ? process.argv.slice(2) : ['zh','en','ja']) {
    const base=origin+'/'+lang+'/';
    const ctx=await browser.newContext({viewport:{width:1260,height:925},locale:lang,serviceWorkers:'block'});
    const page=await ctx.newPage();
    const errors=[],requests=[];
    let failure=false;
    page.setDefaultTimeout(65000);
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',async route=>{
      const req=route.request();
      if(new URL(req.url()).origin===site && req.resourceType()!=='media') return route.continue();
      if(req.resourceType()==='image' && remote.has(req.url())){
        requests.push({url:req.url(),referrer:req.headers().referer});
        if(!failure) return route.continue();
      }
      return route.abort();
    });
    const goto=async href=>{
      const res=await page.goto(href,{waitUntil:'domcontentloaded',timeout:90000});
      if(res)assert.equal(res.status(),200,href);
      assert.equal(await page.locator('html').getAttribute('lang'),lang==='zh'?'zh-CN':lang);
    };
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url());
    const snap=async name=>{
      if(process.env.ATLAS_QA_DIR) await page.screenshot({path:process.env.ATLAS_QA_DIR+'/'+(revision==='main'?'local':'online')+'-'+lang+'-'+name+'.png'});
    };
    const root=base+'animavn/';
    await goto(root);
    await page.locator('.expressions .filter:visible').waitFor();
    assert.equal(await page.locator('[data-expression]').count(),65);
    assert.equal(await page.locator('video,audio,iframe').count(),0);
    assert.equal(await page.locator('.expressions section').count(),5);
    assert.ok((await page.locator('[data-expression-proof]').getAttribute('href')).includes('/blob/'+revision+'/'));
    assert.equal(await page.locator('.expressions .people img').count(),5);
    await page.locator('.people img').evaluateAll(nodes=>Promise.all(nodes.map(n=>n.decode())));
    assert.equal(requests.length,0,'No eager third-party requests');
    await fits();
    await snap('gallery');
    const dialog=page.locator('.expressions dialog');
    const close=async()=>{await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})};
    for(const set of proof.sets) {
      const block=page.locator('#'+set.key);
      const avatar=page.locator('.people a[href="#'+set.key+'"] img');
      const url=await avatar.evaluate(img=>img.src);
      assert.equal(url,origin+'/'+set.avatar.localPath);
      const res=await page.request.get(url);
      assert.equal(hash(await res.body()),set.avatar.sha256);
      await res.dispose();
      assert.equal(await block.locator('[data-terms]').getAttribute('href'),blobUrl(proof,set.credits.path)+'?plain=1#'+set.creditLines);
      assert.equal(await block.getAttribute('data-credits'),set.attribution);
      assert.equal(await block.locator('a[href$="#pixiv-148186519-'+set.design.position+'"]').count(),1);
      assert.deepEqual(await block.locator('code').allTextContents(),[set.avatar,...set.files].map(f=>f.sha256));
      assert.deepEqual(await block.locator('[data-expression]').evaluateAll(nodes=>nodes.map(n=>[n.href,n.dataset.size])),
        set.files.map(f=>[f.url,f.width+' × '+f.height]));
      const first=block.locator('[data-expression]').first();
      const expected=await first.evaluate(a=>new URL(a.dataset.image,location.href).href);
      const response=page.waitForResponse(r=>r.url()===expected);
      await first.click();
      const image=await response;
      assert.equal(image.status(),200,expected);
      assert.equal(hash(await image.body()),set.files[0].sha256);
      await dialog.locator('img:visible').waitFor();
      assert.equal(await dialog.locator('[data-author]').getAttribute('href'),await block.locator('[data-terms]').getAttribute('href'));
      assert.equal(await dialog.locator('[data-original]').getAttribute('href'),set.files[0].url);
      if(set.key==='deepseek') {
        await page.keyboard.press('ArrowLeft');
        assert.equal(await dialog.locator('[data-original]').getAttribute('href'),set.files.at(-1).url);
        await dialog.locator('[data-next]').click();
        assert.equal(await dialog.locator('[data-original]').getAttribute('href'),set.files[0].url);
      }
      await close();
    }
    assert.equal(requests.length,4);
    assert.ok(requests.every(r=>r.referrer===undefined));
    await page.setViewportSize({width:320,height:760});
    await fits();
    assert.ok(await page.locator('.people span').evaluateAll(names=>names.every(el=>
      el.offsetHeight<=Number.parseFloat(getComputedStyle(el).lineHeight)+1)));
    const search=page.locator('.expressions input');
    await search.fill('Qwen 捏裙');
    assert.equal(await page.locator('[data-expression]:visible').count(),1);
    assert.equal(await page.locator('[data-expression]:visible').getAttribute('id'),'qwen-10');
    await page.locator('#qwen-10').click();
    await dialog.locator('img:visible').waitFor();
    await fits();
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    assert.equal(await dialog.locator('[data-prev]').evaluate(prev=>
      prev.offsetTop===prev.parentElement.querySelector('[data-next]').offsetTop),true);
    await snap('dialog');
    await dialog.locator('[data-close]').click();
    await search.fill('no-such-expression');
    assert.equal(await page.locator('.expressions section:visible').count(),0);
    await page.locator('.filter button').click();
    assert.equal(await page.locator('[data-expression]:visible').count(),65);
    failure=true;
    await page.locator('#claude-01').click();
    const status=dialog.locator('[role="status"]');
    const message=await status.getAttribute('data-error');
    await status.filter({hasText:message}).waitFor();
    assert.equal(await dialog.locator('[data-original]').getAttribute('href'),proof.sets[1].files[1].url);
    await close();
    await page.setViewportSize({width:393,height:852});
    await page.evaluate(()=>window.scrollTo(0,0));
    await snap('mobile');
    const index=await page.request.get(base+'collection/index.json',{timeout:90000});
    assert.ok(index.ok());
    const rows=await index.json();
    await index.dispose();
    const ids=new Map(proof.sets.map(s=>[s.target,s.key]));
    ids.set('animavn-five-character-expressions','');
    ids.set('animavn-visual-novel-engine','');
    ids.set('animavn-deepseek-maid-sticker-set','deepseek');
    for(const [id,key] of ids) {
      const row=rows.find(r=>r.href.endsWith('#'+id));
      assert.ok(row,id);
      if(id.startsWith('persona-animavn-') && key!=='deepseek'){
        const set=proof.sets.find(s=>s.key===key);
        assert.equal(row.image.src,new URL(origin+'/'+set.avatar.localPath).pathname);
        assert.equal(row.image.source,blobUrl(proof,set.credits.path));
        assert.ok(row.image.credit.includes(set.attribution));
      }
      await goto(new URL(row.href,site).href);
      const anchor=page.locator('#'+id+' [data-expressions]');
      await anchor.waitFor();
      assert.equal(await anchor.evaluate(a=>a.href),root+(key?'#'+key:''));
      await fits();
    }
    await goto(base+'collection/?q='+encodeURIComponent('AnimaVN 捏裙'));
    await page.locator('.directory-list a[href$="#persona-animavn-qwen"]').first().waitFor();
    await fits();
    assert.deepEqual(errors,[]);
    console.log(lang,'AnimaVN: 70 hashes, 5 image terms, on-demand originals, keyboard, mobile, fallback, search and 8 resource links passed',revision);
    await ctx.close();
  }
}finally{await browser.close()}
