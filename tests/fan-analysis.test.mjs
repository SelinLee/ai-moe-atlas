import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {analyzeFanCatalog} from '../src/lib/fan-analysis.mjs';
import {byCumulativeLikes} from '../src/lib/animation-ranking.mjs';

const read = async relative => JSON.parse(await readFile(new URL('../'+relative,import.meta.url),'utf8'));

test('analysis preserves the catalog and Bilibili denominators', () => {
  const video = (id,extra={}) => ({
    id,category:'animation',url:'https://www.bilibili.com/video/'+id,bvid:id,subtype:'story',
    publicationDate:'2026-10-02',likes:{count:5,observedAt:'2026-12-19T17:00:00Z',evidence:{path:'verified.json'}},...extra,
  });
  const records = [
    video('first'),
    video('second',{subtype:'mv',publicationDate:'2026-10-01'}),
    video('douyin',{url:'https://www.douyin.com/video/123',publicationDate:null}),
    video('third',{publicationDate:'2026-11-01',likes:{count:0,observedAt:'2026-11-01T14:30:00Z',evidence:{path:'verified.json'}}}),
    video('unverified',{likes:{count:99,observedAt:'2026-10-01T00:00:00Z'}}),
    video('source',{category:'sources'}),
  ];
  const model = analyzeFanCatalog({records,updatedAt:'2026-12-20'},[
    {id:'the-song',versions:[{id:'first'},{id:'second'},{id:'first'}]},
    {id:'another-song',versions:[{id:'third'}]},
  ]);
  const [all,november,october,undated] = model.periods;
  assert.deepEqual([all.count,all.bilibiliCount,all.observedCount],[5,4,3]);
  assert.deepEqual(all.top.map(x=>x.id),['first','second','third']);
  assert.equal(all.observedTo,'2026-12-20');
  assert.deepEqual([november.id,october.id,undated.id],['2026-11','2026-10','unknown']);
  assert.deepEqual([november.top.length,october.top.length,undated.top.length],[1,2,0]);
  assert.equal(undated.observedFrom,null);
  assert.equal(model.songs.versionCount,3);
  assert.equal(model.songs.multipleVersionGroups,1);
});

test('built scope agrees with the catalog ranking and partitions all publication months', async () => {
  const [registry,songs] = await Promise.all([read('content/resources.json'),read('content/songs.json')]);
  const videos = registry.records.filter(row=>row.category==='animation');
  const snapshot = analyzeFanCatalog(registry,songs);
  const [all,...byMonth] = snapshot.periods;
  assert.deepEqual(all.top.map(row=>row.id),videos.filter(row=>row.bvid&&row.likes?.evidence).sort(byCumulativeLikes).slice(0,10).map(row=>row.id));
  for (const period of snapshot.periods) {
    assert.equal(period.types.reduce((sum, row)=>sum+row.count,0),period.count);
    assert.equal(period.types.reduce((sum, row)=>sum+row.observedCount,0),period.observedCount);
    assert.equal(period.types.reduce((sum, row)=>sum+row.topCount,0),period.top.length);
  }
  assert.equal(byMonth.reduce((sum, row)=>sum+row.count,0),videos.length);
  assert.equal(snapshot.songs.count,songs.length);
});

test('the rice meme template resolves each example to its retained publication evidence', async () => {
  const [memes,registry,characters] = await Promise.all([
    read('content/memes.json'),read('content/resources.json'),read('content/characters.json'),
  ]);
  const records = new Map(registry.records.map(row=>[row.id,row]));
  for (const meme of memes) {
    const events = [...meme.timeline,...meme.uses];
    assert.equal(new Set(events.map(item=>item.resource)).size,events.length,'Timeline anchors must be unique');
    for(const item of events) {
      if (item.label) for (const lang of ['zh','en','ja']) assert.ok(item.label[lang]?.trim(),item.resource);
      const resource = records.get(item.resource);
      assert.ok(resource, item.resource);
      const evidence = await read(item.evidence);
      if (evidence.metadata?.bvid) assert.equal(evidence.metadata.bvid,resource.bvid);
    }
    if (meme.artwork) {
      const asset = characters.find(c=>c.id===meme.character)?.assets.find(a=>a.id===meme.artwork.asset);
      assert.ok(asset);
      await read(meme.artwork.evidence);
    }
  }
});
