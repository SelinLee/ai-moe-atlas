import review from '../../content/research/2026-12-26/animavn-expression-review.json';
import { path } from './paths';
import type { Locale } from './i18n';

export const expressions = review;
export const expressionRoute = 'animavn/';
export const expressionTitle = {
  zh:'AnimaVN · 65 张角色表情', en:'AnimaVN · 65 character expressions', ja:'AnimaVN · 表情差分65点',
};
const translations: Record<string,[string,string]> = {
  微笑:['Smile','微笑み'], 喜爱:['Affection','大好き'], 担心:['Worried','心配'], 惊讶:['Surprised','びっくり'],
  害羞:['Shy','照れ'], 疑惑:['Confused','疑問'], 思考:['Thinking','考え中'], 傻笑:['Goofy grin','にやにや'],
  装傻:['Playing dumb','とぼける'], 吃白饭:['Eating rice','ご飯を食べる'], 平静:['Calm','穏やか'],
  生气:['Angry','怒り'], 慌张:['Flustered','慌てる'], 撒娇:['Playful plea','甘える'], 难过:['Sad','悲しい'],
  哭:['Crying','涙'], 开心:['Happy','嬉しい'], 温柔:['Gentle','優しい'], 认真:['Serious','真剣'],
  调皮:['Mischievous','いたずら'], '害羞·捏裙':['Shy · holding skirt','照れてスカートをつまむ'],
};
export function emotion(label: string, lang: Locale) {
  if (!translations[label]) throw new Error('Missing expression name for ' + label);
  return lang === 'zh' ? label : translations[label][lang === 'en' ? 0 : 1];
}
const byRecord = new Map(review.sets.map(set => [set.target,set]));
byRecord.set('animavn-deepseek-maid-sticker-set',review.sets[0]);
const series = new Set(['animavn-five-character-expressions','animavn-visual-novel-engine']);
export function expressionLink(lang: Locale, id: string) {
  const set = byRecord.get(id);
  if (!set && !series.has(id)) return;
  return path(lang + '/' + expressionRoute + (set ? '#' + set.key : ''));
}
const keywords = (files: typeof review.sets[number]['files']) =>
  [...new Set(files.flatMap(f => [f.label, ...translations[f.label]]))].join(' ');
export const expressionKeywords = new Map([...byRecord].map(([id,set]) => [id,keywords(set.files)]));
expressionKeywords.set('animavn-five-character-expressions',keywords(review.sets.flatMap(s => s.files)));
