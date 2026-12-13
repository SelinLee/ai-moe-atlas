import picks from '../../content/readme-picks.json' with { type: 'json' };
import { repo } from '../../src/lib/repo.mjs';
import { allowsUse } from '../../src/lib/usage-policy.mjs';

const copy = {
  zh: {
    metrics: ['角色词条', '收录原图', '素材包'], coverage: '可下载代表形象的 AI 家族',
    columns: ['分类 · 数量', '代表作品与出处'],
    projects: ['三视图', '涂鸦头像', '表情包', '抖音作品', '抖音主页', 'B 站主页'],
    categories: ['角色', '视频', '提示词', '歌曲', '表情包', '漫画', '模型', '桌宠', '本项目', '出处'],
    community: '社区贡献者',
  },
  en: {
    metrics: ['Characters', 'Originals', 'Asset packs'], coverage: 'AI families with a downloadable design',
    columns: ['Category', 'Featured works and sources'],
    projects: ['Turnarounds', 'Doodles', 'Emotes', 'Videos', 'Douyin', 'Bilibili'],
    categories: ['Characters', 'Videos', 'Prompts', 'Songs', 'Stickers', 'Comics', 'Rigs', 'Pets & apps', 'Our work', 'Sources'],
    community: 'Community contributors',
  },
  ja: {
    metrics: ['キャラクター', '収録原画', '素材パック'], coverage: '代表キャラを配布中の AI ファミリー',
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

// This image is served directly by GitHub. Use system fonts and no external assets.
function overviewGraphic({ metrics, coverage }, { totals, ready, families }) {
  const colors = ['#abf5cf', '#ffdf9e', '#cbd1ff'];
  const alt = [...metrics.map((label, i) => totals[i] + ' ' + label), coverage + ' ' + ready + '/' + families].join(' · ');
  const gap = 4;
  const step = (820 + gap) / families;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="232" viewBox="0 0 900 232" role="img" aria-labelledby="title">
  <title id="title">${alt}</title>
  <rect width="900" height="232" rx="22" fill="#143e39"/>
  <path d="M300 29v82M600 29v82" stroke="#42625f" stroke-width="2"/>
  <g font-family="system-ui, sans-serif" fill="#f6faf7">
    <g text-anchor="middle">${metrics.map((label, i) => `
      <text x="${150+i*300}" y="69" fill="${colors[i]}" font-size="57" font-weight="750">${totals[i]}</text>
      <text x="${150+i*300}" y="107" font-size="28" font-weight="500">${label}</text>`).join('')}
    </g>
    <text x="40" y="162" font-size="26" font-weight="500">${coverage}</text>
    <text x="860" y="162" font-size="30" text-anchor="end" font-weight="700">${ready} / ${families}</text>
  </g>
  <g>${Array.from({length: families}, (_, i) => `
    <rect x="${(40+i*step).toFixed(2)}" y="181" width="${(step-gap).toFixed(2)}" height="22" rx="3" fill="${i < ready ? '#abf5cf' : '#4b7069'}"/>`).join('')}
  </g>
</svg>\n`;
  return { alt, svg };
}

export function readmeOverview(lang, { characters, baselines, reviews, counts, contributors, resourceById, projectChannels }) {
  const s = copy[lang];
  const root = `https://selinlee.github.io/ai-moe-atlas/${lang}/`;
  const byId = new Map(characters.map(c => [c.id, c]));
  const packs = characters.filter(c => c.downloadable);
  const totals = [characters.length, packs.reduce((n, c) => n + c.assets.length, 0), packs.length];
  const ready = baselines.filter(b => {
    const c = byId.get(b.characterId);
    return c?.downloadable && c.preview && allowsUse(reviews, c.id, 'featured');
  }).length;
  const { alt, svg } = overviewGraphic(s, { totals, ready, families: baselines.length });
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
    directory.join('\n'),
    `<p><a id="contributors"></a>💗 <strong>${s.community}</strong>　${credits.join('　·　')}</p>`,
  ].join('\n\n');
  return { markdown, svg };
}
