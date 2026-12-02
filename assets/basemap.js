/*
 * 背景地図の切り替え。
 * 背景は専用Paneに常に1枚だけ置き、スポット・現在地・ルートのレイヤーやカメラには触れない。
 * ベクター背景（OpenFreeMap）はMapLibre GL JSを初回選択時にだけ読み込む。
 */
(function () {
  "use strict";

  const SCRIPT_URL = document.currentScript?.src || window.location.href;
  const asset = (path) => new URL(path, SCRIPT_URL).href;
  const GSI_LIST = "https://maps.gsi.go.jp/development/ichiran.html";
  const BASEMAPS = [
    { id: "positron", label: "シンプル", fullLabel: "シンプル", kind: "vector", preview: "simple", primary: true, url: "https://tiles.openfreemap.org/styles/positron", provider: "OpenFreeMap", providerUrl: "https://openfreemap.org/" },
    { id: "liberty", label: "街歩き", fullLabel: "街歩き", kind: "vector", preview: "streets", primary: true, url: "https://tiles.openfreemap.org/styles/liberty", provider: "OpenFreeMap", providerUrl: "https://openfreemap.org/" },
    { id: "pale", label: "地理院", fullLabel: "地理院 淡色", kind: "raster", preview: "pale", primary: true, url: "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", provider: "地理院タイル", providerUrl: GSI_LIST },
    { id: "seamlessphoto", label: "航空写真", fullLabel: "航空写真", kind: "raster", preview: "photo", primary: true, url: "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", provider: "地理院タイル", providerUrl: GSI_LIST },
    { id: "std", label: "地理院 標準", fullLabel: "地理院 標準", kind: "raster", preview: "standard", primary: false, url: "https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", provider: "地理院タイル", providerUrl: GSI_LIST },
    { id: "dark", label: "ダーク", fullLabel: "ダーク", kind: "vector", preview: "dark", primary: false, url: "https://tiles.openfreemap.org/styles/dark", provider: "OpenFreeMap", providerUrl: "https://openfreemap.org/" },
  ];
  const DEFAULT_BASEMAP = "positron";
  const FALLBACK_BASEMAP = "pale";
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
        link("https://openfreemap.org/", "OpenFreeMap"),
        link("https://www.openmaptiles.org/", "© OpenMapTiles"),
        link("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors"),
      ].join(" | ");
    let text = link(basemap.providerUrl, "地理院タイル");
    if (id === "pale" && zoom <= 8)
      text += " | Shoreline data: United States, National Imagery and Mapping Agency, Vector Map Level 0 (VMAP0), 1997";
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
        await loadScript(asset("../vendor/maplibre-gl-leaflet/leaflet-maplibre-gl.js"));
        if (!window.MaplibreGLLeaflet?.maplibreGL)
          throw new Error("MapLibre GL Leaflet を初期化できません");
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

  async function createVector(basemap) {
    if (!supportsWebGL2()) throw new Error("WebGL2を利用できません");
    const maplibreGL = await loadVectorLibrary();
    const layer = maplibreGL({
      style: basemap.url,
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

  /** 背景1枚の生成・破棄と、失敗時に一度だけ地理院 淡色へ切り替える処理を持つ。 */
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
            `${getBasemap(id).fullLabel}を読み込めませんでした。地理院 淡色に切り替えています。`,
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
  function attach(map, { container, message, onChange } = {}) {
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
        <div class="basemap-grid" role="group" aria-label="主な背景地図">${optionButtons(BASEMAPS.filter((b) => b.primary))}</div>
        <button class="basemap-more" type="button" aria-expanded="false" aria-controls="basemap-extra">
          その他の背景地図 <span aria-hidden="true">＋</span>
        </button>
        <div id="basemap-extra" class="basemap-grid" role="group" aria-label="その他の背景地図" hidden>${optionButtons(BASEMAPS.filter((b) => !b.primary))}</div>
      </section>
      <span class="sr-only" role="status"></span>`;
    container.append(root);
    L.DomEvent.disableClickPropagation(root);
    L.DomEvent.disableScrollPropagation(root);
    const toggle = root.querySelector(".basemap-toggle"),
      options = root.querySelector(".basemap-options"),
      more = root.querySelector(".basemap-more"),
      extra = root.querySelector("#basemap-extra"),
      status = root.querySelector("[role=status]");
    const setOpen = (open) => {
      options.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.querySelector(".basemap-mark").textContent = open ? "−" : "＋";
    };
    const setMore = (open) => {
      extra.hidden = !open;
      more.setAttribute("aria-expanded", String(open));
      more.querySelector("span").textContent = open ? "−" : "＋";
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
      if (!basemap.primary) setMore(true);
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
    more.onclick = () => setMore(extra.hidden);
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

  window.SaitamaBasemap = { BASEMAPS, MIN_ZOOM, MAX_ZOOM, attach, getBasemap };
})();
