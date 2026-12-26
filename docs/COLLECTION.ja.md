# 収集マニュアル

追加・修正・出典確認の記録と調査中の項目は、[収録・確認記録](UPDATES.ja.md)にカテゴリ別に追記します。[カテゴリ別の代表作](../content/readme-picks.json)、件数、順位、[コミュニティ貢献者](../content/community-contributors.json)を更新したら、`node scripts/update-readme-rankings.mjs` で3言語の README、集計図、投稿者への謝辞を同期します。作品のクレジットと利用条件は保持し、投稿アカウントは謝辞にのみ使います。

## プロジェクトの長期目標

毎回、収録済みの作品のカバー、原作の出典、作品ごとの利用許諾を先に補います。次に期日が来たいいね数を再確認し、その後に新しい資料を追加します。GitHub のカテゴリ別おすすめ、人気作、連載の入口から確認します。元の投稿にアクセス制限がある場合は、記録を残して同じ作者の別の公開先を探し、アーカイブ画像には出典を明記します。更新ごとに、補った項目と代表画像を利用できるようになった AI を記録します。

1. **収録済みの資料を補う。** 作者公開の高解像度原画、正面・側面・背面の三面図、各項目の表紙を探し、原作者・クレジット・許諾の根拠を作品ごとに確認します。各 AI に少なくとも1点、出典が明確で掲載できる代表画像を用意します。[AI 一覧](https://selinlee.github.io/ai-moe-atlas/ja/models/)では確認待ちの候補を区別します。
2. **収録範囲を広げる。** スタンプ、性格設定プロンプト、可動モデル、オリジナル設定、漫画、楽曲、海外作品を中心に、新しい擬人化キャラクターと優れた二次創作を探します。静止画とリギング済みモデル、作者の原画と生成した派生画像を区別します。
3. **検索と出典をつなぐ。** キャラクター、作者、原作、二次創作を関連付けます。作品 ID と原投稿 URL で重複を調べ、ハッシュでファイルを照合し、異なる版と各クレジットを残します。アクセス制限、公開終了、未確認を分け、最後に確認できた記録を保持します。
4. **ランキングを定期的に確認する。** 更新ごとに `--plan` で予定を確認し、期日が来た作品を `--due` で再確認します。新規収録時に公式の累計いいね数を確認し、取得に失敗したら前回の有効値と失敗の記録を残します。累計いいね数順に並べ、Bilibili で同数の場合は公開日の新しい順、次に BV ID 順です。各言語の README は上位10件、サイトは[全順位](https://selinlee.github.io/ai-moe-atlas/ja/resources/?category=animation)・確認時刻・記録を掲載します。比較可能な数値のない投稿は別に扱います。
5. **公開ごとに検証する。** 中国語・英語・日本語を同期し、出典、利用条件、取得日、原本の SHA-256、加工履歴を確認します。`npm test`、`npm run build`、独立したヘッドレス Google Chrome での回帰テストを経て公開します。デプロイしたコミットと公開先の該当ページ、順位、ダウンロードを確認し、追加・修正・未解決点を記録します。

## ファミリー一覧と資料検索の確認

2026年12月26日から[署名付きアイコンの一部](BASELINES.ja.md#avatar-details)を個別に記録しています。原画全体の掲載と配布の判断は独立しています。非公開の原画フォルダーには作者のディレクトリ構成を維持し、`node scripts/build-avatar-excerpts.mjs <原画フォルダー>` で画像と署名の画素ハッシュを確認します。第2引数で新しい出力先を指定できます。

ZipZipPipe の部分画像は別に照合します。原画は非公開フォルダーに、記録の `key` に `.png` または `.jpg` を付けて保存します。 `node scripts/build-creator-details.mjs <private-originals> [new-directory]` で原画、切り出し範囲、作者名の欄を確認できます。出力先は未作成のディレクトリを指定できます。二次創作全般の説明を全体画像、素材集、他の作者の作品には適用しません。 [画像別の確認記録](../content/research/2026-12-26/family-portraits.json)

対象は個別確認済みの作品のみです。[DALL·E 3](../content/sources/perquirius-dalle3-self-portrait.json) はコモンズの初版、固定版、画像情報を照合します。[GPT-OSS 120B](../content/sources/museum-gpt-oss-120b.json) は固定コミットの91行目のみが対象です。コメントを含む SVG 回答の UTF-8 原文を保存。スクリプトと通信を無効にした独立したヘッドレス Chrome で元のキャンバスを描画し、縦横比を保ってプレビューを生成します。サイトにはラスター画像のみを埋め込みます。

2026年12月25日から、[ファミリー一覧](https://selinlee.github.io/ai-moe-atlas/ja/models/) で収蔵原画と作者へのリンクを区別しています。集計方法は[収録状況](BASELINES.ja.md)をご覧ください。独立したヘッドレス Chrome で `npm run test:families` を実行し、三面図のリンク先、原画の寸法、SHA-256、リンクのみの項目を確認します。

[カテゴリー別の閲覧](https://selinlee.github.io/ai-moe-atlas/ja/collection/?category=animation&sort=likes) では一度に30件を読み込みます。[詳細一覧](https://selinlee.github.io/ai-moe-atlas/ja/resources/?category=animation) は1ページ24件です。個別の作品を共有する際は、順位が変わっても参照できるように `resources/?category=…#作品ID` を使います。公開前に `npm run test:directory` と `npm run test:resources` でページ間の順序、別名、旧リンク、言語切り替え、スクリプト無効時の移動、通信失敗後の再試行を確認します。

登録済みの AI 名、キャラクター名、作者名、一部の別名、画集の版番号、完全な BV 番号は、検索結果を30件ずつ読み込めます。[千問](https://selinlee.github.io/ai-moe-atlas/ja/collection/?q=千問) や [DeepSeek の動画をいいね順で表示](https://selinlee.github.io/ai-moe-atlas/ja/collection/?q=DeepSeek&category=animation&sort=likes) から試せます。カテゴリーでの絞り込みや続きの表示では既存のページを再利用します。4ページを超える場合は専用ファイルを生成し、同じ内容を共有します。ほかの検索語やデータ取得に失敗した場合は全件索引を使います。ビルド時に各ページの件数、順序、クレジット、原作リンクを照合します。

作品詳細一覧では項目 ID、完全な BV 番号、投稿者名、よく使われる名称で素早く検索できます。[BV1C7h16jEHJ](https://selinlee.github.io/ai-moe-atlas/ja/resources/?category=animation&q=BV1C7h16jEHJ) から試せます。検索データは3言語で共有し、カテゴリー、種類、並び順、複数カテゴリーへの掲載に対応しています。ほかの検索語やファイルを取得できない場合は全文索引を使います。ビルド時に検索結果の全項目と順序を照合します。

[素材ダウンロード](https://selinlee.github.io/ai-moe-atlas/ja/assets/?kind=turnaround) では AI、作者、画像名、種類、原画の長辺、利用条件で絞り込めます。寸法は原画ごとの記録から取得します。絞り込み後も ZIP の内容は変わりません。ボタンには ZIP 全体の容量を10進数の MB で表示します。出典と利用条件はキャラクターページでご確認ください。2026年12月25日に確認した原画144点のうち47点は長辺が2,048ピクセル以上で、そのうち11点は4,096ピクセル以上です。

`npm run build` の最後に、3言語の全カテゴリーページを索引と照合し、版、順序、クレジット、表紙、出典を確認します。

## ファンネタの項目を作る

[白いご飯の項目](../content/memes.json)をひな型にできます。固有の `id` を付け、名称、別名、意味、出典の説明を三言語で用意します。`timeline` は出典を確認できた初期の用例、`uses` は代表的な使われ方です。各例に収録作品 ID と保存した証拠を指定すると、公開日を作品の記録から取得します。起源を断定するには発端を確認できる証拠が必要です。

年表では両方の用例を公開日順にまとめ、日付未確認の項目を最後に置きます。作品 ID は重複させず、必要に応じて短い三言語の `label` と `Icon.astro` のアイコン名 `icon` を追加します。省略時は作品名と本のアイコンが表示されます。

`character` と `artwork` は任意です。図版を使う場合は掲載条件を確認し、証拠を添えます。図版を置けない場合も、本文と出典リンクから三言語のページを作れます。

## 収集手順

ネット上の既存作品 → 候補一覧 → 原作者・利用条件の確認 → 原図保存 → 規格統一 → 確認後公開。

Bilibili の検索語：蓝色大肥鱼、鲸鱼娘、DeepSeek 娘、大 AI 和小 AI、AI 拟人。上善无形と ZipZipPipe の元投稿を優先。動画は手がかりであり、全フレームの利用許諾にはなりません。独立した Google Chrome を使用し、ログイン・確認が必要な場合は候補として保留します。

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

分類カードの検証用フルサイズ画像は Git に保存します。サイトでは WebP プレビュー、クレジット、出典リンク、個別の原画を公開します。GitHub Pages の配信サイズを抑えるため、公開サイトの素材集はデプロイ対象のコミットにある ZIP にリンクします。ローカルビルドではオフライン確認用に ZIP を配信します。旧アドレスをブラウザーで開くと対応する ZIP に移動します。スクリプトからはキャラクターページや素材ライブラリにあるコミット固定のリンクを利用してください。

美術の許諾を確認した記録のみ収集します。GitHub はコミット固定、Bilibili は元画像 URL・許諾スナップショット・ハッシュを保存。公開ページは変化するため、記録は収集時点の証拠です。原図は上書きせず、変更時は新しい ID を使用します。

高解像度化の順序：作者の大きな原図を探す → 原本を保存 → 必要寸法を出力。現在の Lanczos 拡大は補間と明記。将来の超解像もモデル・設定・比較を記録し、原図の再デザインや置き換えを行わないでください。

Pixiv では作者・作品ID・掲載番号・公開原画像URL・説明の記録・原本ハッシュを保持し、公開アクセスできる作品のみ扱います。特定キャラクターの CC 条件を作品集全体に拡張しません。高解像度原画像がない場合は、収集済み資料から固定描写を生成することが許可されています。生成記録・明確な表示・原出典を別途保持し、上流条件は変更しません。

## Bilibili 二次創作の累計いいね数

```sh
node scripts/collect-bilibili-likes.mjs > /tmp/atlas-bilibili-likes.json
```

独立したヘッドレス Chrome セッションで、収録済み二次創作の公式累計いいね数を取得します。スクリプト名の後に候補の BV ID を指定すると、同時に確認できます。出力 JSON は確認用です。終了コードが 1 の場合は、エラー出力に表示された BV ID を確認してください。題名・投稿者・BV ID・公開日を照合し、取得に失敗した作品は前回の有効な観測を保持します。確認済みの証拠を `content/research/` に保存し、パスと SHA-256 を `content/resources.json` に記録します。`node scripts/update-readme-rankings.mjs` を実行し、3言語の README の順位表と作品数を更新します。

`pendingAnimationEvidence` は再確認待ちの候補の証拠を指します。全件取得と `--candidates-only` では対象の BV ID を確認計画に含め、どの取得モードでも `trackedCandidateIds` に記録します。確認できなかった ID はエラー出力に表示します。収録済み、または今回明示指定した動画の確認に失敗すると終了コードは 1 になります。候補が取得できたら、元の投稿を確認してから作品一覧に移します。

確認待ちと新たに指定した候補だけを調べるには、`node scripts/collect-bilibili-likes.mjs --candidates-only [BV ID…]` を実行します。未照会の項目が残っていて、いずれかのリクエストが HTTP 412 または 429 を返す場合、取得を途中で終了して終了コード 1 を返します。`captureComplete: false` の報告では、取得を試みた件数を `attemptedCount`、予定件数を `requestedCount` で示します。データが返った BV ID の観測を記録し、現在のランキングのスナップショットを保持します。

収録済みの動画を指定して再確認するには、`node scripts/collect-bilibili-likes.mjs --videos-only [BV ID…]` を実行します。収録済みの BV ID を1件以上指定します。

確認待ちの他の候補を再取得せず指定した未収録候補だけを確認するには、`node scripts/collect-bilibili-likes.mjs --candidate-selection [BV ID…]` を実行します。未取得の確認待ち項目と過去の観測記録は保持してください。

### 必要に応じた順位別の再確認

`--plan` は再確認対象をオフラインで一覧表示し、`--due` は選ばれた BV ID だけを照会します。件数の上限は既定で100件です。対象がなければどちらも計画だけを返します。定期実行の登録やランキングの自動変更は行いません。

北京時間の日付を基準に、上位20件は1日後、21～100位と公開から14日未満の作品は3日後、その他は30日後に再確認の対象にします。失敗した場合は直近の失敗日から上位20件は1日後、その他は7日後に再試行します。対象のうち上位20件を優先し、続いて期限を過ぎた日数と順位で選びます。未確認候補は別途照会します。

```sh
node scripts/collect-bilibili-likes.mjs --plan 20
node scripts/collect-bilibili-likes.mjs --due 20 > /tmp/atlas-bilibili-due.json
```
