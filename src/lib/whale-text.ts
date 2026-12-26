import type { Locale } from './i18n';

export const familyRoute = 'families/deepseek/';
export const featureRoute = 'features/blue-fat-fish/';
export const creatorRoute = (slug:string) => `creators/${slug}/`;

export const translate = (lang: Locale) => (zh:string, en:string, ja:string) => ({zh,en,ja})[lang];

export function whaleText(lang: Locale) {
  const tr = translate(lang);
  return {
    family: tr('DeepSeek 角色百科','DeepSeek character guide','DeepSeek キャラクター事典'),
    name: tr('蓝色大肥鱼','Blue Fat Fish','青い大きな魚'),
    lead: tr('“大肥鱼”是社区给 DeepSeek 拟人形象起的昵称。她的蓝发和鲸尾来自上善无形的鲸鱼娘「溟月」。在 ZipZipPipe 的设计里，她戴上白色发箍，系上带小鲸鱼图案的围裙。',
      'Fans call this personification of DeepSeek “Blue Fat Fish” (大肥鱼). Her blue hair and whale tail come from 上善无形’s original character, Mingyue (溟月). ZipZipPipe gave her a white headband and an apron with a little whale on it.',
      '「大肥魚」は DeepSeek の擬人化キャラクターにファンが付けた愛称です。青い髪とクジラの尾は上善无形のオリジナルキャラクター「溟月」から。ZipZipPipe のデザインでは白いカチューシャとクジラ柄のエプロンが加わりました。'),
    feature: tr('蓝色大肥鱼的诞生与演变','How Blue Fat Fish took shape','青い大きな魚の誕生と変遷'),
    deck: tr('从手握镰刀的鲸鱼娘，到捧着饭碗的 DeepSeek 女仆，哪些细节来自原作，哪些是后来加上的？',
      'How did a whale girl with a scythe become a DeepSeek maid holding a bowl of rice? Follow the details that passed from artist to artist.',
      '大鎌を持つクジラ娘から、ご飯茶碗を手にした DeepSeek のメイドへ。原作から受け継いだものと、後から加わったものをたどります。'),
    featureLabel: tr('角色沿革','Design history','キャラクターの変遷'),
    versions: tr('形象与出处','Designs and sources','デザインと出典'),
    credits: tr('创作与署名','Credits','制作とクレジット'),
    works: tr('代表作品','Selected works','代表作品'),
    related: tr('相关作品与记录','Related works and records','関連作品と記録'),
    links: tr('关联词条','Related entries','関連項目'),
    more: tr('更多版本','Other versions','ほかのバージョン'),
    parent: tr('参考自','Based on','原案'),
    children: tr('后续改编','Adaptations','派生作品'),
    proof: tr('署名依据','Credit source','クレジットの根拠'),
    source: tr('原发布','Original post','公開元'),
    generated: tr('发布者的 AI 生成图','Creator-published AI art','作者公開の AI 生成画像'),
    guide: tr('素材与使用条件','Artwork and usage','素材と利用条件'),
    all: tr('全部相关搜索结果','All matching search results','関連する検索結果'),
    song: tr('原曲与各版本','Original song and versions','原曲と各バージョン'),
    profile: tr('署名档案','Contributor profile','クレジット一覧'),
    also: tr('其他家族的署名词条','Credits in other families','ほかのファミリーでのクレジット'),
    alsoNote: tr('这里按作品署名汇总。发布、投稿和提供参考各有分工，具体见对应词条。','These entries share a credit. Each record distinguishes design, publication, submission and reference roles.','作品ごとのクレジットをまとめました。デザイン、公開、投稿、参考資料の区別は各項目で確認できます。'),
    notice: tr('图鉴预览保留完整画面，仅等比缩放、留白和转码。署名与使用条件按作品分别列出。','Atlas previews preserve the whole image with proportional resizing, padding and format conversion. Check each work for credits and terms.','図鑑のプレビューは全体を保ち、比率を維持した縮小・余白追加・形式変換のみ行っています。クレジットと利用条件は各作品で確認できます。'),
    compare: tr('对照两种改编','Compare adaptations','派生作品を比較'),
    roleNames: {
      'original-character': tr('原角色作者','Original character creator','原作者'),
      'secondary-design': tr('二次设计','Character redesign','二次デザイン'),
      'maid-design': tr('女仆造型设计','Maid design','メイド姿のデザイン'),
      'published-adaptation': tr('改编与素材发布','Adaptation and release','アレンジ・素材公開'),
      'credited-submitter': tr('投稿署名','Credited submitter','投稿者名義'),
      'upstream-character-design': tr('上游角色设计','Upstream design','元デザイン'),
      'design-inspiration': tr('设计参考','Design inspiration','デザイン参考'),
      'project-publisher': tr('项目发布者','Project publisher','プロジェクト公開者'),
      'generation-model': tr('生成模型','Generating model','生成モデル'),
      publisher: tr('发布者','Publisher','公開者'),
    } as Record<string,string>,
    relationships: {
      original: tr('原作者发布的插画','Creator’s illustration','原作者のイラスト'),
      statement: tr('二次设计署名与使用声明','Design credits and terms','二次デザインの出典と条件'),
      showcase: tr('九位角色同台展示','Nine-character showcase','9人のキャラクター紹介'),
      portraits: tr('图集第 1、2 张','Gallery images 1 and 2','画集の1・2枚目'),
      expressions: tr('同一作者的表情图集','Expression set by the designer','作者による表情集'),
      nickname: tr('标题使用“大肥鱼”昵称','Nickname in the title','タイトルでの愛称の使用'),
      animation: tr('动画注明形象来源','Design credited in the animation','アニメのデザイン出典'),
      cover: tr('翻唱沿用原动画','Cover using the animation','映像を使ったカバー'),
      audio: tr('沿用大肥鱼翻唱音轨','Reuses the Fat Fish cover audio','大肥魚カバー音源を使用'),
      comic: tr('漫画注明形象设计者','Design credit in the comic','漫画のデザイン表記'),
      rice: tr('白饭题材短片','Short about rice','白いご飯を題材にした短編'),
      model: tr('模型注明角色参考','Character reference for the model','モデルの参考キャラクター'),
      poses: tr('改编为四种推理状态','Four reasoning states','推論の4段階にアレンジ'),
      persona: tr('同版角色卡','Matching character card','同じ版のキャラクターカード'),
      pack: tr('同版表情目录','Matching expression set','対応する表情集'),
      pet: tr('桌宠项目','Desktop companion','デスクトップペット'),
      live2d: tr('由两帧桌宠拆分制作','Two pet frames adapted for Live2D','ペットの2コマから制作'),
      submission: tr('原投稿记录','Submission record','元の投稿')
    } as Record<string,string>,
  };
}
