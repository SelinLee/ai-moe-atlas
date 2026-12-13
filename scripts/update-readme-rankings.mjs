import { readFile, writeFile } from 'node:fs/promises';
import { beijingTime, byCumulativeLikes } from '../src/lib/animation-ranking.mjs';
import { rankSongsByLikes } from '../src/lib/song-ranking.mjs';
import { latestLikeFailures, readLikeArchive } from './lib/like-archive.mjs';
import { readInteractiveStars, readPendingAnimationCandidates } from './lib/resources.mjs';
import { unlistedSourceLeads } from '../src/lib/source-leads.mjs';
import { isProjectDouyinWork } from '../src/lib/project-videos.mjs';
import { readmeOverview } from './lib/readme-overview.mjs';

const root = new URL('../', import.meta.url);
const registry = JSON.parse(await readFile(new URL('content/resources.json', root), 'utf8'));
const songs = JSON.parse(await readFile(new URL('content/songs.json', root), 'utf8'));
const collections = JSON.parse(await readFile(new URL('content/resource-collections.json', root), 'utf8'));
const emotes = JSON.parse(await readFile(new URL('public/generated/doodle-emotes-v1/manifest.json', root), 'utf8'));
const projectChannels = JSON.parse(await readFile(new URL('content/project-video-channels.json', root), 'utf8'));
const { records } = registry;
const [contributors, baselines, reviews] = await Promise.all([
  'content/community-contributors.json', 'content/baselines.json', 'content/reviews/artwork-uses.json',
].map(async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))));
const [characters, leads, chibi, references, doodles] = await Promise.all([
  'content/characters.json', 'content/leads.json',
  'public/generated/super-chibi-v1/manifest.json', 'public/generated/ai-models-v5/manifest.json',
  'public/generated/rough-doodle-v1/manifest.json',
].map(async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))));
const directoryCounts = {
  characters: characters.length,
  personas: records.filter(record => record.category === 'personas').length,
  songs: songs.length,
  references: chibi.assets.length + references.assets.length + doodles.assets.length + emotes.characters.length + projectChannels.length + records.filter(isProjectDouyinWork).length,
  ...Object.fromEntries(Object.entries(collections).map(([category, entries]) => [category, entries.length])),
  animations: records.filter(record => record.category === 'animation').length,
  'desktop-pets': records.filter(record => record.category === 'interactive').length,
  sources: records.filter(record => record.category === 'sources').length + unlistedSourceLeads(records, leads).length,
};
const [pendingCandidates, interactiveStars] = await Promise.all([
  readPendingAnimationCandidates(registry, root), readInteractiveStars(registry, root),
]);
const animations = records.filter(record => record.category === 'animation' && record.bvid);
const ranked = animations.filter(record => record.likes).sort(byCumulativeLikes);
const byId = new Map(records.map(record => [record.id, record]));
const rankedSongs = rankSongsByLikes(songs, byId)
  .filter(({ leading }) => leading);
const previewCount = 10;
const videoPreview = ranked.slice(0, previewCount);
const failures = latestLikeFailures(await readLikeArchive(root));
const retainedRanks = videoPreview.flatMap((record, index) => {
  const failure = failures.get(record.bvid);
  return failure && Date.parse(failure.observedAt) > Date.parse(record.likes.observedAt)
    ? [{ rank: index + 1, path: failure.path }] : [];
});
const songPreview = rankedSongs.slice(0, previewCount);
const interactivePreview = interactiveStars.slice(0, previewCount);

function previewEvidence(records) {
  const paths = new Set(records.map(record => record.likes.evidence?.path ?? record.evidence.path));
  return paths.size === 1 ? paths.values().next().value : 'content/research/';
}

