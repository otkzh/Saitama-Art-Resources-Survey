/*
 * OpenStreetMap 公式タイル（OSM Carto）に近い見た目の背景地図。
 * 同梱のPMTiles（Protomaps Basemap 形式）を、OSM Carto の配色・線幅に合わせて描く。
 * 地名・道路名・アイコンは Protomaps の文字レイヤーを使い、色だけ OSM Carto に寄せる。
 *
 * ズームは OSM のタイル（256px）の値で書き、MapLibre のズーム（512px、1小さい）へ直す。
 * 背景地図の一覧・切り替えは basemap.js が持ち、このファイルはレイヤーだけを返す。
 */
(function () {
  "use strict";

  // OSM のズーム → MapLibre のズーム。
  const Z = (zoom) => zoom - 1;
  /** OSM のズームと値の組から、ズームに応じて変わる値を作る。 */
  function byZoom(stops, base = 1) {
    const expression = ["interpolate", base === 1 ? ["linear"] : ["exponential", base], ["zoom"]];
    for (const [zoom, value] of stops) expression.push(Z(zoom), value);
    return expression;
  }
  /** 値の表（OSM のズームと値の組）から、あるズームの値を直線で補って求める。 */
  function valueAt(stops, zoom) {
    if (zoom <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [z1, v1] = stops[i];
      const [z0, v0] = stops[i - 1];
      if (zoom <= z1) return v0 + ((v1 - v0) * (zoom - z0)) / (z1 - z0);
    }
    return stops.at(-1)[1];
  }
  /**
   * 地物の種類ごとに違う「ズームと値の表」を1つの式にする。
   * MapLibre ではズームの式を一番外側に置く必要があるため、ズームごとに種類で分岐させる。
   */
  function zoomCases(cases, fallback) {
    const zooms = [...new Set([...cases.flatMap(([, stops]) => stops.map(([zoom]) => zoom)), ...fallback.map(([zoom]) => zoom)])].sort((a, b) => a - b);
    const expression = ["interpolate", ["linear"], ["zoom"]];
    for (const zoom of zooms) {
      const branch = ["case"];
      for (const [condition, stops] of cases) branch.push(condition, +valueAt(stops, zoom).toFixed(2));
      branch.push(+valueAt(fallback, zoom).toFixed(2));
      expression.push(Z(zoom), branch);
    }
    return expression;
  }
  const kindIn = (...kinds) => ["in", ["get", "kind"], ["literal", kinds]];
  const detailIn = (...details) => ["in", ["get", "kind_detail"], ["literal", details]];
  const has = (key) => ["has", key];
  const geometryIn = (...types) => ["in", ["geometry-type"], ["literal", types]];
  const not = (expression) => ["!", expression];
  const ground = ["all", not(has("is_tunnel")), not(has("is_bridge"))];

  // 配色は OSM Carto（landcover.mss・roads.mss・water.mss・buildings.mss）の値。
  const C = {
    land: "#f2efe9",
    water: "#aad3df",
    building: "#d9d0c9",
    buildingLine: "#b9a99c",
    rail: "#707070",
    railLow: "#787878",
    boundary: "#8d618b",
  };
  const LANDUSE = {
    residential: "#e0dfdf",
    commercial: "#f2dad9",
    retail: "#ffd6d1",
    industrial: "#ebdbe8",
    railway: "#ebdbe8",
    construction: "#c7c7b4",
    brownfield: "#c7c7b4",
    landfill: "#b6b592",
    farmland: "#eef0d5",
    farmyard: "#f5dcba",
    allotments: "#c9e1bf",
    orchard: "#aedfa3",
    vineyard: "#aedfa3",
    military: "#f3e3dd",
    garages: "#dfddce",
    religious: "#d0d0d0",
    aerodrome: "#e9e7e2",
    // 自然
    wood: "#add19e",
    forest: "#add19e",
    grass: "#cdebb0",
    grassland: "#cdebb0",
    meadow: "#cdebb0",
    village_green: "#cdebb0",
    garden: "#cdebb0",
    scrub: "#c8d7ab",
    heath: "#d6d99f",
    wetland: "#d6e5d8",
    sand: "#f5e9c6",
    beach: "#fff1ba",
    bare_rock: "#eee5dc",
    glacier: "#ddecec",
    cemetery: "#aacbaf",
    golf_course: "#def6c0",
    // 施設
    park: "#c8facc",
    recreation_ground: "#dffce2",
    playground: "#dffce2",
    stadium: "#dffce2",
    sports_centre: "#dffce2",
    pitch: "#88e0be",
    school: "#ffffe5",
    kindergarten: "#ffffe5",
    college: "#ffffe5",
    university: "#ffffe5",
    hospital: "#ffffe5",
    pedestrian: "#dddde8",
    platform: "#bbbbbb",
    parking: "#eeeeee",
    apron: "#dadae0",
    runway: "#bbbbcc",
    taxiway: "#bbbbcc",
    zoo: "#c8facc",
    dam: "#adadad",
  };
  const LANDUSE_GROUPS = [
    ["landuse_base", ["residential", "commercial", "retail", "industrial", "railway", "construction", "brownfield", "landfill", "farmland", "farmyard", "allotments", "orchard", "vineyard", "military", "garages", "religious", "aerodrome"]],
    ["landuse_nature", ["wood", "forest", "grass", "grassland", "meadow", "village_green", "garden", "scrub", "heath", "wetland", "sand", "beach", "bare_rock", "glacier", "cemetery", "golf_course"]],
    ["landuse_amenity", ["park", "zoo", "recreation_ground", "playground", "stadium", "sports_centre", "school", "kindergarten", "college", "university", "hospital", "pedestrian", "parking", "apron", "dam"]],
    ["landuse_detail", ["pitch", "platform", "runway", "taxiway"]],
  ];
  const LANDCOVER = {
    forest: "#add19e",
    grassland: "#cdebb0",
    scrub: "#c8d7ab",
    farmland: "#eef0d5",
    barren: "#eee5dc",
    glacier: "#ddecec",
    urban_area: "#e0dfdf",
  };
  function colorMatch(key, colors, fallback) {
    const expression = ["match", ["get", key]];
    for (const [value, color] of Object.entries(colors)) expression.push(value, color);
    expression.push(fallback);
    return expression;
  }

  /** HSLの明るさを変える（CartoCSS の lighten・darken と同じ計算）。amount は -1〜1。 */
  function lighten(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    l = Math.min(1, Math.max(0, l + amount));
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h % 2 + 2) % 2 - 1)), m = l - c / 2;
    const sector = Math.floor(((h % 6) + 6) % 6);
    const [r1, g1, b1] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][sector];
    return "#" + [r1, g1, b1].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
  }

  /*
   * 道路の線幅は OSM Carto の line-widths.yaml の値（px、縁取りを含む全幅）。
   * {12: 0.5, 15: 0.7} は「ズーム12〜14は0.5、15以上は0.7」の意味（段階的に変わる）。
   */
  const CASING = {
    major: { 12: 0.5, 15: 0.7, 17: 1 },
    secondary: { 12: 0.3, 13: 0.35, 15: 0.7, 17: 1 },
    link: { 12: 0.3, 13: 0.5, 15: 0.6, 17: 0.8 },
    minor: { 12: 0.3, 13: 0.5, 14: 0.55, 15: 0.6, 17: 0.8 },
    service: { 14: 0.55, 16: 0.6, 17: 0.8 },
  };
  const BRIDGE_CASING = {
    major: { 12: 0.5, 15: 0.75, 17: 1 },
    secondary: { 12: 0.1, 13: 0.5, 14: 0.6, 15: 0.75, 17: 1 },
    minor: { 12: 0.1, 13: 0.5, 15: 0.75, 17: 0.8 },
    service: { 14: 0.5, 16: 0.75, 17: 0.8 },
  };
  const detail = (value) => ["==", ["get", "kind_detail"], value];
  const MINOR_SERVICE = ["any", detail("driveway"), ["all", detail("service"), ["in", ["to-string", ["get", "service"]], ["literal", ["parking_aisle", "driveway", "drive-through", "slipway"]]]]];
  // 上にある種類ほど上に重ねる（rank が大きいほど上）。fill・casing は OSM Carto の色、low はズーム11以下の色。
  const ROADS = [
    { when: detail("motorway"), rank: 20, fill: "#e892a2", low: "#e66e89", casing: "#dc2a67", tunnelFill: 0.1, line: { 6: 0.4, 7: 0.8, 8: 1, 9: 1.4, 10: 1.9, 11: 2, 12: 3.5, 13: 6, 15: 10, 17: 18, 18: 21, 19: 27 }, casingWidth: CASING.major, bridge: BRIDGE_CASING.major },
    { when: detail("trunk"), rank: 19, fill: "#f9b29c", low: "#f6967a", casing: "#c84e2f", tunnelFill: 0.1, line: { 6: 0.4, 7: 0.6, 8: 1, 9: 1.4, 10: 1.9, 12: 3.5, 13: 6, 15: 10, 17: 18, 18: 21, 19: 27 }, casingWidth: CASING.major, bridge: BRIDGE_CASING.major },
    { when: detail("primary"), rank: 18, fill: "#fcd6a4", low: "#f4c37d", casing: "#a06b00", tunnelFill: 0.1, line: { 8: 1, 9: 1.4, 10: 1.8, 12: 3.5, 13: 5, 15: 10, 17: 18, 18: 21, 19: 27 }, casingWidth: CASING.major, bridge: BRIDGE_CASING.major },
    { when: detail("secondary"), rank: 17, fill: "#f7fabf", low: "#e7ed9d", casing: "#707d05", tunnelFill: 0.05, line: { 9: 1, 10: 1.1, 12: 3.5, 13: 5, 15: 9, 16: 10, 17: 18, 18: 21, 19: 27 }, casingWidth: CASING.secondary, bridge: BRIDGE_CASING.secondary },
    { when: detail("tertiary"), rank: 16, fill: "#ffffff", casing: "#8f8f8f", tunnelFill: -0.05, line: { 10: 0.7, 12: 2.5, 13: 4, 14: 5, 15: 9, 16: 10, 17: 18, 18: 21, 19: 27 }, casingWidth: CASING.minor, bridge: BRIDGE_CASING.minor },
    { when: detail("motorway_link"), rank: 15, fill: "#e892a2", low: "#e66e89", casing: "#dc2a67", tunnelFill: 0.1, line: { 10: 1.9, 11: 2, 12: 1.5, 13: 4, 15: 7.8, 17: 12, 18: 13, 19: 16 }, casingWidth: CASING.link, bridge: BRIDGE_CASING.minor },
    { when: detail("trunk_link"), rank: 14, fill: "#f9b29c", low: "#f6967a", casing: "#c84e2f", tunnelFill: 0.1, line: { 10: 1.9, 12: 1.5, 13: 4, 15: 7.8, 17: 12, 18: 13, 19: 16 }, casingWidth: CASING.link, bridge: BRIDGE_CASING.minor },
    { when: detail("primary_link"), rank: 13, fill: "#fcd6a4", low: "#f4c37d", casing: "#a06b00", tunnelFill: 0.1, line: { 10: 1.8, 12: 1.5, 13: 4, 15: 7.8, 17: 12, 18: 13, 19: 16 }, casingWidth: CASING.link, bridge: BRIDGE_CASING.minor },
    { when: detail("secondary_link"), rank: 12, fill: "#f7fabf", low: "#e7ed9d", casing: "#707d05", tunnelFill: 0.05, line: { 10: 1.1, 12: 1.5, 13: 4, 15: 7, 17: 12, 18: 13, 19: 16 }, casingWidth: CASING.link, bridge: BRIDGE_CASING.minor },
    { when: detail("tertiary_link"), rank: 11, fill: "#ffffff", casing: "#8f8f8f", tunnelFill: -0.05, line: { 10: 0.7, 12: 1.5, 13: 3, 15: 7, 17: 12, 18: 13, 19: 16 }, casingWidth: CASING.link, bridge: BRIDGE_CASING.minor },
    { when: ["any", detail("unclassified"), detail("residential"), detail("road")], rank: 10, fill: "#ffffff", casing: "#bbbbbb", tunnelFill: -0.05, line: { 12: 0.8, 13: 2.5, 14: 3, 15: 5, 16: 6, 17: 12, 18: 13, 19: 17 }, casingWidth: CASING.minor, bridge: BRIDGE_CASING.minor },
    { when: detail("living_street"), rank: 9, fill: "#ededed", casing: "#bbbbbb", tunnelFill: 0.03, line: { 13: 2, 14: 3, 15: 5, 16: 6, 17: 12, 18: 13, 19: 17 }, casingWidth: CASING.minor, bridge: BRIDGE_CASING.minor },
    { when: detail("pedestrian"), rank: 8, fill: "#dddde8", casing: "#999999", tunnelFill: 0.03, line: { 14: 3, 15: 5, 16: 6, 17: 12, 18: 13, 19: 17 }, casingWidth: CASING.minor, bridge: BRIDGE_CASING.minor },
    { when: detail("raceway"), rank: 7, fill: "#ffc0cb", casing: "#ffc0cb", tunnelFill: 0.03, line: { 14: 2, 16: 3.5, 17: 7, 18: 8.5, 19: 11 }, casingWidth: {}, bridge: BRIDGE_CASING.service },
    { when: MINOR_SERVICE, rank: 5, fill: "#ffffff", casing: "#bbbbbb", tunnelFill: -0.05, line: { 16: 2, 17: 3.5, 18: 4.75, 19: 5.5 }, casingWidth: CASING.minor, bridge: BRIDGE_CASING.minor },
    { when: ["any", detail("service"), detail("alley")], rank: 6, fill: "#ffffff", casing: "#bbbbbb", tunnelFill: -0.05, line: { 14: 2, 16: 3.5, 17: 7, 18: 8.5, 19: 11 }, casingWidth: CASING.service, bridge: BRIDGE_CASING.service },
  ];
  const ROAD_FILTER = ["any", kindIn("highway", "major_road", "minor_road"), detailIn("pedestrian", "alley", "driveway")];
  const ZOOMS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  /** 段階的な表（{ズーム: 値}）から、あるズームの値を求める。表の最初より前は 0。 */
  function stepAt(table, zoom) {
    let value = 0;
    for (const [stopZoom, stopValue] of Object.entries(table)) if (zoom >= +stopZoom) value = stopValue;
    return value;
  }
  /** 道路の種類ごとの値を、ズームごと（整数ズーム）に1つの式へまとめる。 */
  function roadExpression(valueAt) {
    const expression = ["interpolate", ["linear"], ["zoom"]];
    for (const zoom of ZOOMS) {
      const branch = ["case"];
      for (const road of ROADS) branch.push(road.when, valueAt(road, zoom));
      branch.push(valueAt(null, zoom));
      expression.push(Z(zoom), branch);
    }
    return expression;
  }
  const round = (value) => Math.max(0, +value.toFixed(2));

  const PATHS = [
    { id: "track", when: detail("track"), color: "#996600", line: { 13: 0.5, 15: 1.5 }, dash: [3.3, 2.7, 1.3, 2.7] },
    { id: "footway", when: ["all", ["==", ["get", "kind"], "path"], not(detailIn("track", "cycleway", "bridleway", "steps", "pedestrian", "alley", "driveway", "corridor", "elevator"))], color: "#fa8072", line: { 14: 0.7, 15: 1, 16: 1.3, 19: 1.6 }, dash: [1, 3] },
    { id: "cycleway", when: detail("cycleway"), color: "#0000ff", line: { 13: 0.7, 15: 0.9, 18: 1, 19: 1.3 }, dash: [1, 3] },
    { id: "bridleway", when: detail("bridleway"), color: "#008000", line: { 13: 0.3, 15: 1.2 }, dash: [3.3, 1.7] },
    { id: "steps", when: detail("steps"), color: "#fa8072", line: { 14: 0.7, 15: 3 }, dash: [0.67, 0.33] },
  ];
  const pathWidth = (table, extra = 0) => {
    const expression = ["interpolate", ["linear"], ["zoom"]];
    for (const zoom of ZOOMS.filter((zoom) => zoom >= 13)) expression.push(Z(zoom), round(stepAt(table, zoom) ? stepAt(table, zoom) + extra : 0));
    return expression;
  };

  function roadLayers(source, position) {
    const filter = position === "tunnel" ? has("is_tunnel") : position === "bridge" ? has("is_bridge") : ground;
    const tunnel = position === "tunnel";
    const bridge = position === "bridge";
    // 縁取りの幅（片側）。橋は黒い縁取りを橋用の幅で描く。
    const edge = (road, zoom) => stepAt(bridge ? road.bridge : road.casingWidth, zoom);
    const fillColor = (road, zoom) => {
      if (!road) return "#ffffff";
      const base = road.low && zoom < 12 ? road.low : road.fill;
      return tunnel ? lighten(base, road.tunnelFill) : base;
    };
    const casingColor = (road) => (!road ? "#bbbbbb" : bridge ? "#000000" : road.casing);
    const sortKey = ["case", ...ROADS.flatMap((road) => [road.when, road.rank]), 0];
    const roads = ["all", filter, ROAD_FILTER];
    const casing = {
      id: `osm_${position}_road_casing`, type: "line", source, "source-layer": "roads",
      filter: roads,
      layout: { "line-sort-key": sortKey, ...(tunnel ? {} : { "line-join": "round", "line-cap": bridge ? "butt" : "round" }) },
      paint: {
        "line-color": ["case", ...ROADS.flatMap((road) => [road.when, casingColor(road)]), casingColor(null)],
        "line-width": roadExpression((road, zoom) => (road ? round(stepAt(road.line, zoom)) : 0)),
        ...(tunnel ? { "line-dasharray": [2, 1] } : {}),
      },
    };
    const fill = {
      id: `osm_${position}_road`, type: "line", source, "source-layer": "roads",
      filter: roads,
      layout: { "line-sort-key": sortKey, "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": roadExpression((road, zoom) => fillColor(road, zoom)),
        "line-width": roadExpression((road, zoom) => (road ? round(stepAt(road.line, zoom) - 2 * edge(road, zoom)) : 0)),
      },
    };
    // 歩道などの下に白い縁を敷く（OSM Carto の paths-background）。
    const pathHalo = {
      id: `osm_${position}_path_halo`, type: "line", source, "source-layer": "roads", minzoom: Z(15),
      filter: ["all", filter, ["any", ...PATHS.map((path) => path.when)]],
      paint: { "line-color": "#ffffff", "line-opacity": tunnel ? 0.2 : 0.4, "line-width": pathWidth({ 14: 0.7, 15: 1.2, 16: 1.3, 19: 1.6 }, 2) },
    };
    const paths = PATHS.map((path) => ({
      id: `osm_${position}_${path.id}`, type: "line", source, "source-layer": "roads", minzoom: Z(13),
      filter: ["all", filter, path.when],
      paint: {
        "line-color": path.color,
        "line-width": pathWidth(path.line),
        "line-dasharray": path.dash,
        ...(tunnel ? { "line-opacity": 0.5 } : {}),
      },
    }));
    return [pathHalo, ...paths, casing, fill];
  }

  function railLayers(source, position) {
    const filter = position === "tunnel" ? has("is_tunnel") : position === "bridge" ? has("is_bridge") : ground;
    const main = ["all", filter, ["==", ["get", "kind"], "rail"], not(detailIn("disused", "abandoned", "traverser", "turntable", "construction", "proposed"))];
    const tram = ["all", main, detailIn("tram", "light_rail", "funicular", "monorail", "narrow_gauge")];
    const heavy = ["all", main, not(detailIn("tram", "light_rail", "funicular", "monorail", "narrow_gauge"))];
    const service = has("service");
    const layers = [
      {
        id: `osm_${position}_rail_low`, type: "line", source, "source-layer": "roads", minzoom: Z(8), maxzoom: Z(13),
        filter: ["all", heavy, not(service)],
        paint: { "line-color": C.railLow, "line-width": byZoom([[8, 0.6], [12, 1.5]]) },
      },
      {
        id: `osm_${position}_rail`, type: "line", source, "source-layer": "roads", minzoom: Z(13),
        filter: heavy,
        paint: { "line-color": C.rail, "line-width": zoomCases([[service, [[13, 1.5], [18, 2]]]], [[13, 2.5], [15, 3], [18, 4]]) },
      },
      {
        id: `osm_${position}_rail_dash`, type: "line", source, "source-layer": "roads", minzoom: Z(13),
        filter: ["all", heavy, not(service)],
        paint: { "line-color": "#ffffff", "line-width": byZoom([[13, 1], [15, 1], [18, 1.5]]), "line-dasharray": [8, 12] },
      },
      {
        id: `osm_${position}_tram`, type: "line", source, "source-layer": "roads", minzoom: Z(12),
        filter: tram,
        paint: { "line-color": "#6e6e6e", "line-width": byZoom([[12, 0.8], [15, 1.5], [18, 2.5]]) },
      },
    ];
    if (position === "tunnel")
      for (const layer of layers) {
        layer.paint["line-opacity"] = 0.45;
        if (!layer.paint["line-dasharray"]) layer.paint["line-dasharray"] = [4, 3];
      }
    return layers;
  }

  /** OSM Carto 風の地色・土地利用・水・建物・道路・鉄道・境界（文字を除く）。 */
  function baseLayers(source) {
    const layers = [
      { id: "osm_background", type: "background", paint: { "background-color": C.land } },
      { id: "osm_earth", type: "fill", source, "source-layer": "earth", paint: { "fill-color": C.land } },
      {
        id: "osm_landcover", type: "fill", source, "source-layer": "landcover", maxzoom: Z(9),
        paint: { "fill-color": colorMatch("kind", LANDCOVER, C.land), "fill-opacity": byZoom([[5, 1], [9, 0.4]]) },
      },
      ...LANDUSE_GROUPS.map(([id, kinds]) => ({
        id: `osm_${id}`, type: "fill", source, "source-layer": "landuse",
        filter: kindIn(...kinds),
        paint: { "fill-color": colorMatch("kind", Object.fromEntries(kinds.map((kind) => [kind, LANDUSE[kind]])), C.land) },
      })),
      {
        id: "osm_landuse_outline", type: "line", source, "source-layer": "landuse", minzoom: Z(15),
        filter: kindIn("pitch", "school", "kindergarten", "college", "university", "hospital", "zoo"),
        paint: {
          "line-color": ["match", ["get", "kind"], "pitch", lighten(LANDUSE.pitch, -0.3), "zoo", "#660033", "#d4aaaa"],
          "line-width": ["match", ["get", "kind"], "zoo", 1.5, 0.4],
          "line-opacity": 0.7,
        },
      },
      { id: "osm_water", type: "fill", source, "source-layer": "water", filter: geometryIn("Polygon", "MultiPolygon"), paint: { "fill-color": C.water } },
      {
        id: "osm_waterway", type: "line", source, "source-layer": "water", minzoom: Z(8),
        filter: ["all", geometryIn("LineString", "MultiLineString"), kindIn("river", "canal", "stream", "drain", "ditch")],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": C.water,
          "line-width": zoomCases(
            [
              // water.mss の river-width・stream-width。運河は川の1.4倍。
              [["==", ["get", "kind"], "river"], [[8, 0.7], [9, 1.2], [10, 1.5], [11, 1.8], [12, 2.3], [13, 3], [14, 4.5], [15, 6], [16, 8], [17, 10], [18, 12]]],
              [["==", ["get", "kind"], "canal"], [[8, 1], [9, 1.7], [10, 2.1], [11, 2.5], [12, 3.2], [13, 4.2], [14, 6.3], [15, 8.4], [16, 11.2], [17, 14], [18, 16.8]]],
              [["==", ["get", "kind"], "stream"], [[11, 0], [12, 0.8], [13, 1.4], [14, 2], [15, 2.5], [16, 3], [17, 3.5], [18, 4]]],
            ],
            [[13, 0], [14, 1], [15, 1.5], [17, 3], [18, 3]],
          ),
        },
      },
      {
        id: "osm_buildings", type: "fill", source, "source-layer": "buildings", minzoom: Z(13),
        filter: kindIn("building", "building_part"),
        paint: { "fill-color": C.building, "fill-opacity": byZoom([[13, 0.6], [14, 1]]) },
      },
      {
        id: "osm_buildings_outline", type: "line", source, "source-layer": "buildings", minzoom: Z(14),
        filter: kindIn("building", "building_part"),
        paint: { "line-color": C.buildingLine, "line-width": byZoom([[14, 0.3], [16, 0.6], [18, 0.8]]) },
      },
      ...roadLayers(source, "tunnel"),
      ...railLayers(source, "tunnel"),
      ...roadLayers(source, "ground"),
      ...railLayers(source, "ground"),
      ...roadLayers(source, "bridge"),
      ...railLayers(source, "bridge"),
      {
        id: "osm_boundaries", type: "line", source, "source-layer": "boundaries",
        filter: ["!=", ["get", "kind"], "country"],
        paint: {
          "line-color": C.boundary,
          "line-opacity": 0.5,
          "line-width": zoomCases([[["==", ["get", "kind"], "region"], [[5, 0.6], [12, 2]]]], [[10, 0], [11, 0.6], [15, 1.5]]),
          "line-dasharray": [4, 2],
        },
      },
      {
        id: "osm_boundaries_country", type: "line", source, "source-layer": "boundaries",
        filter: ["==", ["get", "kind"], "country"],
        paint: { "line-color": C.boundary, "line-opacity": 0.5, "line-width": byZoom([[4, 1], [12, 3]]) },
      },
    ];
    return layers;
  }

  // Protomaps の文字レイヤーへ渡す色（Flavor の項目名）。OSM Carto の文字色に合わせる。
  const LABEL_COLORS = {
    roads_label_minor: "#222222",
    roads_label_minor_halo: "rgba(255, 255, 255, 0.8)",
    roads_label_major: "#222222",
    roads_label_major_halo: "rgba(255, 255, 255, 0.8)",
    ocean_label: "#4d80b3",
    subplace_label: "#444444",
    subplace_label_halo: "rgba(255, 255, 255, 0.7)",
    city_label: "#000000",
    city_label_halo: "rgba(255, 255, 255, 0.7)",
    state_label: "#9e6a9e",
    state_label_halo: "rgba(255, 255, 255, 0.7)",
    country_label: "#9d6c9d",
    address_label: "#666666",
    address_label_halo: "rgba(255, 255, 255, 0.8)",
    pois: {
      blue: "#0092da",
      green: "#0e8517",
      lapis: "#0092da",
      pink: "#ac39ac",
      red: "#bf0000",
      slategray: "#734a08",
      tangerine: "#c77400",
      turquoise: "#0092da",
    },
  };

  // 「すっきり」で外す文字レイヤー（店舗などのアイコン、番地、一方通行の矢印）。
  const BUSY_LABELS = new Set(["pois", "address_label", "roads_oneway"]);

  /** 色を白に近づける。t は 0（そのまま）〜1（白）。 */
  function fadeColor(value, t) {
    const hex = /^#([0-9a-f]{6})$/i.exec(value);
    const rgba = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/i.exec(value);
    let rgb, alpha;
    if (hex) {
      const n = parseInt(hex[1], 16);
      rgb = [n >> 16, (n >> 8) & 255, n & 255];
    } else if (rgba) {
      rgb = [+rgba[1], +rgba[2], +rgba[3]];
      alpha = rgba[4];
    } else return value;
    const [r, g, b] = rgb.map((c) => Math.round(c + (255 - c) * t));
    return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  /** 式の中の色の文字列だけを置き換える（get などのキー名には触れない）。 */
  function mapColors(value, convert) {
    if (typeof value === "string") return value.startsWith("#") || value.startsWith("rgb") ? convert(value) : value;
    if (Array.isArray(value)) return value.map((item) => mapColors(item, convert));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapColors(item, convert)]));
    return value;
  }
  /** ズーム式の出力（数値）だけを k 倍する。 */
  function scaleValue(value, k) {
    if (typeof value === "number") return value * k;
    if (!Array.isArray(value)) return value;
    const [op] = value;
    if (op === "interpolate") return [...value.slice(0, 3), ...value.slice(3).map((item, i) => (i % 2 ? scaleValue(item, k) : item))];
    if (op === "step") return [op, value[1], scaleValue(value[2], k), ...value.slice(3).map((item, i) => (i % 2 ? scaleValue(item, k) : item))];
    if (op === "match") return [op, value[1], ...value.slice(2, -1).map((item, i) => (i % 2 ? scaleValue(item, k) : item)), scaleValue(value.at(-1), k)];
    if (op === "case") return [op, ...value.slice(1, -1).map((item, i) => (i % 2 ? scaleValue(item, k) : item)), scaleValue(value.at(-1), k)];
    if (op === "literal") return value;
    return value;
  }

  /**
   * 仕上げの加工。fade：地図の色を白に寄せる（文字は控えめに）、
   * scale：線幅と文字を拡大する、simple：店舗アイコンなどを外す。
   */
  function finish(layers, { fade = 0, scale = 1, simple = false } = {}) {
    return layers
      .filter((layer) => !(simple && BUSY_LABELS.has(layer.id)))
      .map((layer) => {
        const result = { ...layer, paint: { ...layer.paint } };
        if (layer.layout) result.layout = { ...layer.layout };
        if (fade) {
          const amount = layer.type === "symbol" ? fade * 0.35 : fade;
          result.paint = mapColors(result.paint, (color) => fadeColor(color, amount));
        }
        if (scale !== 1) {
          for (const key of ["line-width", "line-gap-width"]) if (key in result.paint) result.paint[key] = scaleValue(result.paint[key], scale);
          if (result.layout?.["text-size"] !== undefined) result.layout["text-size"] = scaleValue(result.layout["text-size"], scale);
          if (result.layout?.["icon-size"] !== undefined) result.layout["icon-size"] = scaleValue(result.layout["icon-size"], scale);
          else if (result.layout?.["icon-image"] !== undefined) result.layout["icon-size"] = scale;
        }
        return result;
      });
  }

  window.SaitamaOsmStyle = { baseLayers, LABEL_COLORS, finish };
})();
