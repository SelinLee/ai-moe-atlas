import assert from 'node:assert/strict';
import { ready } from './resource-browser-helpers.mjs';

// Test in isolated contexts so a cached file cannot hide a failed or stale request.
export async function checkPaging(browser, origin) {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    if (request.resourceType() === 'fetch') requests.push(request.url());
  });
  const root = origin + '/zh/resources/';
  const list = page.locator('#resource-list');
  const next = page.locator('.resource-pager a[rel=next]').first();
  const ids = () => list.locator('article').evaluateAll(cards => cards.map(c => c.id));
  try {
    const response = await page.goto(root + '?category=animation');
    await ready(page);
    const size = Number(await page.locator('#resource-rows').getAttribute('data-size'));
    const first = await ids();
    assert.equal(first.length, size);
    assert.ok((await response.body()).length < 1024 * 1024, 'The first page must stay below 1 MiB');
    assert.ok(await page.locator('*').count() < 5000);
    assert.deepEqual(requests, [], 'Initial ranking should be readable without fetching the full index');
    assert.ok((await list.locator('article').first().boundingBox()).y < 650);

    await page.route('**/resources/pages/2/**', route => route.fulfill({status:503, body:''}), { times:1 });
    await next.click();
    await page.locator('#resource-error').waitFor();
    assert.ok(await list.isHidden());
    await page.locator('#resource-retry').click();
    await ready(page);
    const second = await ids();
    assert.equal(second.length, size);
    assert.equal(new Set([...first,...second]).size, size*2);
    assert.equal(new URL(page.url()).searchParams.get('page'), '2');
    await page.goBack();
    await ready(page);
    assert.deepEqual(await ids(), first);
    await page.goForward();
    await ready(page);
    assert.deepEqual(await ids(), second);
    await page.reload();
    await ready(page);
    assert.deepEqual(await ids(), second);
    await page.locator('.language-switch a[lang="en"]').click();
    await ready(page);
    assert.deepEqual(await ids(), second);
    await page.locator('#resource-type-compact').selectOption('mv');
    await ready(page);
    assert.equal(new URL(page.url()).searchParams.has('page'), false);
    assert.equal(await list.locator('article[data-resource-type=mv]').count(), size);
    assert.equal(await page.locator('[data-resource-type-filter=mv]').getAttribute('aria-pressed'), 'true');
    assert.ok(!requests.some(url => url.includes('/search.json')));

    // A stale shortcut and a failed fallback must not be interpreted as zero
    // matches. Retry the small query file without throwing away the filters.
    await page.route('**/resources/find/*.json*', route => route.fulfill({json:{revision:'stale', results:{}}}), {times:1});
    await page.route('**/resources/search.json*', route => route.fulfill({json:{revision:'obsolete',keywords:[]}}), { times:1 });
    await page.locator('#resource-search').fill('ＢＶ１Ｃ７ｈ１６ｊＥＨＪ');
    await page.locator('#resource-error').waitFor();
    assert.ok(await page.locator('#resource-empty').isHidden());
    requests.length = 0;
    await page.locator('#resource-retry').click();
    await ready(page);
    assert.deepEqual(await ids(), ['bv1c7h16jehj']);
    assert.equal(requests.filter(u => u.includes('/resources/find/')).length,1);
    assert.ok(!requests.some(u => u.includes('/search.json')));

    // A single failed shortcut must recover using the complete text index.
    requests.length = 0;
    await page.route('**/resources/find/*.json*', route => route.fulfill({status:503,body:''}), {times:1});
    await page.goto(root + '?category=animation&q=BV1YFn46SEEr');
    await ready(page);
    assert.deepEqual(await ids(), ['bv1yfn46seer']);
    assert.equal(requests.filter(u => u.includes('/search.json')).length,1);

    // Publisher names and IDs share the same query files across languages.
    for (const [lang, query, category] of [
      ['en','zipzippipe-pixiv-ai-girls-gallery','sources'],
      ['ja','星落落_oi','animation'], ['zh','千问','animation'],
    ]) {
      requests.length = 0;
      const pending = page.waitForResponse('**/resources/find/*.json*');
      await page.goto(origin + '/' + lang + '/resources/?category=' + category + '&q=' + encodeURIComponent(query));
      await ready(page);
      assert.ok((await (await pending).body()).length < 64 * 1024);
      assert.ok((await ids()).length > 0);
      if (category === 'sources') assert.deepEqual(await ids(), [query]);
      else {
        const previous = await ids();
        await next.click();
        await ready(page);
        assert.ok((await ids()).every(id => !previous.includes(id)));
      }
      assert.equal(requests.filter(u => u.includes('/resources/find/')).length,1);
      assert.ok(!requests.some(u => u.includes('/search.json')));
    }

    await page.goto(root + '?category=animation#' + second[1]);
    await ready(page);
    const target = page.locator('#' + second[1]);
    assert.ok((await target.boundingBox()).y < 80);
    assert.equal(await page.locator('.language-switch a[href$="#' + second[1] + '"]').count(),3);
    await page.locator('#resource-search').fill('one query');
    await page.locator('#resource-search').fill('BV1YFn46SEEr');
    await ready(page);
    assert.deepEqual(await ids(), ['bv1yfn46seer']);
    assert.equal(new URL(page.url()).hash, '');

    // Discard a late page response if the user has already returned to page 1.
    await page.goto(root + '?category=animation');
    await ready(page);
    let finish;
    const held = new Promise(resolve => { finish = resolve; });
    await page.route('**/resources/pages/2/**', async route => {
      await held;
      await route.continue();
    }, { times:1 });
    const started = page.waitForRequest('**/resources/pages/2/**');
    await next.click();
    await started;
    await page.goBack();
    await ready(page);
    const done = page.waitForResponse('**/resources/pages/2/**');
    finish();
    await (await done).finished();
    await page.waitForLoadState('networkidle');
    assert.deepEqual(await ids(), first);

    const anchor = 'zipzippipe-pixiv-ai-girls-gallery';
    await page.goto(root + '?category=animation&type=mv&q=old&page=8#' + anchor);
    await ready(page);
    assert.equal(await list.locator('article[data-current-record]').getAttribute('id'), anchor);
    assert.equal(new URL(page.url()).search, '?category=sources');
    assert.equal(await page.locator('#resource-search').inputValue(), '');
    assert.ok((await page.locator('.language-switch a[lang="ja"]').getAttribute('href')).endsWith('?category=sources#' + anchor));

    for (const lang of ['zh','en','ja']) {
      await page.setViewportSize({width:320,height:840});
      await page.goto(origin + '/' + lang + '/resources/?category=animation');
      await ready(page);
      const metrics = await page.evaluate(() => ({
        width:document.documentElement.scrollWidth,
        brandEnd:document.querySelector('.site-brand').getBoundingClientRect().right,
        preferences:document.querySelector('.site-preferences').getBoundingClientRect().left,
        widths:['#resource-sort','#resource-category','#resource-type-compact'].map(selector =>
          document.querySelector(selector).getBoundingClientRect().width),
      }));
      assert.equal(metrics.width,320);
      assert.ok(metrics.brandEnd <= metrics.preferences, lang);
      assert.ok(metrics.widths.every(w=>w>120), lang);
    }
    assert.deepEqual(errors, []);
    const fallback = await browser.newPage({ javaScriptEnabled:false });
    try {
      await fallback.goto(root);
      assert.deepEqual(await fallback.locator('#resource-list article').evaluateAll(cards=>cards.map(c=>c.id)), first);
      await fallback.locator('.resource-pager a[rel=next]').first().click();
      await fallback.waitForURL(root + 'pages/2/');
      assert.deepEqual(await fallback.locator('#resource-list article').evaluateAll(cards=>cards.map(c=>c.id)), second);
      await fallback.locator('.resource-pager a[rel=prev]').first().click();
      await fallback.waitForURL(root);
    } finally { await fallback.close(); }
    console.log('Pagination, fallback, failed requests, mobile controls, history and deep links passed');
  } finally { await page.close(); }
}