const videoEvidence = previewEvidence(videoPreview);
const songEvidence = previewEvidence(songPreview.map(({ leading }) => leading));
const text = {
  zh: {
    retained: '复查未取得新数据，沿用表中标注日期的点赞数',
    file: 'README.md', header: '| 排名 | 作品 | 发布者 | 累计点赞（北京时间） |',
    intro: '这里列出 B 站官方累计点赞前十名。同赞按发布日期、BV 号排序。每条数据附官方链接和观测时刻。',
    songHeader: '| 曲目 | 原曲 / 原唱 | 二创代表 | B 站点赞 |',
    songIntro: '每首歌以点赞最高的已收录版本计入排名。这里展示前十首，观测时刻见完整目录。',
    songBrowse: '打开完整歌曲榜与全部版本',
    starHeader: '| 排名 | 项目 | GitHub Star |',
    starIntro: '按各项目最近核对的 GitHub Star 数列出前十。同分按仓库名排序。观测时间见完整榜单。',
    starBrowse: '查看完整桌宠与交互项目榜', starEvidence: 'Star 核对记录',
    browse: '打开在线完整榜单', evidence: '点赞观测证据', archive: '历史快照',
    candidateLabel: '待核点赞的候选', recent: '看最新投稿',
    quickTypes: ['看 MV', '看剧情短片', '看舞蹈'],
    pending: count => `${count} 条作品的累计点赞待核，详情见在线榜单。`,
  },
  en: {
    retained: 'Using the last confirmed counts after an unsuccessful recheck',
    file: 'README.en.md', header: '| Rank | Work | Uploader | Total likes (Beijing time) |',
    intro: 'The top ten by Bilibili’s official cumulative likes. Ties use publication date and BV ID. Each count includes the time of observation and a link to the official endpoint.',
    songHeader: '| Track | Original | Featured fan version | Bilibili likes |',
    songIntro: 'The top ten tracks by the highest total likes on a listed version. Observation times are in the full directory.',
    songBrowse: 'Open the full song ranking and all versions',
    starHeader: '| Rank | Project | GitHub Stars |',
    starIntro: 'The top ten by each project’s last verified GitHub star count. Ties use repository names. See the full ranking for observation times.',
    starBrowse: 'Open the full pets and interactive projects ranking', starEvidence: 'Star count snapshot',
    browse: 'Open the full online ranking', evidence: 'Like observation evidence', archive: 'Snapshot archive',
    candidateLabel: 'Candidates awaiting like verification', recent: 'Browse newest uploads',
    quickTypes: ['Browse MVs', 'Browse story shorts', 'Browse dance videos'],
    pending: count => `${count} entries await like verification. See the online ranking for details.`,
  },
  ja: {
    retained: '再確認で新しい値を取得できなかったため、表記日時のいいね数を使用',
    file: 'README.ja.md', header: '| 順位 | 作品 | 投稿者 | 累計いいね（北京時間） |',
    intro: 'Bilibili 公式の累計いいね数の上位10件。同数の場合は公開日と BV ID の順。各数値に公式リンクと観測時刻を掲載。',
    songHeader: '| 楽曲 | 原曲・原唱 | 代表的な二次創作 | Bilibili のいいね |',
    songIntro: '各曲で収録したバージョンの最多いいね数で並べた上位10曲です。観測時刻は全件一覧で確認できます。',
    songBrowse: '楽曲の全順位とすべてのバージョンを見る',
    starHeader: '| 順位 | プロジェクト | GitHub Star |',
    starIntro: '各プロジェクトの直近の GitHub Star 確認値で上位10件を掲載。同数の場合はリポジトリ名順です。取得時刻は全件のランキングで確認できます。',
    starBrowse: 'ペット・インタラクティブ作品の全順位を見る', starEvidence: 'Star 数の確認記録',
    browse: 'オンラインで全順位を見る', evidence: 'いいね数の観測記録', archive: '過去の観測記録',
    candidateLabel: 'いいね数の確認待ち候補', recent: '新しい投稿を見る',
    quickTypes: ['MV を見る', '物語の短編を見る', 'ダンスを見る'],
    pending: count => `${count} 件のいいね数は確認待ち。詳細はオンラインランキングへ。`,
  },
};

const cell = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/[\\|[\]]/g, '\\$&').replace(/[\r\n]+/g, ' ');

