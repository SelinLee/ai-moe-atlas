# 采集操作手册

把逐批新增、修订、复查结果与待补项写入[收录与核验记录](UPDATES.zh.md)，按类别整理。更新[分类精选](../content/readme-picks.json)、分类数量、榜单或[社区贡献者](../content/community-contributors.json)后，运行 `node scripts/update-readme-rankings.mjs` 同步三语首页、收录概览和贡献者致谢。保留图像署名与授权，投稿账号只用于公开致谢。

## 项目长期目标

每批依次处理已收录条目的封面、原作出处和逐件授权，以及到期的点赞复查，再补充新内容。先查 GitHub 分类精选、热门作品和连载入口。原帖受限时，核对同一作者的其他发布，保留原帖记录，并标明档案配图的出处。每批记录补齐的条目和新增可用代表形象的家族。

1. **补齐已收录资源。** 先找作者发布的高清原图、正侧背三视图和条目封面，逐件核对原作者、署名链与授权证据。每个 AI 家族争取至少一款有来源、可直接展示的代表形象。[家族覆盖表](https://selinlee.github.io/ai-moe-atlas/zh/models/) 单列待核候选。
2. **扩充内容。** 重点寻找表情包、角色性格提示词、可动模型、原创设定、漫画、歌曲和海外作品，同时追踪新角色与优秀二创。区分静态底图和已绑定模型，区分作者原件和生成派生图。
3. **打通检索和出处。** 关联角色、作者、原作与二创。按平台作品编号和原帖地址去重，以文件哈希比对相同素材，保留有意义的不同版本和署名。将暂时受限、失效和待核资源分开记录，保留上次有效证据。
4. **按期复查榜单。** 每批先用 `--plan` 查看[分层复查清单](#按需分层复查)，用 `--due` 更新到期作品。新投稿收录时核对官方累计点赞，失败时保留上次有效快照和失败记录。按累计点赞排序，B 站同赞时按发布日期从新到旧、再按 BV 号排序。三语 README 只列前十，网站保留[完整榜单](https://selinlee.github.io/ai-moe-atlas/zh/resources/?category=animation)、观测时间和快照。缺少可比数据的投稿单列。
5. **按批验收。** 同步中英日三语，核对来源、使用范围、采集日期、原件 SHA-256 和处理记录。完成 `npm test`、`npm run build` 和独立无头 Google Chrome 回归后发布。核对部署对应的提交，再在线抽查本批页面、榜单和下载文件，记录新增、修正及遗留问题。

## 家族与资源检索回归

2026-12-26 起，[署名头像局部](BASELINES.zh.md#avatar-details)单独记录。完整图的展示与打包判断保持独立。私有原件目录需保留作者仓库的目录结构。运行 `node scripts/build-avatar-excerpts.mjs <原件目录>` 对照主体和署名的原始像素哈希。第二个参数可指定尚不存在的输出目录。

ZipZipPipe 的局部单独核验。原件仅存私有目录，文件名使用逐图记录的 `key` 加 `.png` 或 `.jpg`。运行 `node scripts/build-creator-details.mjs <private-originals> [new-directory]` 比对原件、取景和署名栏。第二个参数可指定尚不存在的目录。不得将总体二创说明扩展到整图、下载包或其他作者版本。 [逐图记录](../content/research/2026-12-26/family-portraits.json)

模型自画像的采集范围限于已核对的文件。[DALL·E 3](../content/sources/perquirius-dalle3-self-portrait.json) 对照维基共享资源首发版本、固定版本及图像信息。[GPT-OSS 120B](../content/sources/museum-gpt-oss-120b.json) 只接受指定提交的第 91 行。保存 SVG 回答的 UTF-8 原文，原始注释也保留。用禁用脚本和网络的独立无头 Chrome 按原画布渲染，再生成等比预览。站内只嵌入位图。

2026-12-25 起，[家族索引](https://selinlee.github.io/ai-moe-atlas/zh/models/) 区分本站原件和作者链接。核验口径见[家族覆盖记录](BASELINES.zh.md)。在独立的本地 Chrome 无头会话中运行 `npm run test:families`，核对三视图落点、原件尺寸、SHA-256 和仅链接条目。

[分类浏览](https://selinlee.github.io/ai-moe-atlas/zh/collection/?category=animation&sort=likes) 每次载入 30 张卡片。[作品详情列表](https://selinlee.github.io/ai-moe-atlas/zh/resources/?category=animation) 每页 24 条。分享单件作品时沿用 `resources/?category=…#作品ID`，排名变化后仍可定位。发布前运行 `npm run test:directory` 和 `npm run test:resources`，检查跨页顺序、别名、旧链接、语言切换、无脚本翻页和网络重试。

已收录的家族名、角色名、署名、部分别名、图集版本号和完整 BV 号可快速检索，每批显示 30 条。可试搜[千问](https://selinlee.github.io/ai-moe-atlas/zh/collection/?q=千问)，或查看[按点赞排序的 DeepSeek 动画](https://selinlee.github.io/ai-moe-atlas/zh/collection/?q=DeepSeek&category=animation&sort=likes)。分类筛选和继续加载优先复用现有分页。若一批结果分散在四页以上，构建时会单独生成一份文件，相同内容共用一份。其他关键词或分页请求失败时使用完整索引。构建会逐页核对记录总数、顺序、署名与原作链接。

作品详情页支持按条目 ID、完整 BV 号、投稿人和常用名称快速检索。可试搜 [BV1C7h16jEHJ](https://selinlee.github.io/ai-moe-atlas/zh/resources/?category=animation&q=BV1C7h16jEHJ)。三个语言版本共用检索数据，分类、作品类型、排序和跨分类收录规则照常生效。未收录的搜索词或无法读取的查询文件会自动改用全文索引。构建时逐个检查查询命中的条目及顺序。

[素材下载页](https://selinlee.github.io/ai-moe-atlas/zh/assets/?kind=turnaround) 支持按家族、作者、图名、图件类型、原图长边和许可编号筛选。尺寸取自每件原图的清单。筛选不改变 ZIP 内容，按钮上的 MB 按完整 ZIP 的字节数换算。使用前请阅读角色页的来源和具体条件。2026-12-25 核对的 144 张原图中，47 张长边至少 2,048 像素，其中 11 张至少 4,096 像素。

每次运行 `npm run build` 后，构建脚本自动对照完整索引，检查三语分类分页的版本、条目顺序、署名、封面与出处。

## 新建热梗词条

[白饭词条](../content/memes.json)可作为样板。为每个梗新增一个 `id`，填写三语名称、别称、定义和出处说明。`timeline` 放有出处的早期用例，`uses` 放有代表性的用法。每个例子指向已收录作品的 ID 和保留的核验记录，发布日期取自作品条目。最早用例只说明当时已出现，首发仍需可核实的出处。

时间线合并两组用例，按原发布日排列，日期待核的放在最后。每个作品 ID 只用一次。可为节点添加三语短标题 `label` 和 `Icon.astro` 中的图标名 `icon`。省略时显示作品标题和书本图标。

`character` 可关联角色，`artwork` 可加已核对展示条件的图件及其证据。缺少图件时保留文字与出处链接，模板会从同一记录生成中英日三语页面。

## 采集流程

已有网络形象 → 线索队列 → 原作者与授权核验 → 原图采集 → 规范化 → 人工审核发布。

B 站重点关键词：蓝色大肥鱼、鲸鱼娘、DeepSeek 娘、大 AI 和小 AI、AI 拟人。优先追溯上善无形与 ZipZipPipe 的原始动态，视频可提供角色线索，但不能据此给所有帧统一授权。Google Chrome 使用独立会话，遇到登录或验证时保留待核验状态，不调用用户个人资料。

```sh
npm run discover -- --platform bilibili --query '蓝色大肥鱼' --limit 20
npm run discover -- --platform github --query 'deepseek pet' --limit 20
npm run collect -- shangshan-whale
npm run assets
npm run validate
npm test
npm run build
```

| Record | Location |
| --- | --- |
| Search candidates, not published | `content/candidates/*.json` |
| Curated Bilibili source leads | `content/leads.json` |
| Character index / translations | `content/characters.json` |
| Reviewed collection specification | `content/sources/*.json` |
| Original bytes and metadata | `public/collected/<id>/<asset>/original.*` |
| Author / license evidence | `public/collected/<id>/evidence/` |
| Source URLs, hashes, lineage | `public/collected/<id>/manifest.json` |
| Download pack | `public/packs/<id>.zip` |

分类卡片配图的全尺寸核验原件保存在 Git 中。站点构建发布 WebP 预览、署名、出处链接和单张原图。为控制 GitHub Pages 部署体积，线上角色素材包链接指向当前发布提交中的原始 ZIP，本地构建仍提供同站 ZIP 供离线检查。浏览器打开旧素材包地址时会转到对应 ZIP，脚本读取素材包请使用角色页或素材库提供的固定提交链接。

采集只接受经过明确美术许可审核的来源记录。GitHub 来源固定提交，B 站来源保存原始图片 URL、许可快照与文件校验值。公开网页会变化，保留的是采集时点的证据，不宣称不可变。重复采集不得覆盖原图；更换原图时新建编号。

高清化顺序：寻找作者大图 → 保留大图原件 → 导出所需尺寸。当前的 Lanczos 插值明确标记为插值版。未来如增加超分，必须保存模型、参数与前后对照并人工核对身份特征；不得替代或覆盖原图。

Pixiv 来源也保存作者主页、作品编号、图集页码、公开原图 URL、作品说明快照与原文件哈希；只使用公开可访问的作品。使用条件保持逐图独立，不把针对某一角色的 CC 许可套用到整组。高清原图未找到时，用户允许基于已采集参考制作固定形象，但须另存生成记录、明确标注并保持原始来源；生成不改变上游条件。

## B 站二创点赞快照

```sh
node scripts/collect-bilibili-likes.mjs > /tmp/atlas-bilibili-likes.json
```

命令用独立无头 Chrome 采集现有二创的官方累计点赞。在脚本名后加上候选作品的 BV 号，即可一并核查。输出是待审核的 JSON，退出状态为 1 时检查错误输出列出的 BV 号。逐条核对标题、投稿人、BV 号和发布日期，采集失败时保留上次的有效观测。审核后的数据保存到 `content/research/`，在 `content/resources.json` 中记录证据路径和 SHA-256，再运行 `node scripts/update-readme-rankings.mjs` 同步三语 README 的榜单及二创数量。

`pendingAnimationEvidence` 指向待复查候选的证据。完整采集及 `--candidates-only` 会把这些 BV 号加入查询计划；所有模式均在报告的 `trackedCandidateIds` 中列出。仍取不到数据的待复查候选会在错误输出中列出，已收录或本次手动指定的作品核验失败时命令返回状态 1。候选恢复后先核对原投稿，再从待复查清单移入作品目录。

只复查待核项及本次新增的候选时，可用 `node scripts/collect-bilibili-likes.mjs --candidates-only [BV 号…]`。还有未请求的条目且一组中任一请求收到 HTTP 412 或 429 时，采集会提前停止并返回状态 1。报告中的 `captureComplete: false` 表示只尝试了 `attemptedCount` 条，计划总数为 `requestedCount`。按实际返回的 BV 号记录观测，继续保留现有榜单快照。

只补查指定的在榜作品时，可用 `node scripts/collect-bilibili-likes.mjs --videos-only [BV 号…]`。至少提供一个已收录的 BV 号。

只核验明确指定的未入榜候选、不重复请求其他待核项时，可用 `node scripts/collect-bilibili-likes.mjs --candidate-selection [BV 号…]`。未请求的待核项及原观测记录仍须保留。

### 按需分层复查

`--plan` 离线列出到期作品，`--due` 仅查询选中的 BV 号。数字是每批上限，默认 100。没有到期作品时两者都只输出计划。两条命令均不创建定时任务，也不自动改榜。

以北京时间的自然日为准，前 20 名间隔 1 天，第 21–100 名及发布未满 14 天的新作间隔 3 天，其余间隔 30 天。复查失败后从最近一次失败起算，前 20 名隔 1 天、其余隔 7 天再试。先查到期的前 20 名，再按逾期天数和名次选取。待核候选另查。

```sh
node scripts/collect-bilibili-likes.mjs --plan 20
node scripts/collect-bilibili-likes.mjs --due 20 > /tmp/atlas-bilibili-due.json
```
