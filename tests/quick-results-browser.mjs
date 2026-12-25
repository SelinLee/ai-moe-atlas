import assert from 'node:assert/strict';

// Compare rendered source URLs with the original title-first search. Navigating
// to a new document for each query keeps the client index cold.
export async function checkQuickResults(browser, root, rows) {
  const page = await browser.newPage({viewport:{width:390, height:844}});
  const requests = [], errors = [];
  page.on('request', req => { if (req.resourceType() === 'fetch') requests.push(req.url()); });
  page.on('pageerror', error => errors.push(error.message));
  const normal = s => s.normalize('NFKC').toLowerCase();
  const entries = page.locator('.directory-entry');
  const hrefs = () => entries.evaluateAll(nodes => nodes.map(a => a.href));
  const more = page.locator('#directory-more');
  const retry = page.locator('#directory-retry');
  const url = query => root + '/collection/?q=' + encodeURIComponent(query);
  const expected = (query, category = '', ranked = false) => {
    const q = normal(query);
    const score = row => normal(row.title) === q ? 0 : normal(row.title).includes(q) ? 1 : 2;
    return rows.filter(r => (!category || r.categories.includes(category)) && (!ranked || r.ranking)
      && q.split(/\s+/).every(term => r.keywords.includes(term)))
      .sort((a,b) => ranked ? a.ranking.place - b.ranking.place : score(a)-score(b))
      .map(r => new URL(r.sourceHref, root).href);
  };
  const kind = source => source.includes('/collection/quick/') ? 'quick' :
    source.includes('/collection/index.json') ? 'full' : source;
  try {
    for (const q of ['ＲｅｉＹｕｋｉ', '千問', 'whale girl', 'ＢＶ１ｆｙＰｎ６Ｓｅｋ９', 'Claude']) {
      requests.length = 0;
      const results = expected(q);
      assert.ok(results.length > 0, q);
      const response = page.waitForResponse('**/collection/quick/*.json*');
      await page.goto(url(q));
      await entries.first().waitFor();
      const bytes = (await (await response).body()).length;
      assert.ok(bytes < 96 * 1024, 'Unexpectedly large query response for ' + q);
      assert.deepEqual(requests.map(kind), ['quick']);
      assert.deepEqual(await hrefs(), results.slice(0,30), q);
      assert.equal(Number.parseInt(await page.locator('#directory-results [role=status]').innerText()), results.length);
      assert.equal(await more.isVisible(), results.length > 30);
    }

    // An edited but unsubmitted query must not change the next page.
    await page.fill('[name="q"]', 'unsubmitted');
    await more.click();
    await entries.nth(59).waitFor();
    assert.deepEqual(await hrefs(), expected('Claude').slice(0,60));
    assert.ok(requests.length <= 5 && !requests.map(kind).includes('full'));

    for (const [q, category, ranked] of [
      ['千问','animation',false], ['DeepSeek','animation',true],
      ['クジラ娘','characters',false], ['ReiYuki','characters',false],
    ]) {
      requests.length = 0;
      const results = expected(q,category,ranked);
      assert.ok(results.length);
      await page.goto(url(q) + '&category=' + category + (ranked ? '&sort=likes' : ''));
      await entries.first().waitFor();
      assert.equal(parseInt(await page.locator('#directory-results [role=status]').innerText()), results.length);
      assert.deepEqual(await hrefs(), results.slice(0,30));
      assert.ok(requests.length <= 5);
      if (results.length > 30) {
        const before = requests.length;
        await more.click();
        await entries.nth(Math.min(60, results.length)-1).waitFor();
        assert.ok(requests.length - before <= 4);
        assert.deepEqual(await hrefs(), results.slice(0,60));
      }
      assert.ok(!requests.map(kind).includes('full'));
    }

    // Both the small page and canonical fallback fail once. A retry must
    // preserve the original submitted term and all previously visible cards.
    requests.length = 0;
    await page.goto(url('Claude'));
    await entries.nth(29).waitFor();
    await page.fill('[name="q"]', 'unsubmitted');
    await page.route(/\/collection\/(?:quick\/p|browse\/)/, r => r.fulfill({json:{revision:'stale'}}), {times:1});
    await page.route('**/collection/index.json*', r => r.fulfill({status:503,body:''}), {times:1});
    await more.click();
    await retry.waitFor();
    assert.deepEqual(await hrefs(), expected('Claude').slice(0,30));
    await retry.click();
    await entries.nth(59).waitFor();
    assert.deepEqual(await hrefs(), expected('Claude').slice(0,60));
    assert.equal(requests.map(kind).filter(k=>k==='full').length, 1);

    for (const response of [{status:503,body:''}, {json:{revision:'stale',results:{}}}]) {
      requests.length = 0;
      await page.route('**/collection/quick/*.json*', r => r.fulfill(response), {times:1});
      await page.goto(url('ReiYuki'));
      await entries.first().waitFor();
      assert.deepEqual(requests.map(kind), ['quick', 'full']);
      assert.deepEqual(await hrefs(), expected('ReiYuki'));
      assert.ok(await retry.isHidden());
    }

    requests.length = 0;
    await page.goto(url('Claude Ninon'));
    await entries.first().waitFor();
    assert.deepEqual(requests.map(kind), ['full']);
    assert.deepEqual(await hrefs(), expected('Claude Ninon').slice(0,30));
    assert.deepEqual(errors, []);
    console.log('Quick lookup, complete sources, continuation and fallback passed for ' + root.split('/').at(-1));
  } finally { await page.close(); }
}
