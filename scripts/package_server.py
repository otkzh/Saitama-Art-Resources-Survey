#!/usr/bin/env python3
"""外部サーバへ設置するためのパッケージ（フォルダとZIP）を dist/ に作成する。"""

from __future__ import annotations

import argparse
import datetime
import shutil
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_static_map as site  # noqa: E402

ROOT = site.REPOSITORY_ROOT
INSTALL_GUIDE = ROOT / "docs" / "server-install.txt"
LICENSES = [
    ("Leaflet 1.9.4", "vendor/leaflet/LICENSE"),
    ("Leaflet Routing Machine 3.2.12", "vendor/leaflet-routing-machine/LICENSE.md"),
    ("MapLibre GL JS 6.19.0", "vendor/maplibre-gl/LICENSE.txt"),
    ("MapLibre GL Leaflet 0.1.4", "vendor/maplibre-gl-leaflet/LICENSE"),
    ("PMTiles 4.5.0", "vendor/pmtiles/LICENSE"),
    ("Protomaps Basemaps 5.7.2", "vendor/protomaps-basemaps/LICENSE.md"),
    ("Noto Sans（背景地図の欧文フォント）", "vendor/protomaps-basemaps-assets/fonts/OFL.txt"),
    ("Protomaps 背景地図アイコン（tangrams/icons）", "vendor/protomaps-basemaps-assets/sprites/LICENSE.md"),
]
NOTICES_HEADER = """さいたまアート資源マップ 権利表記

■ ライブラリ（vendor/ に同梱）
- Leaflet 1.9.4：BSD-2-Clause
- Leaflet Routing Machine 3.2.12：ISC
- MapLibre GL JS 6.19.0：BSD-3-Clause
- MapLibre GL Leaflet 0.1.4：ISC
- PMTiles 4.5.0：BSD-3-Clause
- Protomaps Basemaps 5.7.2：BSD-3-Clause（スタイルのデザインは CC0）
- Noto Sans（背景地図の欧文フォント）：SIL Open Font License 1.1
- 背景地図アイコン：tangrams/icons 由来、MIT

■ 背景地図（tiles/ に同梱）
- tiles/saitama-city_20261211_v1.pmtiles：Protomaps Basemap（https://protomaps.com/）形式。
  © OpenStreetMap contributors, ODbL（https://www.openstreetmap.org/copyright）
- 背景地図「標準・控えめ・すっきり・大きめ」の配色と線幅：OpenStreetMap Carto
  （https://github.com/gravitystorm/openstreetmap-carto、CC0）の定義を参考に作成

■ 地図・外部サービス（同梱せず、閲覧時に取得）
- 背景地図：国土地理院 地理院タイル（https://maps.gsi.go.jp/development/ichiran.html）
- 住所検索：国土地理院 住所検索API
- 徒歩ルート：OSRM / FOSSGIS（https://routing.openstreetmap.de/）、道路データ © OpenStreetMap contributors

■ データ
- OSM登録情報：© OpenStreetMap contributors, ODbL（https://www.openstreetmap.org/copyright）
- さいたま市の境界：国土交通省「国土数値情報（行政区域データ）2025年版」を加工して作成
  （https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html）
- 施設の座標：国土地理院 住所検索APIで取得
- 記事・画像：公益財団法人さいたま市文化振興事業団 / アーツカウンシルさいたま。
  著作物であり、オープンデータではありません。
"""
HTACCESS_SAMPLE = """# Apache で .mjs などの Content-Type が正しく配信されない場合に、
# 公開フォルダの .htaccess へ追記してください（サーバ側で AddType の上書きが許可されている必要があります）。
AddType text/javascript .mjs
AddType image/webp .webp
AddType application/manifest+json .webmanifest
AddType application/vnd.pmtiles .pmtiles
AddType application/x-protobuf .pbf
"""


def notices() -> str:
    parts = [NOTICES_HEADER]
    for name, path in LICENSES:
        parts.append(f"\n--- {name} ---\n{(ROOT / path).read_text(encoding='utf-8').strip()}\n")
    return "\n".join(parts)


def verify(public: Path) -> None:
    """公開してはいけないファイルが混ざっていないことを確認する。"""
    images = public / site.IMAGE_DIR
    allowed = {site.public_id(i) for i in site.published_ids()}
    leaked = sorted(p.name for p in images.iterdir() if p.name not in allowed)
    if leaked:
        raise RuntimeError(f"掲載対象外の画像が含まれています: {', '.join(leaked)}")
    # vendor/ の .json は背景地図のアイコン定義（スプライト）なので対象外。
    data_files = sorted(
        str(p.relative_to(public))
        for p in public.rglob("*")
        if p.suffix in {".csv", ".json"} and p.relative_to(public).parts[0] != "vendor"
    )
    if data_files:
        raise RuntimeError(f"元データが含まれています: {', '.join(data_files)}")
    if 'id="static-data"' not in (public / "index.html").read_text(encoding="utf-8"):
        raise RuntimeError("index.html にデータが埋め込まれていません")


def make_zip(folder: Path, archive: Path) -> None:
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
        for path in sorted(folder.rglob("*")):
            if path.is_file():
                bundle.write(path, path.relative_to(folder.parent))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "dist", help="出力先（既定：dist/）")
    args = parser.parse_args()

    name = f"saitama-art-map-server-{datetime.date.today():%Y%m%d}"
    folder = args.out / name
    archive = args.out / f"{name}.zip"
    if folder.exists():
        shutil.rmtree(folder)
    archive.unlink(missing_ok=True)

    site.embed_static_data()
    public = folder / "public"
    site.stage_pages(public)
    notice_text = notices()
    (public / "THIRD_PARTY_NOTICES.txt").write_text(notice_text, encoding="utf-8")
    (folder / "THIRD_PARTY_NOTICES.txt").write_text(notice_text, encoding="utf-8")
    (folder / "INSTALL.txt").write_text(INSTALL_GUIDE.read_text(encoding="utf-8"), encoding="utf-8")
    (folder / "htaccess-sample.txt").write_text(HTACCESS_SAMPLE, encoding="utf-8")
    verify(public)
    make_zip(folder, archive)

    files = [p for p in public.rglob("*") if p.is_file()]
    spots = sum(1 for p in (public / site.IMAGE_DIR).iterdir() if p.is_dir())
    size = sum(p.stat().st_size for p in files)
    print(f"公開ファイル {len(files)} 件（{size / 1_048_576:.1f} MB）、写真フォルダ {spots} 件")
    print(f"フォルダ: {folder}")
    print(f"ZIP:      {archive}（{archive.stat().st_size / 1_048_576:.1f} MB）")


if __name__ == "__main__":
    main()
