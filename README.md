# さいたまアート資源マップ

アーツカウンシルさいたまの「アート資源調査」を起点に、さいたま市内の文化的な場所を地図から探し、記事や写真、位置情報、OpenStreetMap（OSM）の登録情報まで確認できるビューアです。

このリポジトリでは、公開しやすい施設データと、著作権のある記事・画像を意図的に分離しています。名称は調査範囲を明確にするため、画面・メタデータ・文書で「さいたまアート資源マップ」に統一しています。

## なぜこの構成にしているか

### オープンデータと著作物を混ぜない

施設名、所在地、座標など、オープンデータ候補として扱う情報は `data/open_data/` に置いています。公開用CSVは、デジタル庁の[自治体標準オープンデータセット（正式版）](https://www.digital.go.jp/resources/open_data/municipal-standard-data-set-test)「公共施設一覧」を参考にしています。

一方、アーツカウンシルさいたまの記事本文・写真は著作物です。これらは `data/copyrighted/` に分離し、公開用CSVへ混在させていません。ビューアは共通IDでブラウザ上結合します。この分離により、施設データだけを公開・更新する運用と、記事・画像の利用許諾を伴う表示を別々に判断できます。

現時点では公開用CSV自体のライセンスは確定していません。実際に公開する前に、公開主体、利用規約、施設情報の最新性を確認してください。

### 継続更新できる形にする

データ取得・変換を再実行できるスクリプトとして残し、元データID `id` と公開データID `ACS0001` 形式を固定しています。記事が更新されても、同じIDで位置情報、公開用データ、記事データ、画像、OSM照合結果を再結合できます。

場所の色分けは年度ではなく、記事名・キャッチコピー・本文から選んだ地図表示用の主分類です。公式分類ではありません。

- 展示・鑑賞
- 飲食・交流
- ものづくり・体験
- 本・買い物
- 地域・居場所
- 文化・自然

年度は全年度を初期表示とし、必要な年度だけを絞り込む項目として残しています。

### 国土地理院座標を説明可能にする

住所から国土地理院の住所検索APIで取得した緯度・経度、検索住所、結果住所、API URL、取得状態を元CSVに保持しています。ビューアの「国土地理院座標」モードでは、ポップアップと詳細画面で取得座標を確認できます。

住所検索結果は、建物入口や施設中心を保証するものではありません。公開前・更新時には施設の実在、住所、位置を確認してください。

### OpenStreetMapと連携する

国土地理院座標の周辺から、名称の全半角、記号、括弧内表記、英字表記などの揺れを考慮してOSM要素を照合しています。自動推定だけで誤結合しないよう、採用したOSM要素IDは `scripts/enrich_osm.py` の確認済み対応表に固定しています。

ビューアでは、OSM由来の名称、要素ID、分類、住所、営業時間、電話番号、ウェブサイト、車椅子対応、運営者等を詳細画面最下段の折りたたみ内に表示します。「推定一致」は確定情報ではないため、公開前の再確認が必要です。

OSM由来データを公開・再利用する際は、[OpenStreetMapの著作権とライセンス](https://www.openstreetmap.org/copyright)に従い、`© OpenStreetMap contributors` の表示とODbLへのリンクを維持してください。

### 背景地図を切り替える

地図右上の「背景地図」から、標準・控えめ・すっきり・大きめ・彩色・淡彩・街並み・空撮（航空写真）の8種類を選べます。初期表示は標準です。利用者が選んだ背景はブラウザの `localStorage`（`saitama-art-map.basemap.v1`）に保存し、再訪時に復元します。住所や現在地は保存しません。

| 表示 | 種類 | 配信元 |
| --- | --- | --- |
| 標準・控えめ・すっきり・大きめ・彩色・淡彩・街並み | ベクター | 同梱の `tiles/saitama-city_20261211_v1.pmtiles`（[Protomaps](https://protomaps.com/) 形式） |
| 空撮（航空写真） | ラスター | [地理院タイル](https://maps.gsi.go.jp/development/ichiran.html) |

ベクター背景は、さいたま市周辺（経度139.53〜139.80、緯度35.79〜36.03、ズーム0〜15）を収めたPMTilesファイルをサイトと同じ場所から配信します。OpenStreetMapのデータをProtomaps Basemapの形式にしたもので、地図はこの範囲の中だけを表示します。描画には `vendor/maplibre-gl/` の MapLibre GL JS 6.19.0（BSD-3-Clause）と `vendor/maplibre-gl-leaflet/` の MapLibre GL Leaflet 0.1.4（ISC）を使い、PMTilesの読み込みに `vendor/pmtiles/` の PMTiles 4.5.0（BSD-3-Clause）、スタイルの生成に `vendor/protomaps-basemaps/` の Protomaps Basemaps 5.7.2（BSD-3-Clause）を使います。欧文フォント（Noto Sans、SIL OFL）とアイコンは `vendor/protomaps-basemaps-assets/` に同梱し、漢字・かなはブラウザのフォントで描きます。これらは初めてベクター背景を表示するときだけ読み込みます。

PMTilesはHTTPのRange要求で必要な部分だけを読むため、配信するサーバがRange要求（`206 Partial Content`）に対応している必要があります。GitHub Pages、一般的なApache・nginxは対応しています。Pythonの `python3 -m http.server` は対応していないため、ローカル確認ではRange要求に対応したサーバを使ってください。タイルを更新するときは、新しいファイルを `tiles/` に置き、`assets/basemap.js` の `PMTILES_URL` を書き換えます。ファイル名に日付と版を入れているので、ブラウザのキャッシュに古いタイルが残りません。背景は専用Paneに常に1枚だけ置き、切り替えてもスポット、現在地、ルート、表示位置は変わりません。

ベクター背景を表示できない場合（WebGL2非対応、通信失敗、`file://` で開いた場合など）は、空撮（航空写真）へ一度だけ自動で切り替えます。空撮も取得できない場合は案内を表示し、一覧は引き続き使えます。出典は背景とズームに合わせて地図右下に表示します。URL・表示名・出典は `assets/basemap.js` にまとめています。

ベクター背景の見た目は2系統あります。並びは標準・控えめ・すっきり・大きめ・彩色・淡彩・街並み・空撮の順です。

- 標準・控えめ・すっきり・大きめ：OpenStreetMap公式タイル（[OpenStreetMap Carto](https://github.com/gravitystorm/openstreetmap-carto)、CC0）の見た目を再現したもの。道路の種類ごとの色と線幅（`line-widths.yaml`）、土地利用・建物・川の色をOSM Cartoの定義から写し、`assets/basemap-osm.js` で描きます。地名・道路名・アイコンはProtomapsの文字レイヤーの色を変えて使うため、文字の配置とアイコンの絵柄は公式タイルと異なります。控えめは地図全体を白に寄せてスポットのピンを目立たせ、すっきりは店舗などのアイコン・番地・一方通行の矢印を外し、大きめは線と文字を1.35倍にします。画面の名前には「OSM」を出していません。
- 彩色（OpenStreetMap標準レイヤーに近い配色）・淡彩（淡い地色・白い道路・黄色の高速道路）・街並み（建物を濃い色・輪郭・影で描く）：ProtomapsのLightの配色を、`assets/basemap.js` の `OSM_LIKE`・`NAVI_LIKE`・`BUILDING_FOCUS` で上書きしたもの。建物を不透明にして輪郭を付けます。

地図の表示範囲は、タイルの収録範囲（`assets/basemap.js` の `TILE_BOUNDS`）に限っています。範囲の外へはドラッグできず、縮小は画面に範囲の外が入らないところまでです（画面の大きさに合わせて決まります）。タイルを範囲の違うものに替えるときは、`TILE_BOUNDS` も合わせて書き換えます（`pmtiles show` で確認できます）。建物のデータはズーム15まで（MapLibreのズームで14）は大きな建物が中心で、拡大するほど細かい建物が出ます。

### 現在地から徒歩ルートを表示する

画面上部の「現在地で探す」ボタンでは、ブラウザのGeolocation APIで取得した位置と精度範囲を地図へ表示し、現在地から3km以内のスポットを近い順に表示します。現在地がさいたま市外の場合は、大宮駅周辺を起点にします。市内外の判定には、国土交通省「[国土数値情報（行政区域データ）2025年版](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html)」から抽出したさいたま市10区の境界（`assets/saitama-boundary.js`）を使い、ボタンを押したときにだけ読み込みます。

各施設の詳細画面冒頭にある「徒歩ルートを表示」ボタンでは、現在地から施設までの経路、距離、所要時間の目安を地図内へ表示します。

ルート表示には [Leaflet Routing Machine 3.2.12](https://www.liedman.net/leaflet-routing-machine/) を選定し、配布ファイルを `vendor/leaflet-routing-machine/` へ同梱しています。経路計算はFOSSGISが公開する徒歩用OSRMサービスを利用し、OpenStreetMapの道路データを基に計算します。距離・時間・通行可否は目安であり、現地の状況や交通規制を優先してください。公開サービスはフェアユースを前提とするため、大量アクセスを伴う運用では専用のルーティング基盤へ切り替えてください。

## データの流れ

```mermaid
flowchart LR
  A["アート資源調査の施設一覧"] --> B["作業用施設CSV"]
  B --> C["国土地理院 住所検索API"]
  C --> B
  B --> D["自治体標準データセット準拠の公開用CSV"]
  D --> E["OSM照合列"]
  A --> F["記事・画像の著作物データ"]
  B --> G["Leafletビューア"]
  E --> G
  F --> G
```

## 主なファイル

- `index.html`：データを埋め込んだPure HTML + JavaScript版ビューア。静的ホスティングの入口であり、直接開いても利用可能
- `assets/map.css`・`assets/map.js`：トップページのスタイルと地図ビューアの処理
- `assets/basemap.js`：背景地図の一覧・出典・切り替えUI・自動切り替え
- `assets/basemap-osm.js`：OpenStreetMap公式タイル風（OSM Carto 風）の背景地図の描き方
- `assets/saitama-boundary.js`：近く検索の市内外判定に使うさいたま市の境界
- `vendor/leaflet/`：静的版へ同梱したLeaflet.js 1.9.4
- `vendor/leaflet-routing-machine/`：徒歩ルート表示用に同梱したLeaflet Routing Machine 3.2.12
- `vendor/maplibre-gl/`・`vendor/maplibre-gl-leaflet/`：ベクター背景地図用に同梱したMapLibre GL JS 6.19.0とMapLibre GL Leaflet 0.1.4
- `vendor/pmtiles/`・`vendor/protomaps-basemaps/`・`vendor/protomaps-basemaps-assets/`：PMTilesの読み込み（PMTiles 4.5.0）、背景地図のスタイル生成（Protomaps Basemaps 5.7.2）、背景地図のフォントとアイコン
- `tiles/`：ベクター背景地図のタイル（さいたま市周辺のPMTiles）
- `data/arts_council_saitama_art_resources_official_gsi_pending.csv`：施設、国土地理院座標、場所分類を含む作業用CSV
- `data/open_data/111007_public_facility.csv`：公開用候補CSV。OSM照合列を含む
- `data/copyrighted/arts_council_saitama_articles.csv`：記事・画像メタデータ。オープンデータ対象外
- `data/spot-web-links.json`：施設IDごとの公式サイト・SNSのリンク。詳細画面の基本情報「HP/SNS」欄にリンクとして表示
- `data/copyrighted/images/`：公式掲載画像から作成した表示用WebP。オープンデータ対象外

詳しい列定義と注意点は `data/open_data/README.md` と `data/copyrighted/README.md` を参照してください。

## 更新手順

```bash
# 1. 住所から国土地理院座標を更新
python3 scripts/geocode_gsi.py

# 2. OSM照合情報を更新
python3 scripts/enrich_osm.py

# 3. 公式記事を再取得
python3 scripts/scrape_artscouncil_articles.py

# 4. 記事画像をダウンロードし、長辺1280px・品質78のWebPへ変換
python3 scripts/download_article_images.py

# 5. 3つのCSVとWebリンクをindex.htmlへ埋め込み、静的版を再生成
python3 scripts/build_static_map.py
```

再取得後は、場所分類、公開用CSV、記事CSVを更新し、差分と権利条件を確認してください。記事・画像の取得と公開は、権利者の利用条件および必要な許諾の範囲内で行ってください。

## 静的版の表示

`index.html` をダブルクリックするか、ブラウザへドラッグすると `file://` のまま表示できます。施設CSV、記事CSV、OSM照合CSV、WebリンクはBase64としてHTML内に埋め込まれ、Leaflet.jsとLeaflet Routing Machine本体も `vendor/` から読み込むため、React、Node.js、ビルド環境、ローカルHTTPサーバーは不要です。

記事画像は `data/copyrighted/images/` のWebPを相対パスで表示します。このため、`index.html`、`assets/`、`data/`、`tiles/`、`vendor/` の位置関係を維持してください。地理院タイルの背景と徒歩ルートの取得にはインターネット接続が必要です。`file://` ではベクター背景（標準・控えめ・すっきり・大きめ・彩色・淡彩・街並み）を表示できないため、空撮（航空写真）に切り替わります。全種類の背景はHTTPSの静的ホスティング、またはRange要求に対応した `http://localhost` のサーバで確認してください。

現在地の取得にはブラウザ上で位置情報の利用許可が必要です。ブラウザによっては `file://` で位置情報を利用できないため、その場合はHTTPSの静的ホスティング、または `http://localhost` から開いてください。位置情報はブラウザ内でルート検索に使用し、このリポジトリのCSVへ保存しません。

CSVや掲載対象を更新した場合は `python3 scripts/build_static_map.py` を再実行してください。連絡がついていない調査先は `scripts/build_static_map.py` の `PENDING_CONTACT_IDS` で管理します。掲載保留の施設と国土地理院座標のない施設は、埋め込みデータから除外します。GitHub Pages では同じスクリプトで公開用ファイルを生成し、表示対象外の画像と元の調査データを配信対象から除外します。

## 外部サーバへの設置

```bash
python3 scripts/package_server.py
```

`dist/saitama-art-map-server-YYYYMMDD/` とそのZIPを作成します。`public/` の中身だけを公開フォルダへアップロードしてください。ZIPには設置手順（`INSTALL.txt`、元は `docs/server-install.txt`）、権利表記（`THIRD_PARTY_NOTICES.txt`）、Apache用の設定例（`htaccess-sample.txt`）を同梱しています。

公開ファイルは地図に表示するスポット（掲載保留と座標のない施設を除く）のデータと画像に限定し、元CSVは含めません。作成時にこれを自動で確認します。設置先では `.mjs` が `text/javascript` で配信されること、`.pmtiles` がRange要求に対応して配信されること、HTTPSで開くこと、CSPで外部通信先を許可することを確認してください。詳細は `docs/server-install.txt` を参照してください。

## 現在の収録状況

- 元調査：45件
- 国土地理院座標を確認できる施設：37件
- 地図の掲載件数：26件（連絡がついていない11件を除外）
- OSM照合：一致5件、推定一致6件、該当なし26件
- 記事データ：45件
- 表示用WebP：143点

調査・取得日は2026-08-02です。施設の営業状況やウェブ情報は変化するため、継続的な確認を前提としています。
