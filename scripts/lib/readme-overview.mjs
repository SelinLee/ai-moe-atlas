import { readFileSync } from 'node:fs';
import emotes from '../../public/generated/doodle-emotes-v1/manifest.json' with { type: 'json' };
import picks from '../../content/readme-picks.json' with { type: 'json' };
import { repo } from '../../src/lib/repo.mjs';
import { allowsUse, hasApprovedAvatar } from '../../src/lib/usage-policy.mjs';

const copy = {
  zh: {
    emote: '鲸鱼娘比心 · AI 表情矢量改绘',
    metrics: ['角色词条', '收录原图', '素材包'], coverage: '本站可展示代表形象的 AI 家族',
    groups: ['家族可下载素材包', '家族展示署名头像局部', '家族待核'],
    columns: ['分类 · 数量', '代表作品与出处'],
    projects: ['三视图', '涂鸦头像', '表情包', '抖音作品', '抖音主页', 'B 站主页'],
    categories: ['角色', '视频', '提示词', '歌曲', '表情包', '漫画', '模型', '桌宠', '本项目', '出处'],
    community: '社区贡献者',
  },
  en: {
    emote: 'Whale Girl · Vector redraw of an AI emote',
    metrics: ['Characters', 'Originals', 'Asset packs'], coverage: 'AI families with a design on display',
    groups: ['families with downloads', 'with credited avatar details', 'under review'],
    columns: ['Category', 'Featured works and sources'],
    projects: ['Turnarounds', 'Doodles', 'Emotes', 'Videos', 'Douyin', 'Bilibili'],
    categories: ['Characters', 'Videos', 'Prompts', 'Songs', 'Stickers', 'Comics', 'Rigs', 'Pets & apps', 'Our work', 'Sources'],
    community: 'Community contributors',
  },
  ja: {
    emote: 'クジラ娘の指ハート · AI 生成スタンプのベクター化',
    metrics: ['キャラクター', '収録原画', '素材パック'], coverage: '代表画像を掲載中の AI ファミリー',
    groups: ['組は素材を配布中', '組は署名付きアイコンの一部を掲載', '組は確認中'],
    columns: ['分類 · 件数', '代表作と出典'],
    projects: ['三面図', '落書き', 'スタンプ', '動画', '抖音ホーム', 'Bilibili ホーム'],
    categories: ['キャラ', '動画', 'プロンプト', '楽曲', 'スタンプ', '漫画', 'モデル', 'ペット', '制作物', '出典'],
    community: 'コミュニティ貢献者',
  },
};

const categories = [
  ['characters','🎨'], ['animation','🎬'], ['personas','💬'], ['songs','🎵'],
  ['stickers','💌'], ['comics','📚'], ['rigs','🧩'], ['interactive','🐾'],
  ['references','🧸'], ['sources','🔎'],
];

// GitHub raw blocks embedded raster images when the SVG is opened directly.
const whale = emotes.characters.find(c => c.id === 'deepseek');
const whaleUrl = whale.attribution.find(a => a.role === 'original-character').publication;
const maidUrl = 'https://t.bilibili.com/1231980045693616162';
const sticker = readFileSync(new URL('./whale-sticker.svg', import.meta.url), 'utf8').trim();

