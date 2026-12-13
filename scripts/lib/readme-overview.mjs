import { repo } from '../../src/lib/repo.mjs';
import { allowsUse } from '../../src/lib/usage-policy.mjs';

const copy = {
  zh: {
    metrics: ['角色词条', '收录原图', '素材包'], coverage: '可下载代表形象的 AI 家族',
    columns: ['角色与素材', '作品与出处'],
    categories: ['角色图鉴', '动画与视频', '角色提示词', '歌曲', '表情包', '漫画', '可动模型', '桌宠与互动', '本项目创作', '作者与出处'],
    community: '社区贡献者', thanks: '感谢大家分享角色和创作资料。点击缩略图查看词条。', join: '我也要投稿',
  },
  en: {
    metrics: ['Characters', 'Originals', 'Asset packs'], coverage: 'AI families with a downloadable design',
    columns: ['Characters & assets', 'Works & sources'],
    categories: ['Characters', 'Videos', 'Prompts', 'Songs', 'Stickers', 'Comics', 'Rigs', 'Pets & apps', 'Atlas creations', 'Sources'],
    community: 'Community contributors', thanks: 'Thanks to our contributors for sharing their characters and design notes. Select a portrait to explore.', join: 'Submit a work',
  },
  ja: {
    metrics: ['キャラクター', '収録原画', '素材パック'], coverage: '代表キャラを配布中の AI ファミリー',
    columns: ['キャラクターと素材', '作品と出典'],
    categories: ['キャラクター', '動画', '性格プロンプト', '楽曲', 'スタンプ', '漫画', '可動モデル', 'ペット・アプリ', '図鑑の制作物', '作者・出典'],
    community: 'コミュニティ貢献者', thanks: 'キャラクターと設定資料をご提供いただき、ありがとうございます。画像から各項目を開けます。', join: '作品を投稿する',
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

export function readmeOverview(lang, { characters, baselines, reviews, counts, contributors }) {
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
  const links = categories.map(([key, icon], index) => {
    const anchor = { animation: 'animations', interactive: 'desktop-pets' }[key] ?? key;
    const url = root + 'collection/?category=' + key;
    return `<td><a id="${anchor}"></a><a href="${url}">${icon} ${s.categories[index]}</a> · <strong>${counts[anchor]}</strong></td>`;
  });
  const directory = ['<table>', `<tr>${s.columns.map(name => `<th width="460">${name}</th>`).join('')}</tr>`];
  for (let i = 0; i < links.length; i += 2) directory.push(`<tr>${links[i]}${links[i+1]}</tr>`);
  directory.push('</table>');

  const cards = contributors.map(({ login, issue, characterId, title, contribution }) => {
    const c = byId.get(characterId);
    if (!c?.preview || !allowsUse(reviews, c.id, 'readme-demo')) throw new Error('Unreviewed contributor portrait: ' + login);
    const entry = root + 'characters/' + c.id + '/';
    const license = c.license.replace('-4.0', ' 4.0').replace('CC-', 'CC ');
    return `<td align="center" width="460" valign="top">
  <a href="${entry}"><img src="public/${c.preview}" width="148" alt="${title[lang]}"><br><strong>${title[lang]}</strong></a><br>
  <a href="https://github.com/${login}">@${login}</a> · <a href="${repo}/issues/${issue}">#${issue}</a>
  <p>${contribution[lang]}</p>
  <sub><a href="${c.originalPublication}">${c.author}</a> · <a href="${c.licenseUrl}">${license}</a></sub>
</td>`;
  });
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) rows.push('<tr>\n' + cards.slice(i, i + 2).join('\n') + '\n</tr>');
  const markdown = [
    `[![${alt}](docs/screenshots/overview-${lang}.svg)](${root}models/)`,
    directory.join('\n'),
    '<a id="contributors"></a>',
    '## ' + s.community,
    s.thanks + ` [${s.join} →](${root}contribute/)`,
    '<table>\n' + rows.join('\n') + '\n</table>',
  ].join('\n\n');
  return { markdown, svg };
}
