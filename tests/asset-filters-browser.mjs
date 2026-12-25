import assert from 'node:assert/strict';

export async function checkAssetFilters(page, root, characters, originals) {
  const assets = root + 'assets/';
  const search = page.locator('#asset-query');
  const size = page.locator('#asset-size');
  const license = page.locator('#asset-license');
  const kind = page.locator('#asset-kind');
  const reset = page.locator('#asset-reset');
  const cards = page.locator('.expression-card:visible');
  const packs = page.locator('.asset-section:visible');
  const links = page.locator('.pack-jumps li:not([hidden])');
  const all = [...originals.keys()];
  const filtered = async expected => {
    assert.deepEqual((await cards.locator('[data-original-link]').evaluateAll(nodes =>
      nodes.map(a => a.href.split('/characters/')[1]))).sort(), [...expected].sort());
    const packIds = [...new Set(expected.map(key => key.split('/')[0]))].sort();
    assert.deepEqual((await packs.evaluateAll(items => items.map(item => item.id))).sort(), packIds);
    assert.deepEqual((await links.locator('a').evaluateAll(items => items.map(item => item.hash.slice(1)))).sort(), packIds);
    assert.equal(Number(await page.textContent('#asset-count')), expected.length);
    assert.equal(Number(await page.textContent('#pack-count')), packIds.length);
    assert.equal(await page.isVisible('#asset-empty'), !expected.length);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
  };

  await search.waitFor();
  await filtered(all);
  for (const min of [1024, 2048, 4096]) {
    await size.selectOption(String(min));
    await filtered(all.filter(key => {
      const file = originals.get(key);
      return Math.max(file.width, file.height) >= min;
    }));
  }
  await reset.click();
  const available = characters.filter(c => c.downloadable);
  const ids = [...new Set(available.map(c => c.license))].sort();
  assert.deepEqual(await license.locator('option').evaluateAll(opts => opts.map(o => o.value)), ['', ...ids]);
  for (const id of ids) {
    await license.selectOption(id);
    const packIds = new Set(available.filter(c => c.license === id).map(c => c.id));
    await filtered(all.filter(key => packIds.has(key.split('/')[0])));
  }

  await reset.click();
  await kind.selectOption('turnaround');
  await filtered(all.filter(key => key.endsWith('-turnaround')));
  const gemini = 'reiyuki-gemini-chan/#original-turnaround';
  await search.fill('ＧＥＭＩＮＩ　ReiYuki');
  await filtered([gemini]);
  const url = page.url();
  assert.ok((await page.locator('.language-switch a').first().getAttribute('href')).endsWith(new URL(url).search));
  assert.equal(await packs.locator('[data-matching]').textContent(), '1 / ');
  assert.match(await packs.locator('a[download][href$=".zip"]').getAttribute('href'), /\/packs\/reiyuki-gemini-chan.zip$/);
  await page.reload();
  await filtered([gemini]);
  await size.selectOption('2048');
  await filtered([]);
  await page.goBack();
  await filtered([gemini]);
  await reset.click();
  assert.equal(await search.evaluate(node => document.activeElement === node), true);
  assert.equal(new URL(page.url()).search, '');
  await filtered(all);

  await page.goto(assets + '?q=ReiYuki&license=unknown&kind=invalid&min=-5');
  assert.equal(await size.inputValue(), '');
  assert.equal(await license.inputValue(), '');
  await filtered(all.filter(key => key.startsWith('reiyuki-gemini-chan/')));
  await page.goto(assets + '?kind=avatar#reiyuki-gemini-chan--turnaround');
  await cards.locator('[data-original-link][href$="reiyuki-gemini-chan/#original-turnaround"]').waitFor();
  assert.equal(new URL(page.url()).search, '');
  assert.equal(new URL(page.url()).hash, '#reiyuki-gemini-chan--turnaround');
  assert.ok(await page.locator('.expression-card:target').isVisible());
  await page.locator('#reiyuki-gemini-chan a[href$="#provenance"]').click();
  await page.locator('#provenance:target').waitFor();
  await page.locator('.character-links a[href$="/models/#family-gemini"]').click();
  await page.locator('#family-gemini:target').waitFor();
  await page.locator('a[href$="/assets/?kind=turnaround"]').click();
  await search.waitFor();
  await filtered(all.filter(key => key.endsWith('-turnaround')));
}