function overviewGraphic({ metrics, coverage, emote }, { totals, downloads, details, families }) {
  const ready = downloads + details;
  const ink = ['#3977cb', '#d54f80', '#8160c7'];
  const highlights = ['#d6edff', '#ffdeea', '#eae0ff'];
  const alt = [...metrics.map((label, i) => totals[i] + ' ' + label), coverage + ' ' + ready + '/' + families].join(' · ');
  const step = 584 / families;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="254" viewBox="0 0 900 254" role="img" aria-labelledby="title" aria-describedby="credit">
  <title id="title">${alt}</title>
  <desc id="credit">${emote} · ${emotes.creator} · 上善无形 ${whaleUrl} · ZipZipPipe ${maidUrl} · ${whale.rights.licenseUrl}</desc>
  <defs>
    <pattern id="gingham" width="32" height="32" patternUnits="userSpaceOnUse">
      <rect width="32" height="32" fill="#e8f6ff"/>
      <path d="M0 8h32M8 0v32" stroke="#aedbff" stroke-opacity=".48" stroke-width="16"/>
    </pattern>
    <path id="spark" d="M0-14Q2-2 11 0Q2 2 0 14Q-2 2-11 0Q-2-2 0-14Z" fill="#ffda69" stroke="#f6a542" stroke-width="2" stroke-linejoin="round"/>
    <path id="heart" d="M0 11C-4 8-14 2-13-5C-12-12-4-13 0-7C5-14 13-11 13-5C14 2 4 8 0 11Z" fill="#ff789c" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>
    <filter id="sticker" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="4" result="rim"/>
      <feFlood flood-color="white"/>
      <feComposite in2="rim" operator="in"/>
      <feDropShadow dx="0" dy="3" stdDeviation="1" flood-color="#719ad0" flood-opacity=".45"/>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="900" height="254" rx="28" fill="url(#gingham)"/>
  <g transform="translate(226 14)">
    <rect width="658" height="228" rx="24" fill="#99bde6"/>
    <rect width="658" height="225" rx="24" fill="#fffefd"/>
    <rect transform="translate(7 7)" width="644" height="211" rx="19" stroke="#b3d7f7" stroke-dasharray="5 6" stroke-linecap="round" stroke-width="2" fill="none"/>
  </g>
  <svg y="2" width="250" height="250" filter="url(#sticker)">
    ${sticker}
  </svg>
  <use href="#heart" transform="translate(38 63) rotate(-18) scale(1.25)"/>
  <use href="#heart" transform="translate(62 38) rotate(12) scale(.74)"/>
  <use href="#spark" transform="translate(201 40) rotate(12)"/>
  <use href="#spark" transform="translate(217 63) scale(.6)"/>
  <use href="#spark" transform="translate(26 225) rotate(-10) scale(.82)"/>
  <path d="M458 51v67M652 51v67" stroke="#d6e2f3" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 10"/>
  <g font-family="ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif" font-weight="700" fill="#37476d">
    <g text-anchor="middle">${metrics.map((label, i) => `
      <g transform="translate(${361+i*194} 0)">
        <text y="86" fill="${ink[i]}" font-size="63" font-weight="850">${totals[i]}</text>
        <path d="M-72 120Q0 115 72 119" stroke="${highlights[i]}" stroke-width="14" stroke-linecap="round" fill="none"/>
        <text y="123" font-size="26">${label}</text>
      </g>`).join('')}
    </g>
    <text x="264" y="173" font-size="24" font-weight="600">${coverage}</text>
    <text x="846" y="174" font-size="28" text-anchor="end"><tspan fill="#d54f80">${ready}</tspan> / ${families}</text>
  </g>
  <g id="coverage">${Array.from({length: families}, (_, i) => `
    <rect x="${(264+i*step).toFixed(2)}" y="189" width="${(step * .8).toFixed(2)}" height="19" rx="4" fill="${i < downloads ? '#ff90ae' : i < ready ? '#83c9be' : '#e4ebfa'}"/>`).join('')}
  </g>
  <use href="#heart" transform="translate(${(263 + ready * step).toFixed(2)} 199) scale(1.22)"/>
</svg>\n`;
  return { alt, svg };
}

export function readmeOverview(lang, { characters, baselines, reviews, counts, contributors, resourceById, projectChannels }) {
  const s = copy[lang];
  const root = `https://selinlee.github.io/ai-moe-atlas/${lang}/`;
  const byId = new Map(characters.map(c => [c.id, c]));
  const packs = characters.filter(c => c.downloadable);
  const totals = [characters.length, packs.reduce((n, c) => n + c.assets.length, 0), packs.length];
  const downloads = baselines.filter(b => {
    const c = byId.get(b.characterId);
    return c?.downloadable && c.preview && allowsUse(reviews, c.id, 'featured');
  }).length;
  const approved = new Set(reviews.filter(hasApprovedAvatar).map(r => r.characterId));
  const details = baselines.filter(b => approved.has(b.characterId) && !byId.get(b.characterId)?.downloadable).length;
  const { alt, svg } = overviewGraphic(s, { totals, downloads, details, families: baselines.length });
  const groups = [downloads, details, baselines.length - downloads - details]
    .map((n, i) => `[${n}${lang === 'zh' ? ' 个' : lang === 'en' ? ' ' : ''}${s.groups[i]}](${root}models/?state=${['ready', 'portrait', 'candidate'][i]})`).join(' · ');
  const link = (url, name) => {
    if (!url || !name) throw new Error(`Missing README pick in ${lang}: ${name ?? url}`);
    return `<a href="${url.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">${name.replaceAll('&', '&amp;').replaceAll('<','&lt;')}</a>`;
  };
  const projects = [root + 'chibi/', `docs/DOODLE.${lang}.md`, root + 'emotes/', root + 'douyin/', ...projectChannels.map(c => c.url)];
  const directory = ['<table>', `<tr><th width="255">${s.columns[0]}</th><th width="645">${s.columns[1]}</th></tr>`];
  for (const [index, [key, icon]] of categories.entries()) {
    const anchor = { animation: 'animations', interactive: 'desktop-pets' }[key] ?? key;
    const category = link(root + 'collection/?category=' + key, icon + ' ' + s.categories[index]);
    const works = key === 'references'
      ? projects.map((url, i) => link(url, s.projects[i]))
      : Object.entries(picks[key]).map(([id, label]) => {
          const url = key === 'characters' ? root + 'characters/' + id + '/' : resourceById.get(id)?.url;
          return link(url, label[lang]);
        });
    directory.push(`<tr><td><a id="${anchor}"></a><strong>${category}</strong> ${counts[anchor]}</td><td>${works.join(' · ')}</td></tr>`);
  }
  directory.push('</table>');

  const credits = contributors.map(({ login, issue, characterId, title }) => {
    if (!byId.has(characterId)) throw new Error('Unknown contributor entry: ' + characterId);
    return [
      link('https://github.com/' + login, '@' + login),
      link(root + 'characters/' + characterId + '/', title[lang]),
      link(repo + '/issues/' + issue, '#' + issue),
    ].join(' ');
  });
  const markdown = [
    `[![${alt}](docs/screenshots/overview-${lang}.svg)](${root}models/)`,
    `<sub>[${s.emote}](${root}emotes/) · ${emotes.creator} · [上善无形](${whaleUrl}) → [ZipZipPipe](${maidUrl}) · [CC BY-NC-SA 4.0](${whale.rights.licenseUrl})</sub>`,
    groups,
    directory.join('\n'),
    `<p><a id="contributors"></a>💗 <strong>${s.community}</strong>　${credits.join('　·　')}</p>`,
  ].join('\n\n');
  return { markdown, svg };
}
