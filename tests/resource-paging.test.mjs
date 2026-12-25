import test from 'node:test';
import assert from 'node:assert/strict';
import { matchResources, pageOf, packRows, unpackRows } from '../src/lib/resource-paging.mjs';
import { resourceNames, resourceBuckets } from '../src/lib/resource-search.mjs';
import { queryBucket } from '../src/lib/directory-search.mjs';

const rows = [
  {category:'animation', subtype:'story', recent:2},
  {category:'animation', subtype:'mv', recent:1},
  {category:'animation', subtype:'mv', recent:0},
  {category:'interactive', star:2, position:6},
  {category:'interactive', rig:'vrm', position:5},
  {category:'interactive', star:1, position:4},
  {category:'sources', comic:0, position:8},
  {category:'sources', comic:1, sticker:true, position:7},
  {category:'sources', rig:'live2d', position:3},
];
const keywords = ['cat', 'whale girl cat', 'whale', 'pet', 'cat', 'pet', 'comic', 'sticker', 'whale'];

test('compact resource rows preserve zero ranks, aliases, missing fields and filter order', () => {
  const input = rows.map((row,i) => ({...row, id:'item-'+i, aliases:i===0?['earlier']:undefined}));
  const compact = JSON.parse(JSON.stringify(packRows(input)));
  const original = JSON.parse(JSON.stringify(input));
  assert.deepEqual(unpackRows(compact),original);
  assert.equal(compact.values.length, original.length);
  assert.ok(compact.values.some(row=>row.length < compact.fields.length));
  const filters = {category:'animation',type:'all',sort:'recent',terms:['cat']};
  assert.deepEqual(matchResources(unpackRows(compact), filters, new Set([0,1,4])),
    matchResources(original, filters, keywords));
});

test('resource queries find all mentions of a BV ID or publisher, including related credits', () => {
  const names = resourceNames(['ＣＡＴ','cat','__proto__'], [{publisher:'Ａlice  Chen'}]);
  const terms = ['cat a bv12345678ab bv12345678ab','chen alice cat b bv12345678ab','c alice'];
  const groups = resourceBuckets([{id:'a'},{id:'b'},{id:'c'}], terms, names, 'r');
  const hits = key => groups[queryBucket(key)].results[key];
  assert.deepEqual(names,['cat','__proto__','alice chen']);
  assert.deepEqual(hits('cat'),[0,1]);
  assert.deepEqual(hits('bv12345678ab'),[0,1]);
  assert.deepEqual(hits('alice chen'),[1]);
  assert.deepEqual(hits('__proto__'),[]);
  assert.deepEqual(hits('c'),[0,1,2]);
});
function filter(category, options = {}) {
  return matchResources(rows, { category, type:'all', sort:'likes', terms:[], ...options }, keywords);
}

test('result ordering is independent of storage pages and retains collection membership', () => {
  assert.deepEqual(filter('all'), [0,1,2,8,5,4,3,7,6]);
  assert.deepEqual(filter('interactive'), [5,3,4]);
  assert.deepEqual(filter('sources'), [8,7,6]);
  assert.deepEqual(filter('comics'), [6,7]);
  assert.deepEqual(filter('stickers'), [7]);
  assert.deepEqual(filter('rigs'), [8,4]);
  assert.deepEqual(filter('rigs', {type:'vrm'}), [4]);
  assert.deepEqual(filter('animation', {type:'mv'}), [1,2]);
  assert.deepEqual(filter('animation', {type:'mv',sort:'recent'}), [2,1]);
  assert.deepEqual(filter('all', {terms:['cat','whale']}), [1]);
  assert.deepEqual(filter('all', {terms:['whale']}), [1,2,8]);
  assert.deepEqual(filter('all', {terms:['missing']}), []);
  assert.deepEqual(matchResources(rows, {category:'animation',type:'all',terms:[]}, []), [0,1,2]);
});

test('deep links target the right page after filtering and reordering', () => {
  const results = filter('all');
  assert.deepEqual(pageOf(results, 4, '1', 6), { page:3, pages:3, start:8, items:[6] });
  assert.deepEqual(pageOf(results, 4, '3', 0).items, [0,1,2,8]);
  assert.deepEqual(pageOf(results, 4, '2', -1).items, [5,4,3,7]);
  assert.equal(pageOf(filter('sources'), 2, null, 6).page, 2);
  assert.equal(pageOf(filter('animation',{sort:'recent'}), 2, null, 0).page, 2);
});

test('invalid and out-of-range page numbers never produce phantom empty pages', () => {
  for (const value of [null, '0', '-2', '1.50', '3xyz', 'Infinity', '0x9', ' 2']) {
    assert.equal(pageOf([12,9,4], 1, value, -1).page, 1);
  }
  assert.deepEqual(pageOf([], 24, '77', 0), {page:1, pages:1, start:0, items:[]});
  assert.equal(pageOf([2,1,3], 2, '99999999999999', -1).page, 2);
  assert.equal(pageOf([2,1,3,4], 2, '4', -1).pages, 2);
});
