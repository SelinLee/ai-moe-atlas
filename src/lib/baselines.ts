import { avatarExcerpts, avatarText } from './avatar-excerpts';
import selections from '../../content/baselines.json';
import { characters, entities } from './data';
import { canUse } from './usage';

export const baselines = entities.map(entity => {
  const selection = selections.find(item => item.entity === entity.id)!;
  const character = characters.find(item => item.id === selection.characterId);
  const portrait = character && avatarExcerpts.get(character.id);
  const state: 'ready' | 'portrait' | 'candidate' | 'missing' = !character ? 'missing'
    : character.preview && character.downloadable && canUse(character.id, 'featured') ? 'ready'
    : portrait ? 'portrait' : 'candidate';
  return { entity, character, selection, state, portrait };
});
export const baselineText = {
  zh: {
    links: (n:number, m:number) => n + ' 个角色 · 核对原图 ' + m + ' 张 · 整图仅外链',
    title: 'AI 家族索引',
    deck: (n: number) => `按作者和角色查找 ${n} 个 AI 家族的代表形象、三视图与原作。`,
    browseSheets: '浏览可下载的三视图', versions: '同一家族的形象',
    intro: '按家族查代表形象、原作者和三视图。每个家族的代表形象由本站选取，同一 AI 可以有多位作者的不同版本。',
    portrait: avatarText.zh.label, onSite: (n: number) => `${n} 个家族可在本站查看代表形象`,
    all: '全部家族', ready: '可展示与下载', candidate: '候选待核', missing: '尚无候选',
    next: '核验记录', selected: '代表形象', proposed: '候选形象',
    notice: '仅有原作链接的候选不计入可下载家族。使用作品前，请查看对应图件的授权说明。',
    search: '搜索家族、角色、机构或作者', count: '个家族', single: '个家族', empty: '没有符合条件的家族',
    stats: (n: number, m: number) => `${n} 个角色 · ${m} 张馆藏原图`, sheets: '三视图', any: '全部图件',
    local: '三视图可下载', external: '三视图仅链接', artist: '作者原页', original: '馆藏原件',
    fantasy: '奇幻版', tech: '科技版', leonis: 'Leonis 初版', hoodie: '蓝色连帽衫版', mbti: 'AI × MBTI · 有梗版', namazu: '牧田 · Namazu 娘', open: '浏览家族',
    evidence: '补充核对来源', evidenceNote: '以下资料用于核对角色身份与出处。各图片的展示和转载条件请查看对应作者的说明。',
    guide: '查看收录与复用记录',
  },
  en: {
    links: (n:number, m:number) => n + (n === 1 ? ' character' : ' characters') + ' · ' +
      m + (m === 1 ? ' original checked' : ' originals checked') + ' · Full images by link',
    title: 'AI families',
    deck: (n: number) => `Find artists, character designs and turnarounds across ${n} AI families.`,
    browseSheets: 'Browse downloadable turnarounds', versions: 'Designs in this family',
    intro: 'Find character designs, artists and turnaround sheets by family. Each featured design is an editorial pick. Follow the family links to explore other interpretations.',
    portrait: avatarText.en.label, onSite: (n: number) => `View representative designs for ${n} families here`,
    all: 'All families', ready: 'Available to download', candidate: 'Under review', missing: 'No candidate',
    next: 'Review notes', selected: 'Featured design', proposed: 'Candidate design',
    notice: 'Source links alone do not qualify a family for downloads. Check the terms for each artwork before use.',
    search: 'Family, character or artist', count: 'families', single: 'family', empty: 'No matching families',
    stats: (n: number, m: number) => `${n} character${n===1?'':'s'} · ${m} archived original${m===1?'':'s'}`, sheets: 'Turnarounds', any: 'All artwork',
    local: 'Downloadable turnarounds', external: 'Turnarounds by link only', artist: 'Artist’s page', original: 'Archived original',
    fantasy: 'Fantasy', tech: 'Tech', leonis: 'Original Leonis', hoodie: 'Blue hoodie', mbti: 'AI × MBTI · Original edition', namazu: '牧田 · Namazu', open: 'Browse family',
    evidence: 'Additional identity evidence', evidenceNote: 'These sources help identify the character and trace the artwork. Check the creator’s terms for display and redistribution of each image.',
    guide: 'Collection and reuse notes',
  },
  ja: {
    links: (n:number, m:number) => 'キャラクター ' + n + ' 体 · 原画 ' + m + ' 点確認 · 全体はリンクのみ',
    title: 'AI ファミリー一覧',
    deck: (n: number) => `${n} 組の AI から作者、代表キャラクター、三面図と原作を探せます。`,
    browseSheets: 'ダウンロード可能な三面図', versions: '同じ AI のデザイン',
    intro: 'AI ごとにキャラクター、作者、三面図を探せます。代表画像は当サイトが選んだ一例です。同じ AI の別のデザインもご覧いただけます。',
    portrait: avatarText.ja.label, onSite: (n: number) => `${n} 組の代表画像を当サイトで閲覧できます`,
    all: 'すべての AI', ready: 'ダウンロード可', candidate: '確認中', missing: '候補なし',
    next: '確認記録', selected: '代表画像', proposed: '候補',
    notice: '原作へのリンクのみの候補はダウンロード可能な項目に含めていません。利用前に各作品の利用条件をご確認ください。',
    search: 'AI・キャラ・作者を検索', count: '件の AI', single: '件の AI', empty: '該当する AI がありません',
    stats: (n: number, m: number) => `キャラクター ${n} 体 · 収蔵原画 ${m} 点`, sheets: '三面図', any: 'すべての画像',
    local: '三面図をダウンロード可', external: '三面図はリンクのみ', artist: '作者のページ', original: '収蔵原画',
    fantasy: '幻想版', tech: '科技版', leonis: 'Leonis 初版', hoodie: '青いパーカー版', mbti: 'AI × MBTI · 通常版', namazu: '牧田 · Namazu 娘', open: '一覧を見る',
    evidence: '追加の照合資料', evidenceNote: '以下はキャラクターと出典を照合するための資料です。各画像の掲載・転載条件は作者の説明をご確認ください。',
    guide: '収集計画と再利用の確認記録',
  },
};
