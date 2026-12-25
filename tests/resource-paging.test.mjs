import test from 'node:test';
import assert from 'node:assert/strict';
import { matchResources, pageOf } from '../src/lib/resource-paging.mjs';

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
