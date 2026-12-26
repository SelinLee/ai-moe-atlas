import assert from 'node:assert/strict';

export async function ready(page) {
  await page.locator('#resource-list[aria-busy="false"]').waitFor({state:'attached'});
  assert.ok(await page.locator('#resource-error').isHidden(), 'Failed to load ' + page.url());
}

export async function allResults(page, project = cards => cards.map(card => card.id)) {
  await ready(page);
  const select = page.locator('.resource-pager select').first();
  const pages = await select.locator('option').count();
  const count = Number(await page.locator('#resource-count').textContent());
  const size = Number(await page.locator('#resource-rows').getAttribute('data-size'));
  assert.equal(pages, Math.max(1, Math.ceil(count / size)));
  const result = [];
  for (let n = 1; n <= pages; n++) {
    if (n !== Number(await select.inputValue())) {
      await select.selectOption(String(n));
      await ready(page);
    }
    assert.equal(await page.locator('#resource-list').getAttribute('data-page'), String(n));
    const cards = page.locator('[data-resource-category]:visible');
    assert.equal(await cards.count(), Math.min(size, count - result.length));
    result.push(...await cards.evaluateAll(project));
  }
  assert.equal(result.length, count);
  if (pages > 1) {
    await select.selectOption('1');
    await ready(page);
  }
  return result;
}

export async function inspectCards(page) {
  const articles = await allResults(page, cards => cards.map(card => {
    const cover = card.querySelector('.upload-cover-link');
    const source = card.querySelector('.cover-source-link');
    const failure = card.querySelector('[data-like-refresh-failure]');
    const coverCheck = card.querySelector('[data-upload-cover-pending]');
    const observed = failure?.querySelector('time');
    const credit = card.querySelector('figcaption a');
    const avatar = card.querySelector('figure[data-avatar-excerpt]');
    return {
      id: card.id, category: card.dataset.resourceCategory,
      uploader: card.querySelector('[data-bilibili-uploader]')?.href,
      embed: Boolean(card.querySelector('video,iframe')),
      label: cover?.textContent, cover: cover?.href, source: source?.getAttribute('href'),
      sourceCount: card.querySelectorAll('.cover-source-link').length,
      coverCheck: coverCheck && {
        reason: coverCheck.dataset.uploadCoverPending,
        observedAt: coverCheck.querySelector('time').dateTime,
        href: coverCheck.querySelector('a').href,
      },
      avatar: avatar && {
        character: avatar.dataset.avatarExcerpt,
        license: avatar.querySelector('a[href^="https://creativecommons.org/"]')?.href,
      },
      images: [...card.querySelectorAll('img')].map(image => [card.id, image.getAttribute('src'),
        credit.textContent, credit.getAttribute('href')]),
      failure: failure && { observedAt:observed.dateTime, text:observed.innerText, href:failure.querySelector('a').href,
        visible:failure.checkVisibility() },
    };
  }));
  assert.equal(new Set(articles.map(r=>r.id)).size, articles.length);
  assert.ok(articles.every(r=>!r.embed));
  return new Map(articles.map(r=>[r.id,r]));
}
