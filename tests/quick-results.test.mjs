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
  const {buckets} = quickResults(rows, names, 'rev');
  for (const q of ['alice','cat','bob','bv12345678ab']) {
    const {revision,results} = buckets[queryBucket(q)];
    assert.equal(revision,'rev');
    const matches = searchDirectory(rows, q);
    assert.deepEqual(results[q], {total:matches.length, items:matches.map(({keywords,...item}) => item)});
  }
  assert.equal(buckets[queryBucket('bv12345678ab')].results['bv12345678ab'].total,2);
});

test('separate keys in one file keep full counts and only their first display cards', () => {
  const many = Array.from({length:directoryPageSize+4},(_,i)=>({title:'x'+i,keywords:'x',categories:['sources'],action:{}}));
  const a='a', b=String.fromCharCode(a.charCodeAt(0)+256);
  assert.equal(queryBucket(a),queryBucket(b));
  const {buckets:data} = quickResults([...many,{title:'A',keywords:a,categories:[]},{title:'B',keywords:b,categories:[]}],['x',a,b,'__proto__'],'rev');
  const found = q => data[queryBucket(q)].results[q];
  assert.equal(found('x').total,many.length);
  assert.equal(found('x').items.length,directoryPageSize);
  assert.deepEqual(found('x').items[0],{title:'x0',categories:['sources']});
  assert.deepEqual(found(a).items,[{title:'A',categories:[]}]);
  assert.deepEqual(found(b).items,[{title:'B',categories:[]}]);
  assert.equal(found('__proto__').total,0);
});

test('a small continuation reuses browse offsets in title order and keeps the ranked view independent', () => {
  const rows = Array.from({length: 2 * directoryPageSize + 1}, (_,i) => ({
    title: i === 60 ? 'cat' : 'story ' + i, keywords:'cat', categories:['animation'], ranking:{place:61-i},
  }));
  rows.push({title:'unrelated', keywords:'dog', categories:['comics']});
  const {buckets, pages} = quickResults(rows, ['cat'], 'r');
  const {views, items} = buckets[queryBucket('cat')].results.cat;
  assert.equal(items[0].title, 'cat');
  assert.equal(pages.size, 0);
  assert.deepEqual(views.all.refs[0], null);
  assert.deepEqual(views.all.refs[1], Array.from({length:30},(_,i)=>i+29));
  assert.deepEqual(views.all.refs[2], [59]);
  assert.deepEqual(views.animation.refs[0].slice(0,3), [60,0,1]);
  assert.deepEqual(views.ranked.refs[0].slice(0,3), [0,1,2]);
  assert.deepEqual(views.comics, {total:0, refs:[]});
});

test('scattered matches share one compact page across equivalent terms and views', () => {
  const rows = Array.from({length:directoryPageSize * 12}, (_,i) => ({
    title:'work ' + i, keywords: i%6 === 0 ? 'cat chat' : 'other', action:{}, categories:['animation'],
    ranking:{place:i+1},
  }));
  const {buckets, pages} = quickResults(rows, ['cat','chat'], 'r');
  const view = term => buckets[queryBucket(term)].results[term].views;
  const key = view('cat').all.refs[1];
  assert.match(key, /^p[a-f0-9]{16}$/);
  assert.equal(key, view('chat').animation.refs[1]);
  assert.equal(key, view('cat').ranked.refs[1]);
  assert.equal(pages.size, 2);
  assert.equal(pages.get(key).revision, 'r');
  assert.equal(pages.get(key).items.length, directoryPageSize);
  assert.equal(pages.get(key).items[0].title, 'work 180');
  assert.ok(pages.get(key).items.every(item => !('action' in item) && !('keywords' in item)));
});
