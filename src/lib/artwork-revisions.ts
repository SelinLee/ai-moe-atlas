import { artworkRevisions, revisionTerms } from './revision-terms.mjs';
import { characters, entityName } from './data';
import { path } from './paths';
import type { Locale } from './i18n';

export const revisions = artworkRevisions.map(revision => {
  const original = characters.find(c => c.id === revision.characterId)!;
  const family = original.entity;
  const name = entityName(family).split(' / ')[0];
  const terms = revisionTerms(revision, family, name);
  return {...revision, family, name, terms};
});
export type ArtworkRevision = typeof revisions[number];
export const byOrigin = new Map(revisions.map(rev => [rev.characterId, rev]));
export const byFamily = new Map(revisions.map(rev => [rev.family, rev]));
export const byEarlierRecord = new Map(revisions.flatMap(rev => rev.earlierResourceIds.map(id => [id, rev] as const)));
export const byLineup = new Map(revisions.flatMap(rev => rev.lineups.map(file => [file.url, rev] as const)));
export const revisionLink = (lang: Locale, rev: ArtworkRevision) =>
  path(`${lang}/characters/${rev.characterId}/#related-revision`);

export const revisionText = {
  zh: {
    relatedHint: '找到了相关的衍生图集',
    related: '衍生图集', terms: '作者说明与使用条件', release: '版本记录', earlier: '早期版本',
    credits: '原设', artist: '衍生绘制', comparisons: '对比图', portraits: '单人立绘',
    notice: '型号与分组沿用画师的二创设定。画师为衍生图标注 CC BY-NC-SA 4.0，要求保留双方署名并限非商用。此处仅链接到作者原件，角色素材包不含这些作品。',
    gemini: 'Neon、Argon 和 Carbon 更新了立绘。六人版集中展示历代 GA 造型，八人版还收录了 Gemma 和 Nano Banana。',
    claude: '新版加入 Opus 5.5，六人对比图把它与 Opus 5.6 并排展示。可分别查看两张立绘。',
    chatgpt: '新版加入 Terra 的 Skydive 差分。十位双排图之外，还可查看 Terra 双态、三代 Astra、三代 Sol 和每张单人立绘。',
    labels: {'ga-six':'Gemini · 历代 GA 六人版','ga-eight':'Google · 历代 GA 八人版','gemini-fourteen':'Gemini · 十四人版','google-sixteen':'Google · 十六人双排版','claude-six':'Claude · 六人并排版','gpt-ten':'GPT · 十位双排版','terra-skydive-two':'Terra 与 Skydive 双态','astra-three':'Astra · 三代对照','sol-three':'Sol · 三代对照'},
  },
  en: {
    relatedHint: 'A related fan art gallery is available',
    related: 'Fan art gallery', terms: 'Artist notes and terms', release: 'Revision', earlier: 'Earlier editions',
    credits: 'Original design', artist: 'Fan art', comparisons: 'Lineups', portraits: 'Individual designs',
    notice: 'The model names and groupings follow the artist’s interpretation. The artist lists CC BY-NC-SA 4.0 for the derivative illustrations and requests noncommercial use with both credits. The links open the artist’s files. These works are separate from the character pack.',
    gemini: 'Neon, Argon and Carbon have new portraits. The six-character lineup covers GA designs across generations. The eight-character lineup adds Gemma and Nano Banana.',
    claude: 'The six-character lineup places the new Opus 5.5 next to Opus 5.6. Both portraits are available individually.',
    chatgpt: 'This edition adds Skydive, a variant of Terra. Browse the ten-design lineup, both Terra forms, three generations each of Astra and Sol, and the individual portraits.',
    labels: {'ga-six':'Gemini · Six GA designs','ga-eight':'Google · Eight GA designs','gemini-fourteen':'Gemini · Fourteen designs','google-sixteen':'Google · Sixteen designs in two rows','claude-six':'Claude · Six designs side by side','gpt-ten':'GPT · Ten designs in two rows','terra-skydive-two':'Terra and Skydive side by side','astra-three':'Astra · Three generations','sol-three':'Sol · Three generations'},
  },
  ja: {
    relatedHint: '関連する二次創作画集があります',
    related: '二次創作画集', terms: '作者の説明と利用条件', release: '更新記録', earlier: '以前の版',
    credits: '原案', artist: '二次創作', comparisons: '比較図', portraits: '個別の立ち絵',
    notice: 'モデル名と分類は作者による二次創作の設定です。作者は派生イラストに CC BY-NC-SA 4.0 を明記し、双方のクレジット表示と非営利利用を求めています。各作品は作者のページで閲覧でき、キャラクター素材パックには含まれません。',
    gemini: 'Neon、Argon、Carbon の立ち絵が更新されました。歴代 GA の6人を並べた図と、Gemma と Nano Banana を加えた8人の図があります。',
    claude: '新たに Opus 5.5 が加わり、6人の比較図で Opus 5.6 と並びます。両方の立ち絵を個別に確認できます。',
    chatgpt: 'Terra の差分 Skydive が加わりました。10人の2段比較図、Terra の2形態、Astra と Sol の各3世代、個別の立ち絵を確認できます。',
    labels: {'ga-six':'Gemini · 歴代 GA 6人版','ga-eight':'Google · 歴代 GA 8人版','gemini-fourteen':'Gemini · 14人版','google-sixteen':'Google · 16人2段版','claude-six':'Claude · 6人の比較図','gpt-ten':'GPT · 10人の2段比較図','terra-skydive-two':'Terra と Skydive の比較','astra-three':'Astra · 3世代比較','sol-three':'Sol · 3世代比較'},
  },
};
