/*
 * 背景地図の切り替え。
 * 背景は専用Paneに常に1枚だけ置き、スポット・現在地・ルートのレイヤーやカメラには触れない。
 * ベクター背景は、同梱したさいたま市のPMTiles（Protomaps形式）を MapLibre GL JS で描く。
 * MapLibre GL JS・PMTiles・Protomapsのスタイル生成は初回選択時にだけ読み込む。
 */
(function () {
  "use strict";

  const SCRIPT_URL = document.currentScript?.src || window.location.href;
  const asset = (path) => new URL(path, SCRIPT_URL).href;
  const GSI_LIST = "https://maps.gsi.go.jp/development/ichiran.html";
  // 背景地図のタイル。更新時はファイルを差し替えてここを書き換える。
  const PMTILES_URL = asset("../tiles/saitama-city_20261211_v1.pmtiles");
  // そのタイルの収録範囲（PMTilesのヘッダーの bounds）。地図はこの範囲の中だけを表示する。
  const TILE_BOUNDS = [[35.79, 139.53], [36.03, 139.8]];
  // 文字（グリフ）とアイコン（スプライト）。波括弧をURLエンコードさせないため、フォルダだけをURLにする。
  const PROTOMAPS_ASSETS = asset("../vendor/protomaps-basemaps-assets/");
  const PROTOMAPS = { provider: "Protomaps", providerUrl: "https://protomaps.com/" };

  /*
   * Protomapsの配色（flavor）を元に、色と建物の描き方を上書きした背景。
   * colors は Protomaps の Flavor の項目名で指定する。
   * buildings を指定すると、建物を不透明にし、輪郭（と影）を付けて minzoom から描く。
   * minzoom は MapLibre のズームで、Leafletの表示ズームより1小さい。
   */
  const tunnels = (color) => ({ tunnel_other: color, tunnel_minor: color, tunnel_link: color, tunnel_major: color, tunnel_highway: color });
  const tunnelCasings = (color) => ({ tunnel_other_casing: color, tunnel_minor_casing: color, tunnel_link_casing: color, tunnel_major_casing: color, tunnel_highway_casing: color });
  // OpenStreetMap 標準レイヤーに近い配色。主要道路は橙、高速道路は桃色、建物は茶灰色。
  const OSM_LIKE = {
    colors: {
      background: "#f2efe9", earth: "#f2efe9", water: "#aad3df",
      park_a: "#c8facc", park_b: "#c8facc", wood_a: "#add19e", wood_b: "#add19e", scrub_a: "#c8d7ab", scrub_b: "#c8d7ab",
      hospital: "#ffffe5", school: "#ffffe5", industrial: "#ebdbe8", pedestrian: "#dddde8", aerodrome: "#e9e7e2", runway: "#bbbbcc",
      zoo: "#c8facc", military: "#f3e3dd", sand: "#f5e9c6", beach: "#fff1ba", glacier: "#ddecec", pier: "#f2efe9",
      ...tunnels("#f4f1ec"), ...tunnelCasings("#cfc8bd"),
      minor_service_casing: "#c8c3bc", minor_casing: "#c8c3bc", link_casing: "#c24e6b", major_casing_late: "#c99a5b", highway_casing_late: "#c24e6b",
      major_casing_early: "#c99a5b", highway_casing_early: "#c24e6b",
      other: "#f6b8a8", minor_service: "#ffffff", minor_a: "#ffffff", minor_b: "#ffffff", link: "#e892a2", major: "#fcd6a4", highway: "#e892a2",
      railway: "#777777", boundaries: "#9e9cab",
      bridges_other_casing: "#8c8c8c", bridges_minor_casing: "#8c8c8c", bridges_link_casing: "#8c8c8c", bridges_major_casing: "#8c8c8c", bridges_highway_casing: "#8c8c8c",
      bridges_other: "#f6b8a8", bridges_minor: "#ffffff", bridges_link: "#e892a2", bridges_major: "#fcd6a4", bridges_highway: "#e892a2",
      roads_label_minor: "#333333", roads_label_minor_halo: "#ffffff", roads_label_major: "#333333", roads_label_major_halo: "#ffffff",
      subplace_label: "#555555", subplace_label_halo: "#f2efe9", city_label: "#222222", city_label_halo: "#f2efe9",
      landcover: { grassland: "#cdebb0", barren: "#eee5dc", urban_area: "#e0dfdf", farmland: "#eef0d5", scrub: "#c8d7ab", forest: "#add19e" },
    },
    buildings: { fill: "#d9d0c9", outline: "#c4b6ab", minzoom: 13 },
  };
  // 一般的なナビ地図に近い配色。淡い地色に白い道路、高速道路は黄色、水色の水面。
  const NAVI_LIKE = {
    colors: {
      background: "#f3f3ef", earth: "#f3f3ef", water: "#aadaff",
      park_a: "#c3ecb2", park_b: "#c3ecb2", wood_a: "#b7e4a5", wood_b: "#b7e4a5", scrub_a: "#cdeac0", scrub_b: "#cdeac0",
      hospital: "#fde3e1", school: "#e6ebf5", industrial: "#e9ebee", pedestrian: "#ececf2", aerodrome: "#e8eaed", runway: "#dadce0",
      zoo: "#c3ecb2", military: "#ececec", sand: "#f6efd8", beach: "#fbf1d0", glacier: "#ffffff", pier: "#f3f3ef",
      ...tunnels("#f7f7f7"), ...tunnelCasings("#dddddd"),
      minor_service_casing: "#dedede", minor_casing: "#dedede", link_casing: "#f2b33d", major_casing_late: "#d2d2d2", highway_casing_late: "#f2b33d",
      major_casing_early: "#d2d2d2", highway_casing_early: "#f2b33d",
      other: "#ececec", minor_service: "#ffffff", minor_a: "#ffffff", minor_b: "#ffffff", link: "#fde293", major: "#ffffff", highway: "#fde293",
      railway: "#b0b4ba", boundaries: "#a8abb0",
      bridges_other_casing: "#c8c8c8", bridges_minor_casing: "#c8c8c8", bridges_link_casing: "#e0a42c", bridges_major_casing: "#c8c8c8", bridges_highway_casing: "#e0a42c",
      bridges_other: "#ececec", bridges_minor: "#ffffff", bridges_link: "#fde293", bridges_major: "#ffffff", bridges_highway: "#fde293",
      roads_label_minor: "#5f6368", roads_label_minor_halo: "#ffffff", roads_label_major: "#5f6368", roads_label_major_halo: "#ffffff",
      subplace_label: "#5f6368", subplace_label_halo: "#ffffff", city_label: "#3c4043", city_label_halo: "#ffffff",
      landcover: { grassland: "#d4efc7", barren: "#f1ede4", urban_area: "#ececec", farmland: "#eef3e2", scrub: "#cdeac0", forest: "#c3e5b0" },
    },
    buildings: { fill: "#e6e6e2", outline: "#d3d3cf", minzoom: 14 },
  };
  // 建物を主役にした配色。地色と道路を控えめにし、建物を濃い色・輪郭・影で描く。
  const BUILDING_FOCUS = {
    colors: {
      background: "#f1efea", earth: "#f1efea", water: "#b9d3df",
      park_a: "#dbe6d3", park_b: "#cfe0c5", wood_a: "#d2dfca", wood_b: "#c6d8bc",
      ...tunnels("#f7f6f3"), ...tunnelCasings("#dedbd4"),
      minor_service_casing: "#d6d2ca", minor_casing: "#d6d2ca", link_casing: "#cfcac1", major_casing_late: "#c9c4ba", highway_casing_late: "#c2bcb1",
      major_casing_early: "#c9c4ba", highway_casing_early: "#c2bcb1",
      other: "#f7f6f3", minor_service: "#ffffff", minor_a: "#ffffff", minor_b: "#ffffff", link: "#ffffff", major: "#ffffff", highway: "#fbf6ea",
      railway: "#9a9a9a",
      roads_label_minor: "#6b665e", roads_label_major: "#5c574f", city_label: "#3a3631", subplace_label: "#5c574f",
    },
    buildings: { fill: "#c7bdb0", outline: "#8a7f71", shadow: "#a99f92", minzoom: 12 },
  };

  const BASEMAPS = [
    // OpenStreetMap 公式タイル（OSM Carto）に近い見た目。描き方は basemap-osm.js。
    { id: "osm-standard", label: "標準", fullLabel: "標準", kind: "vector", preview: "osm-standard", flavor: "light", carto: {}, ...PROTOMAPS },
    { id: "osm-pale", label: "控えめ", fullLabel: "控えめ（ピンが目立つ）", kind: "vector", preview: "osm-pale", flavor: "light", carto: { fade: 0.45 }, ...PROTOMAPS },
    { id: "osm-simple", label: "すっきり", fullLabel: "すっきり（店舗などのアイコンなし）", kind: "vector", preview: "osm-simple", flavor: "light", carto: { simple: true }, ...PROTOMAPS },
    { id: "osm-large", label: "大きめ", fullLabel: "大きめ（線と文字を拡大）", kind: "vector", preview: "osm-large", flavor: "light", carto: { scale: 1.35 }, ...PROTOMAPS },
    { id: "osm", label: "彩色", fullLabel: "彩色（道路を色分け）", kind: "vector", preview: "osm", flavor: "light", ...OSM_LIKE, ...PROTOMAPS },
    { id: "navi", label: "淡彩", fullLabel: "淡彩（すっきり）", kind: "vector", preview: "navi", flavor: "light", ...NAVI_LIKE, ...PROTOMAPS },
    { id: "buildings", label: "街並み", fullLabel: "街並み（建物を強調）", kind: "vector", preview: "buildings", flavor: "light", ...BUILDING_FOCUS, ...PROTOMAPS },
    { id: "seamlessphoto", label: "空撮", fullLabel: "空撮（航空写真）", kind: "raster", preview: "photo", url: "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", provider: "地理院タイル", providerUrl: GSI_LIST },
  ];
  const DEFAULT_BASEMAP = "osm-standard";
  // ベクター背景を表示できないときに切り替える背景（WebGL2・ES Moduleが不要なラスター）。
  const FALLBACK_BASEMAP = "seamlessphoto";
  const STORAGE_KEY = "saitama-art-map.basemap.v1";
  const MIN_ZOOM = 2;
  const MAX_ZOOM = 18;

  const getBasemap = (id) => BASEMAPS.find((basemap) => basemap.id === id);
  function readPreference() {
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      return getBasemap(value) ? value : DEFAULT_BASEMAP;
    } catch {
      return DEFAULT_BASEMAP;
    }
  }
  function savePreference(id) {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // プライベートブラウズ等で保存できなくても地図は使えるようにする。
    }
  }
  const link = (url, label) =>
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  function attribution(id, zoom) {
    const basemap = getBasemap(id);
    if (basemap.kind === "vector")
      return [
        link(PROTOMAPS.providerUrl, "Protomaps"),
        link("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors"),
      ].join(" | ");
    let text = link(basemap.providerUrl, "地理院タイル");
    if (id === "seamlessphoto") {
      if (zoom <= 8) text += " | Images on 世界衛星モザイク画像: NASA LP DAAC / USGS EROS";
      else if (zoom <= 13)
        text += " | データソース：Landsat8画像（GSI,TSIC,GEO Grid/AIST）, Landsat8画像（courtesy of the U.S. Geological Survey）, 海底地形（GEBCO）";
      else
        text += ` | ${link(`${GSI_LIST}#seamlessphoto`, "航空写真の出典")}（一部地域：GRUS画像 © Axelspace）`;
    }
    return text;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`${src} を読み込めません`));
      document.head.append(script);
    });
  }
  let vectorLibrary = null;
  function loadVectorLibrary() {
    if (!vectorLibrary) {
      vectorLibrary = (async () => {
        // ES Moduleとモジュール Worker は file:// では動かないため、地理院タイルへ切り替える。
        if (window.location.protocol === "file:")
          throw new Error("file:// ではベクター地図を利用できません");
        if (!document.querySelector("link[data-maplibre-css]")) {
          const css = document.createElement("link");
          css.rel = "stylesheet";
          css.href = asset("../vendor/maplibre-gl/maplibre-gl.css");
          css.dataset.maplibreCss = "";
          document.head.append(css);
        }
        // Workerは同じフォルダの maplibre-gl-worker.mjs を読み込む。
        window.maplibregl = await import(asset("../vendor/maplibre-gl/maplibre-gl.mjs"));
        await Promise.all([
          loadScript(asset("../vendor/maplibre-gl-leaflet/leaflet-maplibre-gl.js")),
          loadScript(asset("../vendor/pmtiles/pmtiles.js")),
          loadScript(asset("../vendor/protomaps-basemaps/basemaps.js")),
          loadScript(asset("./basemap-osm.js")),
        ]);
        if (!window.MaplibreGLLeaflet?.maplibreGL)
          throw new Error("MapLibre GL Leaflet を初期化できません");
        if (!window.pmtiles?.Protocol || !window.basemaps?.layers || !window.SaitamaOsmStyle)
          throw new Error("PMTiles・Protomaps を初期化できません");
        // pmtiles:// のURLを、HTTPのRange要求で同梱ファイルから読む。
        window.maplibregl.addProtocol("pmtiles", new window.pmtiles.Protocol().tile);
        return window.MaplibreGLLeaflet.maplibreGL;
      })();
      vectorLibrary.catch(() => {
        vectorLibrary = null;
      });
    }
    return vectorLibrary;
  }
  function supportsWebGL2() {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  }

  /** Protomapsの建物レイヤーを、不透明の塗り・輪郭・影（任意）に置き換える。 */
  function emphasizeBuildings(list, { fill, outline, shadow, minzoom }) {
    const index = list.findIndex((layer) => layer.id === "buildings");
    if (index < 0) return list;
    const base = list[index];
    const common = { source: base.source, "source-layer": base["source-layer"], filter: base.filter, minzoom };
    const zoomed = (from, to) => ["interpolate", ["linear"], ["zoom"], minzoom, from, 17, to];
    const replaced = [
      { ...common, id: "buildings", type: "fill", paint: { "fill-color": fill, "fill-opacity": zoomed(0.6, 1) } },
      { ...common, id: "buildings_outline", type: "line", paint: { "line-color": outline, "line-width": zoomed(0.2, 1.2) } },
    ];
    if (shadow)
      replaced.unshift({
        ...common,
        id: "buildings_shadow",
        type: "fill",
        paint: {
          "fill-color": shadow,
          "fill-opacity": zoomed(0, 0.9),
          "fill-translate": zoomed(["literal", [0, 0]], ["literal", [2, 2]]),
        },
      });
    return [...list.slice(0, index), ...replaced, ...list.slice(index + 1)];
  }

  function vectorStyle(basemap) {
    const { layers, namedFlavor } = window.basemaps;
    const base = namedFlavor(basemap.flavor);
    const colors = basemap.colors || {};
    const flavor = {
      ...base,
      ...colors,
      landcover: { ...base.landcover, ...colors.landcover },
      pois: { ...base.pois, ...colors.pois },
    };
    let list;
    if (basemap.carto) {
      // 地色・道路などは OSM Carto 風に描き、文字だけ Protomaps のレイヤーを色を変えて使う。
      const osm = window.SaitamaOsmStyle;
      const labels = layers("protomaps", { ...flavor, ...osm.LABEL_COLORS }, { labelsOnly: true, lang: "ja" });
      list = osm.finish([...osm.baseLayers("protomaps"), ...labels], basemap.carto);
    } else {
      list = layers("protomaps", flavor, { lang: "ja" });
      if (basemap.buildings) list = emphasizeBuildings(list, basemap.buildings);
    }
    return {
      version: 8,
      glyphs: `${PROTOMAPS_ASSETS}fonts/{fontstack}/{range}.pbf`,
      sprite: `${PROTOMAPS_ASSETS}sprites/v4/${basemap.flavor}`,
      sources: {
        protomaps: { type: "vector", url: `pmtiles://${PMTILES_URL}` },
      },
      layers: list,
    };
  }

  async function createVector(basemap) {
    if (!supportsWebGL2()) throw new Error("WebGL2を利用できません");
    const maplibreGL = await loadVectorLibrary();
    const layer = maplibreGL({
      style: vectorStyle(basemap),
      // 漢字・かなはブラウザのフォントで描く（同梱のNoto Sansは欧文のみ）。
      localIdeographFontFamily: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif',
      pane: "basemapPane",
      interactive: false,
      attributionControl: false,
      renderWorldCopies: true,
    });
    let detach = () => {};
    return {
      mount(map, events) {
        layer.addTo(map);
        const gl = layer.getMaplibreMap();
        const ready = () => events.ready();
        const error = (event) => events.error(!event.sourceId && !event.tile);
        const lost = () => events.error(true);
        // idle は表示範囲のタイル描画まで待つ。
        gl.on("idle", ready);
        gl.on("error", error);
        gl.on("webglcontextlost", lost);
        detach = () => {
          gl.off("idle", ready);
          gl.off("error", error);
          gl.off("webglcontextlost", lost);
        };
      },
      destroy(map) {
        detach();
        if (map.hasLayer(layer)) map.removeLayer(layer);
      },
    };
  }
  function createRaster(basemap) {
    const layer = L.tileLayer(basemap.url, {
      pane: "basemapPane",
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      maxNativeZoom: MAX_ZOOM,
    });
    let detach = () => {};
    return {
      mount(map, events) {
        let loaded = 0,
          failed = 0;
        const loading = () => {
          loaded = 0;
          failed = 0;
        };
        const tileLoaded = () => loaded++;
        const error = () => {
          failed++;
          events.error(false);
        };
        // 最初の1枚ではなく、表示範囲のタイルが揃った時点で完了とする。
        const ready = () => {
          if (!loaded) return;
          events.ready();
          if (failed) events.error(false);
        };
        layer.on({ loading, tileload: tileLoaded, load: ready, tileerror: error });
        detach = () =>
          layer.off({ loading, tileload: tileLoaded, load: ready, tileerror: error });
        layer.addTo(map);
      },
      destroy(map) {
        detach();
        if (map.hasLayer(layer)) map.removeLayer(layer);
      },
    };
  }
  const createBackground = (basemap) =>
    basemap.kind === "vector" ? createVector(basemap) : createRaster(basemap);

  /** 背景1枚の生成・破棄と、失敗時に一度だけ航空写真へ切り替える処理を持つ。 */
  class BackgroundLayer {
    constructor(map, changed) {
      this.map = map;
      this.changed = changed;
      this.active = null;
      this.serial = 0;
      this.credit = "";
      this.id = DEFAULT_BASEMAP;
      this.timeout = 0;
      this.errorTimer = 0;
      const pane = map.getPane("basemapPane") || map.createPane("basemapPane");
      pane.style.zIndex = "200";
      pane.style.pointerEvents = "none";
      map.on("zoomend", () => this.setCredits());
    }
    setCredits() {
      const credit = attribution(this.id, this.map.getZoom());
      if (credit === this.credit) return;
      if (this.credit) this.map.attributionControl?.removeAttribution(this.credit);
      this.credit = credit;
      this.map.attributionControl?.addAttribution(credit);
    }
    clearTimers() {
      clearTimeout(this.timeout);
      clearTimeout(this.errorTimer);
    }
    async select(id, fallback = false, notice = "") {
      const serial = ++this.serial;
      this.clearTimers();
      this.active?.destroy(this.map);
      this.active = null;
      this.id = id;
      this.setCredits();
      this.changed({ id, status: "loading", message: notice });
      let healthy = false,
        errors = 0,
        failed = false;
      const fail = () => {
        if (serial !== this.serial || failed) return;
        failed = true;
        this.clearTimers();
        if (!fallback && id !== FALLBACK_BASEMAP)
          this.select(
            FALLBACK_BASEMAP,
            true,
            `${getBasemap(id).fullLabel}を読み込めませんでした。${getBasemap(FALLBACK_BASEMAP).fullLabel}に切り替えています。`,
          );
        else
          this.changed({
            id,
            status: "error",
            message: "背景地図を取得できません。別の背景地図を選ぶか、スポット一覧をご利用ください。",
          });
      };
      // ライブラリやスタイルの読み込みも含めた時間切れ。自動切り替えは選択1回につき1度だけ。
      this.timeout = setTimeout(fail, 15000);
      try {
        const handle = await createBackground(getBasemap(id));
        if (serial !== this.serial) {
          handle.destroy(this.map);
          return;
        }
        this.active = handle;
        handle.mount(this.map, {
          ready: () => {
            if (serial !== this.serial) return;
            healthy = true;
            errors = 0;
            this.clearTimers();
            this.changed({
              id,
              status: "ready",
              message: notice ? notice.replace("切り替えています。", "切り替えました。") : "",
            });
          },
          error: (fatal = false) => {
            if (serial !== this.serial) return;
            if (fatal) {
              queueMicrotask(fail);
              return;
            }
            errors++;
            this.changed({
              id,
              status: healthy ? "ready" : "loading",
              message: "背景地図の一部を取得できません。スポット一覧は引き続きご利用いただけます。",
            });
            clearTimeout(this.errorTimer);
            this.errorTimer = setTimeout(() => {
              if (!healthy && errors >= 3) fail();
            }, 1000);
          },
        });
      } catch {
        fail();
      }
    }
  }

  const escapeHtml = (value) =>
    String(value).replace(/[&<>'"]/g, (c) => `&#${c.charCodeAt(0)};`);
  function optionButtons(basemaps) {
    return basemaps
      .map(
        (basemap) => `<button type="button" data-basemap="${basemap.id}" aria-label="${escapeHtml(basemap.fullLabel)}">
          <span class="basemap-swatch preview-${basemap.preview}" aria-hidden="true"></span>
          <span>${escapeHtml(basemap.label)}<span class="basemap-check" aria-hidden="true">✓</span></span>
        </button>`,
      )
      .join("");
  }

  /**
   * 地図パネルへ切り替えUIを追加し、保存済みの背景を表示する。
   * onChange には現在の背景定義が渡される（フッターの表記更新用）。
   */
  /**
   * 表示範囲をタイルの収録範囲に限る。範囲の外へはドラッグできず、縮小は画面に範囲の外が
   * 入らないところまで（画面の大きさが変わるたびに計算し直す）。この縮小の限度は整数とは
   * 限らないが、Leaflet は限度より小さい値を限度に合わせ、それより上は整数のズームに揃える。
   */
  function limitToTiles(map) {
    const bounds = L.latLngBounds(TILE_BOUNDS);
    map.options.maxBoundsViscosity = 1;
    map.setMaxBounds(bounds);
    const fit = () => {
      const size = map.getSize();
      if (!size.x || !size.y) return;
      // ズーム0での範囲の大きさ（px）から、画面を範囲で覆いきるズームを求める。
      const nw = map.project(bounds.getNorthWest(), 0);
      const se = map.project(bounds.getSouthEast(), 0);
      const cover = Math.log2(Math.max(size.x / (se.x - nw.x), size.y / (se.y - nw.y)));
      map.setMinZoom(Math.max(MIN_ZOOM, Math.ceil(cover * 100) / 100));
    };
    fit();
    map.on("resize", fit);
  }

  function attach(map, { container, message, onChange } = {}) {
    limitToTiles(map);
    let current = readPreference();
    const root = document.createElement("div");
    root.className = "basemap-switcher";
    root.innerHTML = `
      <button class="basemap-toggle" type="button" aria-expanded="false" aria-controls="basemap-options">
        <span class="basemap-swatch" aria-hidden="true"></span>
        <span><small>背景地図</small><b></b></span>
        <span class="basemap-mark" aria-hidden="true">＋</span>
      </button>
      <section id="basemap-options" class="basemap-options" aria-label="背景地図を選択" hidden>
        <div class="basemap-grid" role="group" aria-label="背景地図">${optionButtons(BASEMAPS)}</div>
      </section>
      <span class="sr-only" role="status"></span>`;
    container.append(root);
    L.DomEvent.disableClickPropagation(root);
    L.DomEvent.disableScrollPropagation(root);
    const toggle = root.querySelector(".basemap-toggle"),
      options = root.querySelector(".basemap-options"),
      status = root.querySelector("[role=status]");
    const setOpen = (open) => {
      options.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.querySelector(".basemap-mark").textContent = open ? "−" : "＋";
    };
    const close = () => {
      setOpen(false);
      toggle.focus();
    };
    const show = (id, loading) => {
      const basemap = getBasemap(id);
      toggle.querySelector(".basemap-swatch").className = `basemap-swatch preview-${basemap.preview}`;
      toggle.querySelector("b").textContent = basemap.label;
      root.querySelectorAll("[data-basemap]").forEach((button) =>
        button.setAttribute("aria-pressed", String(button.dataset.basemap === id)),
      );
      status.textContent = `${basemap.fullLabel}${loading ? "を読み込み中" : "を選択中"}`;
    };
    const background = new BackgroundLayer(map, (state) => {
      show(state.id, state.status === "loading");
      if (message) {
        message.textContent = state.message;
        message.hidden = !state.message;
        message.classList.toggle("error", state.status === "error");
      }
      onChange?.(getBasemap(state.id));
    });
    toggle.onclick = () => setOpen(options.hidden);
    root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || options.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    root.querySelectorAll("[data-basemap]").forEach(
      (button) =>
        (button.onclick = () => {
          current = button.dataset.basemap;
          // 自動切り替えでは保存せず、利用者が選んだ背景だけを保存する。
          savePreference(current);
          background.select(current);
          close();
        }),
    );
    show(current, true);
    background.select(current);
    return background;
  }

  window.SaitamaBasemap = { BASEMAPS, MIN_ZOOM, MAX_ZOOM, TILE_BOUNDS, attach, getBasemap };
})();