function replaceRanking(markdown, name, parts, file) {
  const start = `<!-- ${name}-ranking:start -->`;
  const end = `<!-- ${name}-ranking:end -->`;
  const section = markdown.indexOf(start);
  const boundary = markdown.indexOf(end);
  if (section < 0 || boundary <= section) throw new Error(`Missing ${name} ranking markers in ${file}`);
  return markdown.slice(0, section) + [start, ...parts, end].join('\n\n') + markdown.slice(boundary + end.length);
}

for (const [lang, copy] of Object.entries(text)) {
  const file = new URL(copy.file, root);
  const original = await readFile(file, 'utf8');

  const rows = videoPreview.map((record, index) => {
    const { count, observedAt, sourceUrl } = record.likes;
    const observed = beijingTime.format(new Date(observedAt));
    return `| ${index + 1} | [${cell(record.title[lang])}](${record.url}) | ${cell(record.publisher)} | [${count.toLocaleString(lang)}](${sourceUrl}) · ${observed} |`;
  });
  const online = `https://selinlee.github.io/ai-moe-atlas/${lang}/resources/?category=animation`;
  const parts = [copy.intro, `[${copy.browse}](${online}) · [${copy.evidence}](${videoEvidence}) · [${copy.archive}](${online}#like-evidence)`];
  const quickLinks = ['mv', 'story', 'dance'].map((type, index) => `[${copy.quickTypes[index]}](${online}&type=${type})`);
  parts.push([`[${copy.recent}](${online}&sort=recent)`, ...quickLinks].join(' · '));
  if (pendingCandidates.length) parts[2] += ` · [${copy.candidateLabel}](${online}#pending-animation-evidence)`;
  if (rows.length) parts.push([copy.header, '| ---: | --- | --- | ---: |', ...rows].join('\n'));
  if (retainedRanks.length) {
    const links = retainedRanks.map(({ rank, path }) => `[#${rank}](${path})`);
    parts.push(`${links.join(' · ')} · ${copy.retained}`);
  }
  if (ranked.length < animations.length) parts.push(copy.pending(animations.length - ranked.length));

  let updated = replaceRanking(original, 'animation', parts, copy.file);
  const songsUrl = `https://selinlee.github.io/ai-moe-atlas/${lang}/songs/`;
  const songRows = songPreview.map(({ song, leading }) =>
    `| [${cell(song.title[lang])}](${songsUrl}#${song.id}) | ${cell(song.original.credit)} | ${cell(leading.title[lang])} | ${leading.likes.count.toLocaleString(lang)} |`);
  const songParts = [copy.songIntro, [copy.songHeader, '| --- | --- | --- | ---: |', ...songRows].join('\n'),
    `[${copy.songBrowse}](${songsUrl}) · [${copy.evidence}](${songEvidence})`];
  updated = replaceRanking(updated, 'song', songParts, copy.file);
  const starsUrl = `https://selinlee.github.io/ai-moe-atlas/${lang}/resources/?category=interactive`;
  const starRows = interactivePreview.map((observation, index) => {
    const { title, url } = byId.get(observation.id);
    return `| ${index + 1} | [${cell(title[lang])}](${url}) | [${observation.stars.toLocaleString(lang)}](${observation.url}) |`;
  });
  const starParts = [copy.starIntro, [copy.starHeader, '| ---: | --- | ---: |', ...starRows].join('\n'),
    `[${copy.starBrowse}](${starsUrl}) · [${copy.starEvidence}](${registry.interactiveStarEvidence.path})`];
  updated = replaceRanking(updated, 'interactive', starParts, copy.file);
  const { markdown, svg } = readmeOverview(lang, { characters, baselines, reviews, contributors, counts: directoryCounts, resourceById: byId, projectChannels });
  const overview = /<!-- overview:start -->[\s\S]*?<!-- overview:end -->/;
  if (!overview.test(updated)) throw new Error(`Missing overview markers in ${copy.file}`);
  updated = updated.replace(overview, () => `<!-- overview:start -->\n\n${markdown}\n\n<!-- overview:end -->`);
  await writeFile(new URL(`docs/screenshots/overview-${lang}.svg`, root), svg);
  if (updated !== original) await writeFile(file, updated);
}
