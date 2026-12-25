import test from 'node:test';
import assert from 'node:assert/strict';
import { directoryPageSize } from '../src/lib/directory-pagination.mjs';
import { queryBucket, isVideoId, normalizeSearch, searchDirectory } from '../src/lib/directory-search.mjs';
import { quickTerms, quickResults } from '../src/lib/quick-results.mjs';

const rows = [
  {title:'Cats', keywords:'cats alice bv12345678ab bv12345678ab', categories:['comics','sources']},
  {title:'Cat', keywords:'cat alice bv12345678ab', categories:['animation'], ranking:{place:2}},
  {title:'Cat', keywords:'cat bob', categories:['animation'], ranking:{place:1}},
  {title:'Paws', keywords:'paws alice cat', categories:['animation']},
];
test('search prioritizes exact names, then title substrings and stable credit matches', () => {
  assert.deepEqual(searchDirectory(rows, 'cat'), [rows[1],rows[2],rows[0],rows[3]]);
  assert.deepEqual(searchDirectory(rows, 'cat alice'), [rows[0],rows[1],rows[3]]);
  assert.deepEqual(searchDirectory(rows, 'cat', 'sources'), [rows[0]]);
  assert.deepEqual(searchDirectory(rows, 'cat', 'animation', true), [rows[2],rows[1]]);
  assert.equal(normalizeSearch('ＢＶ１２３４５６７８ＡＢ'), 'bv12345678ab');
  assert.ok(isVideoId('bv12345678ab'));
  assert.ok(!isVideoId('bv12345678ab?'));
});

test('precomputed names retain distinct creators, aliases and all BV references without double-counting', () => {
  const names = quickTerms([{id:'gpt',name:'ChatGPT / GPT',provider:'OpenAI'}],
    [{name:{zh:'角色',en:'Cat',ja:'猫'},author:'ＢＯＢ',attribution:[{name:'Alice'}]}]);
  for (const name of ['chatgpt','gpt','openai','alice','bob','角色','猫']) assert.ok(names.includes(name));
  const buckets = quickResults(rows, names, 'rev');
  for (const q of ['alice','cat','bob','bv12345678ab']) {
    const {revision,results} = buckets[queryBucket(q)];
    assert.equal(revision,'rev');
    const matches = searchDirectory(rows, q);
    assert.deepEqual(results[q], {total:matches.length, items:matches.map(({keywords,...item}) => item)});
  }
  assert.equal(buckets[queryBucket('bv12345678ab')].results['bv12345678ab'].total,2);
});

test('separate keys in one file keep full counts and only their first display cards', () => {
  const many = Array.from({length:directoryPageSize+4},(_,i)=>({title:'x'+i,keywords:'x',action:{}}));
  const a='a', b=String.fromCharCode(a.charCodeAt(0)+256);
  assert.equal(queryBucket(a),queryBucket(b));
  const data = quickResults([...many,{title:'A',keywords:a},{title:'B',keywords:b}],['x',a,b,'__proto__'],'rev');
  const found = q => data[queryBucket(q)].results[q];
  assert.equal(found('x').total,many.length);
  assert.equal(found('x').items.length,directoryPageSize);
  assert.deepEqual(found('x').items[0],{title:'x0'});
  assert.deepEqual(found(a).items,[{title:'A'}]);
  assert.deepEqual(found(b).items,[{title:'B'}]);
  assert.equal(found('__proto__').total,0);
});
