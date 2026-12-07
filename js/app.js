// FotoLoco – Oberfläche und Karte
import * as A from "./astro.js";
import { CATS, BEST, CHANGING, CROWD, RISK, DRONE, YT, cleanSpot, createStore, newId } from "./store.js";
import { drawPin } from "./pins.js";

/* ---------- Hilfsfunktionen ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const isDesktop = () => matchMedia("(min-width:900px)").matches;
const fmtNum = (n, d = 1) => n.toFixed(d).replace(".", ",");
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const store_get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const store_set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let toastTimer;
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3500);
}
function banner(msg){ const b = $("#banner"); b.textContent = msg || ""; b.hidden = !msg; }

const ICON = {
  route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 21 3l-8 18-2-8-8-2z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>'
};

/* ---------- Zustand ---------- */
const store = createStore();
const S = {
  spots: [], filter: new Set(), sel: null, shared: null,
  mode: "browse", menu: false, open: false, topic: "licht", draft: null, dirty: false, pick: false,
  date: null, min: null, sat: false, me: null, wx: null,
  show: {sun: true, moon: true, core: false}
};
const getSpot = id => S.spots.find(s => s.id === id) || (S.shared && S.shared.id === id ? S.shared : null);
const visibleSpots = () => S.spots.filter(s => !S.filter.size || S.filter.has(s.cat));
S.sat = store_get("fotoloco-sat") === "1";
try { Object.assign(S.show, JSON.parse(store_get("fotoloco-show") || "{}")); } catch {}

// Farben der Himmelskörper (auf Karte und Satellitenbild gut sichtbar)
const BODY = {
  sun: {label: "Sonne", color: "#FFC21A", low: "#FF6B3D", stroke: "#7A3A00"},
  moon: {label: "Mond", color: "#F4F6FF", stroke: "#2B3350"},
  core: {label: "Milchstraße", color: "#B79CFF", stroke: "#2A1A66"}
};
const POS = {sun: A.sunPos, moon: A.moonPos, core: A.corePos};
const BODY_ICON = {
  sun: '<svg viewBox="0 0 24 24" width="22" height="22"><g stroke="#7A3A00" stroke-width="1.6" stroke-linecap="round"><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></g><circle cx="12" cy="12" r="5" fill="#FFC21A" stroke="#7A3A00" stroke-width="1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5z" fill="#F4F6FF" stroke="#2B3350" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  core: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3z" fill="#B79CFF" stroke="#2A1A66" stroke-width="1.3" stroke-linejoin="round"/><circle cx="19" cy="5" r="1.4" fill="#B79CFF"/><circle cx="5" cy="19" r="1.1" fill="#B79CFF"/></svg>'
};

/* ---------- Dock (Leiste unten) ---------- */
const dock = $("#dock"), sheet = $("#sheet"), panel = $("#panel");
// Freier Kartenbereich neben bzw. über dem Dock, damit Spots dort mittig erscheinen.
function mapPadding(){
  const top = Math.round($(".top").getBoundingClientRect().bottom) + 8;
  const dh = S.mode === "form" || S.pick ? 0 : dock.offsetHeight;
  if (isDesktop()) return {left: S.mode === "spot" ? 454 : 0, top, right: 0, bottom: 0};
  return {bottom: Math.min(dh, window.innerHeight * 0.7), top, left: 0, right: 0};
}
function syncPadding(){
  if (!map || map.isMoving()) return;
  const want = mapPadding(), cur = map.getPadding();
  if (["top", "bottom", "left", "right"].some(k => Math.abs((cur[k] || 0) - want[k]) > 1)) map.easeTo({padding: want, duration: 220});
}
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--dock-h", (S.mode === "form" || S.pick ? 0 : dock.offsetHeight) + "px");
  syncPadding();
}).observe(dock);

/* ---------- Karte ---------- */
const SAT_ATTR = 'Satellitenbild: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP und die GIS User Community';
let map = null;
try {
  map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: [10.5, 50.5], zoom: 5.2, maxZoom: 19, attributionControl: false, dragRotate: false, pitchWithRotate: false
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: '<a href="impressum.html">Impressum</a> · <a href="datenschutz.html">Datenschutz</a>'}), "bottom-right");
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), "top-right");
} catch (e) {
  banner("Die Karte kann auf diesem Gerät nicht angezeigt werden (WebGL fehlt). Licht-Planer und Spots funktionieren trotzdem.");
}
setTimeout(() => { if (map && !map.isStyleLoaded()) banner("Die Karte lädt nicht. Prüf bitte deine Internetverbindung."); }, 12000);

async function addPinImages(){
  const ratio = 2;
  for (const cat of Object.keys(CATS)) for (const priv of [false, true]){
    const img = drawPin(cat, priv, tok("--cat-" + cat), ratio);
    const name = "pin-" + cat + (priv ? "-p" : "");
    if (!map.hasImage(name)) map.addImage(name, img, {pixelRatio: ratio});
  }
}
// Im Satellitenmodus liegt das Luftbild über allen Flächen, Straßen, Brücken und Gebäuden des Kartenstils.
// Darüber kommen nur dünne Gebäude-Umrisse, schwache Straßenlinien und die Beschriftungen.
function satBefore(){
  const ls = map.getStyle().layers;
  const i = ls.findIndex(l => l.type === "fill-extrusion" || l.id === "building-3d");
  if (i < 0) return ls.find(l => l.type === "symbol")?.id;
  return (ls.slice(i + 1).find(l => l.type === "symbol") || ls[i + 1] || {}).id;
}
const SAT_HIDE = ["building", "building-3d"];

map?.on("load", async () => {
  banner("");
  await addPinImages();
  const before = satBefore();
  const vis = S.sat ? "visible" : "none";
  map.addSource("sat", {type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, maxzoom: 19, attribution: SAT_ATTR});
  map.addLayer({id: "sat", type: "raster", source: "sat", layout: {visibility: vis}}, before);
  const vec = map.getSource("openmaptiles") ? "openmaptiles" : null;
  if (vec){
    map.addLayer({id: "sat-roads", type: "line", source: vec, "source-layer": "transportation", minzoom: 9,
      filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"], true, false],
      layout: {visibility: vis, "line-cap": "round", "line-join": "round"},
      paint: {"line-color": "rgba(255,255,255,.5)", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.6, 14, 1.2, 18, 2.5]}}, before);
    map.addLayer({id: "sat-bld", type: "line", source: vec, "source-layer": "building", minzoom: 15,
      layout: {visibility: vis}, paint: {"line-color": "rgba(255,255,255,.55)", "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.5, 18, 1.2]}}, before);
  }
  applySatToStyle();

  // Himmel: Ring um den Spot, Bahnen und Positionen von Sonne, Mond und Milchstraße
  map.addSource("sky", {type: "geojson", data: emptyFC()});
  const k = v => ["==", ["get", "kind"], v];
  const DOT = 0.2, GAP = 1.6, W = 3.5, CW = 6;
  map.addLayer({id: "sky-ring-case", type: "line", source: "sky", filter: k("ring"), paint: {"line-color": "rgba(0,0,0,.35)", "line-width": 3.2}});
  map.addLayer({id: "sky-ring", type: "line", source: "sky", filter: k("ring"), paint: {"line-color": "rgba(255,255,255,.9)", "line-width": 1.4}});
  applySatToStyle();
  map.addLayer({id: "sky-ray", type: "line", source: "sky", filter: k("ray"), layout: {"line-cap": "round"}, paint: {"line-color": ["get", "color"], "line-width": ["get", "w"], "line-opacity": 0.95}});
  map.addLayer({id: "sky-path-case", type: "line", source: "sky", filter: k("path"), layout: {"line-cap": "round"}, paint: {"line-color": "rgba(0,0,0,.45)", "line-width": CW, "line-dasharray": [DOT * W / CW, GAP * W / CW]}});
  map.addLayer({id: "sky-path", type: "line", source: "sky", filter: k("path"), layout: {"line-cap": "round"}, paint: {"line-color": ["get", "color"], "line-width": W, "line-dasharray": [DOT, GAP]}});
  map.addLayer({id: "sky-dir", type: "line", source: "sky", filter: k("dir"), paint: {"line-color": ["get", "color"], "line-width": 2, "line-opacity": 0.9}});
  map.addLayer({id: "sky-glow", type: "circle", source: "sky", filter: k("glow"), paint: {"circle-color": ["get", "color"], "circle-radius": 26, "circle-blur": 1, "circle-opacity": 0.55}});
  map.addLayer({id: "sky-body", type: "circle", source: "sky", filter: k("body"), paint: {
    "circle-color": ["get", "color"], "circle-radius": ["get", "r"], "circle-opacity": ["get", "o"],
    "circle-stroke-color": ["get", "stroke"], "circle-stroke-width": 2, "circle-stroke-opacity": ["get", "o"]}});
  // Beschriftungen in eigener Quelle: Fehlen die Schriftdateien, bleiben Kreis und Bahnen trotzdem sichtbar
  map.addSource("sky-lbl", {type: "geojson", data: emptyFC()});
  map.addLayer({id: "sky-lbl", type: "symbol", source: "sky-lbl", layout: {
    "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": ["get", "size"], "text-allow-overlap": true, "text-ignore-placement": true},
    paint: {"text-color": "#fff", "text-halo-color": "rgba(0,0,0,.75)", "text-halo-width": 1.6}});

  map.addSource("spots", {type: "geojson", data: emptyFC(), cluster: true, clusterRadius: 44, clusterMaxZoom: 13});
  map.addLayer({id: "clusters", type: "circle", source: "spots", filter: ["has", "point_count"], paint: {
    "circle-color": tok("--accent"), "circle-opacity": .92, "circle-stroke-color": "#fff", "circle-stroke-width": 2,
    "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26]}});
  map.addLayer({id: "cluster-count", type: "symbol", source: "spots", filter: ["has", "point_count"], layout: {
    "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true},
    paint: {"text-color": "#fff"}});
  map.addLayer({id: "pins", type: "symbol", source: "spots", filter: ["!", ["has", "point_count"]], layout: {
    "icon-image": ["get", "icon"], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true,
    "icon-size": ["case", ["get", "sel"], 1.3, 1], "symbol-sort-key": ["case", ["get", "sel"], 2, 1]}});
  for (const id of ["pins", "clusters"]){
    map.on("mouseenter", id, () => map.getCanvas().style.cursor = "pointer");
    map.on("mouseleave", id, () => map.getCanvas().style.cursor = S.pick ? "crosshair" : "");
  }
  drawSpots(); drawSky();
  if (S.sel){ const s = getSpot(S.sel); s && map.jumpTo({center: [s.lng, s.lat], zoom: Math.max(map.getZoom(), 14), padding: mapPadding()}); }
});
map?.on("error", e => { if (e?.sourceId === "sat") toast("Satellitenbild gerade nicht erreichbar."); });
map?.on("moveend", () => { syncPadding(); if (S.mode === "browse") renderBrowseList(); });
map?.on("zoomend", () => drawSky());
map?.on("moveend", () => drawSky());
map?.on("click", e => {
  if (S.pick){ placePick(e.lngLat); return; }
  const f = map.queryRenderedFeatures(e.point, {layers: ["pins", "clusters"]})[0];
  if (!f){ if (S.mode === "spot" && S.open) setOpen(false); return; }
  if (f.layer.id === "clusters"){
    map.getSource("spots").getClusterExpansionZoom(f.properties.cluster_id).then(z => map.easeTo({center: f.geometry.coordinates, zoom: z + 0.5}));
  } else selectSpot(f.properties.id);
});

function emptyFC(){ return {type: "FeatureCollection", features: []}; }
function drawSpots(){
  if (!map?.getSource("spots")) return;
  const list = visibleSpots();
  if (S.shared && !S.spots.some(s => s.id === S.shared.id)) list.push(S.shared);
  map.getSource("spots").setData({type: "FeatureCollection", features: list.map(s => ({
    type: "Feature", geometry: {type: "Point", coordinates: [s.lng, s.lat]},
    properties: {id: s.id, icon: "pin-" + s.cat + (s.priv ? "-p" : ""), sel: s.id === S.sel}
  }))});
}

/* ---------- Himmel auf der Karte ----------
   Um den Spot liegt ein Kreis = Horizont. Je näher ein Punkt zur Mitte, desto höher steht der Himmelskörper
   (Mitte = senkrecht über dir). Gepunktet: die Bahn über den Tag bzw. die Nacht. Kreis: Position zur gewählten Uhrzeit. */
function skyRadius(s){
  const pad = map.getPadding(), c = map.getContainer();
  const w = c.clientWidth - (pad.left || 0) - (pad.right || 0), h = c.clientHeight - (pad.top || 0) - (pad.bottom || 0);
  const px = Math.max(70, Math.min(w, h) * 0.4);
  const mpp = 40075016.686 * Math.cos(s.lat * Math.PI / 180) / (512 * 2 ** map.getZoom());
  return px * mpp;
}
let skyRaf = 0;
function drawSky(){
  if (skyRaf) return;
  skyRaf = requestAnimationFrame(() => { skyRaf = 0; drawSkyNow(); });
}
function drawSkyNow(){
  const src = map?.getSource("sky"); if (!src) return;
  const s = getSpot(S.sel);
  if (!s || S.mode !== "spot" || !S.date || S.min == null){ src.setData(emptyFC()); map.getSource("sky-lbl")?.setData(emptyFC()); return; }
  const tz = A.tzFor(s.lat, s.lng), R = skyRadius(s);
  const at = (b, alt) => A.destination(s.lat, s.lng, b, R * (90 - Math.max(0, alt)) / 90);
  const F = [];
  const add = (kind, geometry, props = {}) => F.push({type: "Feature", properties: {kind, ...props}, geometry});
  const ring = []; for (let b = 0; b <= 360; b += 5) ring.push(A.destination(s.lat, s.lng, b, R));
  add("ring", {type: "LineString", coordinates: ring});
  [["N", 0], ["O", 90], ["S", 180], ["W", 270]].forEach(([l, b]) => add("lbl", {type: "Point", coordinates: A.destination(s.lat, s.lng, b, R * 1.09)}, {label: l, size: 13}));

  const now = A.zonedTime(S.date, S.min, tz);
  if (S.show.sun){
    const t = A.sunTimes(s.lat, s.lng, S.date, tz);
    const ray = (b, color, label) => {
      add("ray", {type: "LineString", coordinates: [[s.lng, s.lat], A.destination(s.lat, s.lng, b, R)]}, {color, w: 2.5});
      add("lbl", {type: "Point", coordinates: A.destination(s.lat, s.lng, b, R * 1.22)}, {label, size: 12});
    };
    if (t.sunriseBearing != null) ray(t.sunriseBearing, "#FFB020", "Aufgang " + A.fmtTime(t.sunrise, tz));
    if (t.sunsetBearing != null) ray(t.sunsetBearing, "#FF6B3D", "Untergang " + A.fmtTime(t.sunset, tz));
  }
  for (const key of ["core", "moon", "sun"]){
    if (!S.show[key]) continue;
    const B = BODY[key], pos = POS[key];
    // Sonne: Bahn des gewählten Tages. Mond und Milchstraße: zwölf Stunden vor und nach der gewählten Zeit (Nacht über Mitternacht)
    const t0 = key === "sun" ? A.zonedTime(S.date, 0, tz) : new Date(now.getTime() - 12 * 36e5);
    const t1 = key === "sun" ? A.zonedTime(S.date, 1439, tz) : new Date(now.getTime() + 12 * 36e5);
    for (const seg of A.skyTrack(pos, s.lat, s.lng, t0, t1, 6)){
      if (seg.length > 1) add("path", {type: "LineString", coordinates: seg.map(p => at(p.b, p.alt))}, {color: B.color});
    }
    const p = pos(now, s.lat, s.lng);
    if (p.alt >= 0){
      const xy = at(p.b, p.alt);
      const col = key === "sun" && p.alt < A.GOLD_HIGH ? B.low : B.color;
      add("dir", {type: "LineString", coordinates: [[s.lng, s.lat], xy]}, {color: col});
      if (key === "sun") add("glow", {type: "Point", coordinates: xy}, {color: col});
      add("body", {type: "Point", coordinates: xy}, {color: col, stroke: B.stroke, r: key === "sun" ? 11 : key === "moon" ? 9 : 8, o: 1});
    } else if (key === "sun" && p.alt > -18){
      // Sonne knapp unter dem Horizont: blasser Kreis am Rand zeigt, wo der Himmel noch hell ist
      add("body", {type: "Point", coordinates: at(p.b, 0)}, {color: B.low, stroke: B.stroke, r: 7, o: 0.45});
    }
  }
  src.setData({type: "FeatureCollection", features: F.filter(f => f.properties.kind !== "lbl")});
  map.getSource("sky-lbl")?.setData({type: "FeatureCollection", features: F.filter(f => f.properties.kind === "lbl")});
}

function applySatToStyle(){
  if (!map?.getLayer("sat")) return;
  const v = S.sat ? "visible" : "none";
  for (const id of ["sat", "sat-roads", "sat-bld"]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
  for (const id of SAT_HIDE) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", S.sat ? "none" : "visible");
  // Horizont-Kreis: auf dem Luftbild weiß mit Schatten, auf der hellen Karte dunkelgrau
  if (map.getLayer("sky-ring")){
    map.setPaintProperty("sky-ring", "line-color", S.sat ? "rgba(255,255,255,.9)" : "rgba(22,32,31,.55)");
    map.setPaintProperty("sky-ring-case", "line-opacity", S.sat ? 1 : 0);
  }
}
function setSat(on){
  S.sat = on;
  store_set("fotoloco-sat", on ? "1" : "0");
  $("#layerBtn").setAttribute("aria-pressed", on);
  $("#layerLbl").textContent = on ? "Karte" : "Satellit";
  applySatToStyle();
}
$("#layerBtn").onclick = () => setSat(!S.sat);
setSat(S.sat);

/* ---------- Vollbild ---------- */
const fsBtn = $("#fsBtn");
if (document.fullscreenEnabled && !isStandalone()){
  fsBtn.hidden = false;
  fsBtn.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({navigationUI: "hide"}).catch(() => toast("Vollbild ist hier nicht möglich."));
  document.addEventListener("fullscreenchange", () => fsBtn.setAttribute("aria-pressed", !!document.fullscreenElement));
}

/* ---------- Standort ---------- */
let meMarker = null;
$("#locBtn").onclick = () => {
  if (!navigator.geolocation){ toast("Dein Browser kann den Standort nicht bestimmen."); return; }
  toast("Suche deinen Standort …");
  navigator.geolocation.getCurrentPosition(p => {
    S.me = {lat: p.coords.latitude, lng: p.coords.longitude};
    $("#toast").hidden = true;
    if (!map) return;
    if (!meMarker){ const el = document.createElement("div"); el.className = "me"; meMarker = new maplibregl.Marker({element: el}); }
    meMarker.setLngLat([S.me.lng, S.me.lat]).addTo(map);
    map.flyTo({center: [S.me.lng, S.me.lat], zoom: Math.max(map.getZoom(), 14), padding: mapPadding()});
  }, err => {
    toast(err.code === 1 ? "Standort ist nicht erlaubt. Du kannst ihn in den Einstellungen deines Browsers freigeben." : "Standort konnte gerade nicht bestimmt werden.");
  }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 60000});
};

/* ---------- Ansichten ---------- */
function confirmDiscard(){
  if (S.mode === "form" && S.dirty) return confirm("Deine Eingaben für diesen Spot sind noch nicht gespeichert. Verwerfen?");
  return true;
}
function setModeAttr(){ document.body.dataset.mode = S.pick ? "pick" : S.mode; }
function render(){
  if (S.mode === "spot" && !getSpot(S.sel)) S.mode = "browse";
  if (S.mode === "form" && !S.draft) S.mode = "browse";
  setModeAttr();
  if (S.mode === "form"){ renderForm(); sheet.hidden = false; }
  else if (S.menu){ renderMenu(); sheet.hidden = false; }
  else sheet.hidden = true;
  if (S.mode === "spot") renderSpotDock(getSpot(S.sel));
  else if (S.mode === "browse") renderBrowseDock();
  document.documentElement.style.setProperty("--dock-h", (S.mode === "form" || S.pick ? 0 : dock.offsetHeight) + "px");
}
const pinThumb = {};
function pinMini(s){
  const key = s.cat + (s.priv ? "-p" : "");
  if (!pinThumb[key]){ const c = drawPin(s.cat, s.priv, tok("--cat-" + s.cat), 2, true); pinThumb[key] = c.toDataURL(); }
  return `<span class="pinmini"><img src="${pinThumb[key]}" alt=""></span>`;
}
function fmtKm(km){ return km < 1 ? Math.round(km * 1000) + " m" : km < 10 ? fmtNum(km) + " km" : Math.round(km) + " km"; }

/* ----- Übersicht: Spots im Kartenausschnitt zum seitlichen Wischen ----- */
function renderBrowseDock(){
  const tip = isIOS && !isStandalone() && store_get("fotoloco-tip-ios") !== "1";
  dock.innerHTML = `
    <div class="dock-head"><div class="t"><b id="browseTitle">Spots hier</b><small id="browseSub">Tippe auf einen Spot für Licht, Sonne und Mond</small></div></div>
    ${tip ? `<div class="tip"><p><b>Tipp für Vollbild:</b> Tippe in Safari auf <b>Teilen</b> und dann <b>Zum Home-Bildschirm</b>. Dann startet FotoLoco wie eine App, ohne Browserleiste.</p><button type="button" id="tipX" aria-label="Tipp schließen">✕</button></div>` : ""}
    <div id="browseList"></div>`;
  $("#tipX") && ($("#tipX").onclick = () => { store_set("fotoloco-tip-ios", "1"); renderBrowseDock(); });
  renderBrowseList();
}
function renderBrowseList(){
  const box = $("#browseList"); if (!box) return;
  const center = map ? map.getCenter() : {lat: 50.5, lng: 10.5};
  const b = map?.getBounds();
  let list = visibleSpots();
  if (b) list = list.filter(s => b.contains([s.lng, s.lat]));
  list = list.map(s => ({s, d: A.distanceKm({lat: center.lat, lng: center.lng}, s)})).sort((x, y) => x.d - y.d);
  $("#browseTitle").textContent = list.length ? `${list.length} ${list.length === 1 ? "Spot" : "Spots"} hier` : "Spots hier";
  if (!list.length){
    box.innerHTML = `<p class="emptytxt">${S.spots.length ? "In diesem Kartenausschnitt gibt es noch keine Spots" + (S.filter.size ? " in den gewählten Kategorien" : "") + ". Zoom heraus oder trag selbst einen ein." : "Noch keine Spots. Trag deinen ersten Lieblingsort ein, zum Beispiel ein Parkdeck mit Blick über die Stadt."}</p>`;
    return;
  }
  const ref = S.me;
  box.innerHTML = `<div class="spotcards">${list.slice(0, 40).map(({s}) => `<button type="button" class="spotcard" data-id="${esc(s.id)}">${pinMini(s)}<span class="t"><b>${esc(s.name)}</b><small>${esc(CATS[s.cat])}${s.priv ? " · privat" : ""}${ref ? " · " + fmtKm(A.distanceKm(ref, s)) : ""}</small></span></button>`).join("")}</div>`;
  box.querySelectorAll(".spotcard").forEach(btn => btn.onclick = () => selectSpot(btn.dataset.id, true));
}

/* ----- Spot: Kopf, Themen-Knöpfe und aufklappbare Karten ----- */
const TOPICS = [
  ["licht", "Sonne & Mond"], ["zeiten", "Lichtzeiten"], ["wetter", "Wetter"], ["nacht", "Milchstraße"],
  ["info", "Spot-Info"], ["anfahrt", "Anfahrt"], ["shooting", "Models & Andrang"], ["recht", "Risiko & Recht"],
  ["medien", "Medien"], ["community", "Community"]
];
function topicEmpty(s, k){
  return {info: !s.desc && !s.bestTimes.length, anfahrt: !s.parking, shooting: !s.changing && !s.crowd,
    recht: !s.risk && !s.legal && !s.drone, medien: !s.videos.length, community: true}[k] || false;
}
function lvl(n, max, c){ let h = `<span class="lvl" style="--c:${c}">`; for (let i = 1; i <= max; i++) h += `<b class="${i <= n ? "on" : ""}"></b>`; return h + "</span>"; }
const riskColor = r => r === "hoch" ? "var(--bad)" : r === "mittel" ? "var(--warn)" : "var(--ok)";
const NA = '<span class="muted">Noch keine Angabe</span>';
const PARKDECK_HINT = "Parkhäuser und Parkdecks sind fast immer Privatgelände: Der Betreiber hat das Hausrecht, auch wenn die Stadt ihn betreibt. Kurze Fotos für dich werden meist geduldet. Für Shootings mit Models, Stativ und Licht oder für kommerzielle Aufnahmen frag vorher beim Betreiber. Drohnenflüge brauchen dort fast immer seine Zustimmung.";

function ensureTime(s, tz){
  if (!S.date) S.date = A.dateInTz(new Date(), tz);
  if (S.min == null){ const t = A.sunTimes(s.lat, s.lng, S.date, tz).sunset; S.min = t instanceof Date && !isNaN(t) ? A.minutesOfDay(t, tz) : 20 * 60; }
}
function renderSpotDock(s){
  const tz = A.tzFor(s.lat, s.lng);
  ensureTime(s, tz);
  const own = !s.shared;
  const sub = [CATS[s.cat], s.priv ? "🔒 privat" : "", s.example ? "Beispiel" : "", s.shared ? "geteilt" : ""].filter(Boolean).join(" · ");
  dock.innerHTML = `
    <div class="dock-head" id="dockHead">
      ${pinMini(s)}
      <div class="t"><b>${esc(s.name)}</b><small>${esc(sub)}</small></div>
      <a class="ib" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}" title="Route planen" aria-label="Route planen">${ICON.route}</a>
      <button class="ib" id="shareBtn" type="button" title="Teilen" aria-label="Teilen">${ICON.share}</button>
      ${own ? `<button class="ib" id="editBtn" type="button" title="Bearbeiten" aria-label="Bearbeiten">${ICON.edit}</button>` : `<button class="ib primary" id="adoptBtn" type="button" title="In meine Spots übernehmen" aria-label="In meine Spots übernehmen">${ICON.plus}</button>`}
      <button class="ib" id="openBtn" type="button" aria-label="${S.open ? "Zuklappen" : "Aufklappen"}" title="${S.open ? "Zuklappen" : "Aufklappen"}">${S.open ? ICON.down : ICON.up}</button>
      <button class="ib" id="close" type="button" title="Schließen" aria-label="Spot schließen">${ICON.close}</button>
    </div>
    <nav class="topics" id="topics" role="tablist" aria-label="Themen">
      ${TOPICS.map(([k, l]) => `<button type="button" role="tab" class="topic${topicEmpty(s, k) ? " empty" : ""}" data-k="${k}" aria-selected="${S.open && S.topic === k}">${l}</button>`).join("")}
    </nav>
    <div class="cards" id="cards" ${S.open ? "" : "hidden"}>
      ${TOPICS.map(([k]) => `<article class="card" data-k="${k}" role="tabpanel">${cardHTML(s, tz, k)}</article>`).join("")}
    </div>`;
  $("#close").onclick = closeSpot;
  $("#shareBtn").onclick = () => shareSpot(s);
  $("#editBtn") && ($("#editBtn").onclick = () => openForm(s));
  $("#adoptBtn") && ($("#adoptBtn").onclick = () => adoptShared(s));
  $("#openBtn").onclick = () => setOpen(!S.open);
  dock.querySelectorAll(".topic").forEach(b => b.onclick = () => {
    if (S.open && S.topic === b.dataset.k) setOpen(false);
    else { S.topic = b.dataset.k; setOpen(true); }
  });
  initHeadSwipe();
  wireLight(s, tz);
  wireMedia(s);
  const cards = $("#cards");
  cards.addEventListener("scroll", debounce(() => {
    if (!S.open) return;
    const i = Math.round(cards.scrollLeft / cards.clientWidth), k = TOPICS[i]?.[0];
    if (k && k !== S.topic){ S.topic = k; markTopic(); }
  }, 90), {passive: true});
  if (S.open) requestAnimationFrame(() => { scrollToTopic(false); markTopic(); });
}
function cardHTML(s, tz, k){
  switch (k){
    case "licht": return lightHTML(s, tz);
    case "zeiten": return timesHTML(s, tz);
    case "wetter": return `<h3>Wolken zur Fotozeit</h3><div id="wx"><p class="muted small">Lade Vorhersage …</p></div>`;
    case "nacht": return nightHTML(s, tz);
    case "info": return `
      ${s.desc ? `<p style="white-space:pre-line">${esc(s.desc)}</p>` : `<p class="muted">Noch keine Beschreibung${s.shared ? "" : " – ergänze sie über „Bearbeiten“"}.</p>`}
      <dl class="facts"><dt>Beste Zeit</dt><dd>${s.bestTimes.length ? esc(s.bestTimes.join(", ")) : NA}</dd>
      <dt>Koordinaten</dt><dd class="mono">${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}</dd></dl>`;
    case "anfahrt": return `<h3>Anfahrt & Parken</h3><p style="white-space:pre-line">${s.parking ? esc(s.parking) : NA}</p>
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}">${ICON.route.replace("<svg", '<svg width="18" height="18"')} Route planen</a>`;
    case "shooting": return `<dl class="facts">
      <dt>Umziehen</dt><dd>${s.changing ? esc(CHANGING[s.changing]) : NA}</dd>
      <dt>Andrang</dt><dd>${s.crowd ? lvl(s.crowd, 5, "var(--warn)") + esc(CROWD[s.crowd]) : NA}</dd></dl>`;
    case "recht": return `<dl class="facts">
      <dt>Risiko</dt><dd>${s.risk ? lvl({niedrig: 1, mittel: 2, hoch: 3}[s.risk], 3, riskColor(s.risk)) + esc(RISK[s.risk]) : NA}</dd>
      <dt>Rechtliches</dt><dd>${s.legal ? esc(s.legal) : NA}</dd>
      <dt>Drohne</dt><dd>${s.drone ? esc(DRONE[s.drone]) : NA}</dd></dl>
      ${s.cat === "parkdeck" ? `<div class="note">${PARKDECK_HINT}</div>` : ""}
      <p class="muted small">Angaben stammen von Nutzern und sind keine Rechtsberatung. Drohnenzonen bitte immer in der offiziellen Karte prüfen, in Deutschland unter <a href="https://www.dipul.de" target="_blank" rel="noopener">dipul.de</a>.</p>`;
    case "medien": return `<h3>Videos</h3>
      ${s.videos.length ? '<ul class="links">' + s.videos.map(u => `<li><a href="${esc(u)}" target="_blank" rel="noopener">▶ ${esc(u.replace(/^https:\/\/(www\.)?/, ""))}</a></li>`).join("") + "</ul>" : '<p class="muted">Noch keine Videos.</p>'}
      ${s.shared ? "" : `<div class="row"><input type="url" id="ytIn" placeholder="YouTube-Link einfügen" style="flex:1;min-width:0"><button class="btn" id="ytAdd" type="button">Hinzufügen</button></div><p class="muted small" id="ytMsg" hidden></p>`}
      <h3>Fotos</h3><p class="muted small">Fotos hochladen kommt mit der gemeinsamen Datenbank.</p>`;
    case "community": return `<p class="muted">Bewertungen und Kommentare kommen mit der gemeinsamen Datenbank. Dann kannst du Spots nach Motiv, Licht, Ruhe, Erreichbarkeit und Sicherheit bewerten und Tipps mit anderen teilen.</p>`;
  }
  return "";
}
function setOpen(open){
  S.open = open;
  const cards = $("#cards"); if (!cards) return;
  cards.hidden = !open;
  const ob = $("#openBtn");
  if (ob){ ob.innerHTML = open ? ICON.down : ICON.up; ob.setAttribute("aria-label", open ? "Zuklappen" : "Aufklappen"); ob.title = ob.getAttribute("aria-label"); }
  if (open){ scrollToTopic(false); requestAnimationFrame(drawArc); }
  markTopic();
}
function scrollToTopic(smooth){
  const cards = $("#cards"); if (!cards) return;
  const i = Math.max(0, TOPICS.findIndex(t => t[0] === S.topic));
  cards.scrollTo({left: i * cards.clientWidth, behavior: smooth ? "smooth" : "instant"});
}
function markTopic(){
  const box = $("#topics"); if (!box) return;
  let sel = null;
  box.querySelectorAll(".topic").forEach(b => { const on = S.open && b.dataset.k === S.topic; b.setAttribute("aria-selected", on); if (on) sel = b; });
  if (sel) box.scrollTo({left: sel.offsetLeft - (box.clientWidth - sel.offsetWidth) / 2, behavior: "smooth"});
  // Höhe passt sich der aktuellen Karte an
  const cards = $("#cards"), card = cards && !cards.hidden && cards.querySelector(`.card[data-k="${S.topic}"]`);
  if (card) cards.style.height = Math.min(card.scrollHeight, parseFloat(getComputedStyle(card).maxHeight) || 9999) + "px";
  if (S.open && S.topic === "wetter") loadWeather();
  if (S.open && S.topic === "licht") drawArc();
}
// Am Kopf nach oben/unten wischen klappt die Karten auf und zu
function initHeadSwipe(){
  const h = $("#dockHead"); if (!h) return;
  let y0 = null;
  h.addEventListener("pointerdown", e => { if (!e.target.closest("button,a")) y0 = e.clientY; });
  h.addEventListener("pointerup", e => {
    if (y0 === null) return;
    const dy = e.clientY - y0; y0 = null;
    if (dy < -25) setOpen(true); else if (dy > 25) setOpen(false); else if (Math.abs(dy) < 6) setOpen(!S.open);
  });
  h.addEventListener("pointercancel", () => y0 = null);
}

/* ----- Licht-Karte: Datum, Sonne/Mond/Milchstraße, Bogengrafik ----- */
const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], MO = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
function fmtDate(d){ const [y, m, dd] = d.split("-").map(Number); return WD[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()] + ", " + dd + ". " + MO[m - 1]; }
function lightHTML(s, tz){
  const today = A.dateInTz(new Date(), tz);
  const rel = S.date === today ? "Heute" : S.date === A.addDays(today, 1) ? "Morgen" : fmtDate(S.date);
  return `
    <div class="ctl">
      <button class="ib" type="button" id="dPrev" aria-label="Einen Tag zurück">${ICON.prev}</button>
      <label class="datepick" title="Datum wählen"><span>${rel === "Heute" || rel === "Morgen" ? rel + ", " + fmtDate(S.date).split(", ")[1] : rel}</span><input type="date" id="date" value="${S.date}" aria-label="Datum vor Ort"></label>
      <button class="ib" type="button" id="dNext" aria-label="Einen Tag weiter">${ICON.next}</button>
      <span class="grow"></span>
      ${["sun", "moon", "core"].map(k => `<button type="button" class="tog" data-b="${k}" aria-pressed="${S.show[k]}" title="${BODY[k].label} zeigen" aria-label="${BODY[k].label} zeigen" style="--c:${BODY[k].color}">${BODY_ICON[k]}</button>`).join("")}
    </div>
    <div>
      <canvas class="arc" id="arc" tabindex="0" aria-label="Höhe von Sonne, Mond und Milchstraße über den Tag. Tippen oder ziehen wählt die Uhrzeit, Pfeiltasten verschieben sie."></canvas>
      <div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24 Uhr</span></div>
    </div>
    <div class="ro"><div id="ro"></div><button type="button" class="chip" id="nowBtn">Jetzt</button></div>`;
}
function timesHTML(s, tz){
  const t = A.sunTimes(s.lat, s.lng, S.date, tz), f = d => A.fmtTime(d, tz), range = r => f(r[0]) + "–" + f(r[1]);
  const devOff = -new Date().getTimezoneOffset(), spotOff = A.tzOffset(new Date(), tz), diff = (spotOff - devOff) / 60, offH = spotOff / 60;
  const tzNote = diff ? ` · ${fmtNum(Math.abs(diff), Number.isInteger(diff) ? 0 : 1)} Std. ${diff > 0 ? "später" : "früher"} als bei dir` : "";
  const ok = d => d instanceof Date && !isNaN(d);
  const tc = (label, col, v, sub, at) => `<button type="button" class="tcard" style="--c:var(${col})" ${ok(at) ? `data-min="${A.minutesOfDay(at, tz)}"` : "disabled"}><span class="k"><i></i>${label}</span><span class="v">${v}</span>${sub ? `<span class="s">${sub}</span>` : ""}</button>`;
  return `<h3>${esc(fmtDate(S.date))}</h3>
    <div class="times">
      ${tc("Blaue Stunde morgens", "--blue", range(t.blueMorning), "", t.blueMorning[0])}
      ${tc("Sonnenaufgang", "--gold", f(t.sunrise), A.fmtBearing(t.sunriseBearing), t.sunrise)}
      ${tc("Goldene Stunde morgens", "--gold", range(t.goldMorning), "", t.goldMorning[0])}
      ${tc("Goldene Stunde abends", "--gold", range(t.goldEvening), "", t.goldEvening[0])}
      ${tc("Sonnenuntergang", "--sunset", f(t.sunset), A.fmtBearing(t.sunsetBearing), t.sunset)}
      ${tc("Blaue Stunde abends", "--blue", range(t.blueEvening), "", t.blueEvening[0])}
    </div>
    <p class="muted small">Tippe auf eine Zeit, um sie auf der Karte zu sehen.</p>
    <p class="tzline">Ortszeit am Spot (UTC${offH >= 0 ? "+" : "−"}${fmtNum(Math.abs(offH), Number.isInteger(offH) ? 0 : 1)})${tzNote}</p>`;
}
function nightHTML(s, tz){
  const n = A.nightInfo(s.lat, s.lng, S.date, tz), f = d => A.fmtTime(d, tz);
  let mw;
  if (!n.dark) mw = "In dieser Nacht wird es nicht richtig dunkel. Die Milchstraße ist kaum zu sehen.";
  else if (!n.win) mw = "Das Zentrum der Milchstraße steht in dieser Nacht nicht über dem Horizont, solange es dunkel ist. In Mitteleuropa ist es etwa von März bis September zu sehen.";
  else mw = `Sichtbar von <b class="mono">${f(n.win.from)}</b> bis <b class="mono">${f(n.win.to)}</b>. Am höchsten um <b class="mono">${f(n.best.t)}</b>: ${Math.round(n.best.alt)}° über dem Horizont in Richtung <b class="mono">${A.fmtBearing(n.best.b)}</b>.`;
  const moonTxt = `Mond ${Math.round(n.moonFrac * 100)} % beleuchtet · Aufgang ${f(n.moonRise)} · Untergang ${f(n.moonSet)}` +
    (n.win ? (n.moonDisturbs ? ". <b>Der helle Mond stört</b> im Milchstraßen-Fenster." : ". Der Mond stört kaum.") : "");
  return `<h3>Nacht vom ${esc(fmtDate(S.date))}</h3><p>${mw}</p><p class="muted small">${moonTxt}</p>
    ${n.best ? `<button class="btn" type="button" id="mwBtn" data-min="${A.minutesOfDay(n.best.t, tz)}" data-date="${A.dateInTz(n.best.t, tz)}">Auf der Karte zeigen (${f(n.best.t)})</button>` : ""}`;
}
let arcData = null;
function wireLight(s, tz){
  const go = d => setDate(d);
  $("#dPrev").onclick = () => go(A.addDays(S.date, -1));
  $("#dNext").onclick = () => go(A.addDays(S.date, 1));
  $("#date").onchange = e => e.target.value && go(e.target.value);
  dock.querySelectorAll(".tog").forEach(b => b.onclick = () => {
    const k = b.dataset.b; S.show[k] = !S.show[k];
    b.setAttribute("aria-pressed", S.show[k]); store_set("fotoloco-show", JSON.stringify(S.show));
    drawArc(); updateRO(); drawSky();
  });
  const setMin = m => { S.min = Math.max(0, Math.min(1439, m)); updateTime(); };
  $("#nowBtn").onclick = () => { const now = new Date(), d = A.dateInTz(now, tz); S.min = A.minutesOfDay(now, tz); if (d !== S.date) setDate(d); else updateTime(); };
  // Lichtzeiten antippen: springt zu dieser Uhrzeit in „Sonne & Mond“
  dock.querySelectorAll(".tcard[data-min]").forEach(b => b.onclick = () => { S.topic = "licht"; setMin(+b.dataset.min); scrollToTopic(true); markTopic(); });
  $("#mwBtn") && ($("#mwBtn").onclick = e => {
    S.show.core = true; store_set("fotoloco-show", JSON.stringify(S.show));
    S.min = +e.target.dataset.min; S.topic = "licht";
    if (e.target.dataset.date !== S.date) setDate(e.target.dataset.date); else { render(); drawSky(); }
  });
  // Bogengrafik vorbereiten: Höhen über den Tag in 5-Minuten-Schritten
  const start = A.zonedTime(S.date, 0, tz).getTime();
  arcData = {tz, s, sun: [], moon: [], core: [], profile: A.dayProfile(s.lat, s.lng, S.date, tz)};
  for (let i = 0; i <= 288; i++){
    const d = new Date(start + i * 5 * 6e4);
    arcData.sun.push(A.sunPos(d, s.lat, s.lng).alt);
    arcData.moon.push(A.moonPos(d, s.lat, s.lng).alt);
    arcData.core.push(A.corePos(d, s.lat, s.lng).alt);
  }
  const c = $("#arc");
  const fromPointer = e => { const r = c.getBoundingClientRect(); setMin(Math.round(((e.clientX - r.left) / r.width) * 1440 / 5) * 5); };
  let down = false;
  c.addEventListener("pointerdown", e => { down = true; c.setPointerCapture(e.pointerId); fromPointer(e); });
  c.addEventListener("pointermove", e => down && fromPointer(e));
  c.addEventListener("pointerup", () => down = false);
  c.addEventListener("pointercancel", () => down = false);
  c.addEventListener("keydown", e => {
    const st = e.shiftKey ? 60 : 5;
    if (e.key === "ArrowLeft"){ e.preventDefault(); setMin(S.min - st); }
    if (e.key === "ArrowRight"){ e.preventDefault(); setMin(S.min + st); }
  });
  updateRO();
  requestAnimationFrame(drawArc);
}
function updateTime(){ drawArc(); updateRO(); updateWeatherNow(); drawSky(); }
function setDate(d){
  S.date = d; S.wx = null;
  render(); drawSky();
}
function updateRO(){
  const r = $("#ro"), s = getSpot(S.sel); if (!r || !s) return;
  const tz = A.tzFor(s.lat, s.lng), now = A.zonedTime(S.date, S.min, tz);
  const sun = A.sunPos(now, s.lat, s.lng);
  const parts = [];
  for (const k of ["sun", "moon", "core"]){
    if (!S.show[k]) continue;
    const p = POS[k](now, s.lat, s.lng);
    const where = p.alt >= 0 ? Math.round(p.alt) + "° · " + A.compass(p.b) + " " + Math.round(p.b) + "°"
      : k === "sun" && p.alt > -1 ? "am Horizont · " + A.compass(p.b) : "unter Horizont";
    const extra = k === "moon" ? ` (${Math.round(SunCalc.getMoonIllumination(now).fraction * 100)} %)` : "";
    parts.push(`<span style="--c:${BODY[k].color}" title="${BODY[k].label}"><i></i>${where}${extra}</span>`);
  }
  const shadow = sun.alt > 1 ? `<span class="muted"> · Schatten ${fmtNum(1 / Math.tan(sun.alt * Math.PI / 180))}×</span>` : "";
  r.innerHTML = `<div class="l1"><b>${A.fmtTime(now, tz)}</b> ${A.PHASE_LABEL[A.phase(sun.alt)]}${shadow}</div><div class="l2">${parts.join("")}</div>`;
}
function drawArc(){
  const c = $("#arc"); if (!c || !arcData || !c.clientWidth) return;
  const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)){ c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const hy = Math.round(H * 0.72), X = i => i / 288 * W;
  const Y = alt => alt >= 0 ? hy - alt / 90 * (hy - 8) : hy + Math.min(1, -alt / 30) * (H - hy - 4);
  // Hintergrund: Lichtphasen (Nacht, blaue Stunde, goldene Stunde, Tag)
  const cols = {night: tok("--night"), blue: tok("--blue"), gold: tok("--gold"), day: tok("--day")};
  arcData.profile.forEach((alt, i) => {
    const x0 = Math.round(X(i)), x1 = Math.round(X(i + 1));
    g.fillStyle = cols[A.phase(alt)];
    g.globalAlpha = 0.3; g.fillRect(x0, 0, x1 - x0, hy);
    g.globalAlpha = 1; g.fillRect(x0, hy - 5, x1 - x0, 5);
  });
  g.globalAlpha = 1;
  g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(0, hy, W, H - hy);
  g.strokeStyle = tok("--muted"); g.lineWidth = 1; g.beginPath(); g.moveTo(0, hy + .5); g.lineTo(W, hy + .5); g.stroke();
  const curve = (arr, color, dash) => {
    g.lineWidth = 2.5; g.strokeStyle = color; g.setLineDash(dash || []);
    for (const above of [false, true]){
      g.globalAlpha = above ? 1 : 0.35; g.lineWidth = above ? 2.5 : 1.5;
      g.beginPath(); let on = false;
      arr.forEach((a, i) => { const ok = above ? a >= 0 : a < 0; if (ok){ on ? g.lineTo(X(i), Y(a)) : g.moveTo(X(i), Y(a)); on = true; } else on = false; });
      g.stroke();
    }
    g.globalAlpha = 1; g.setLineDash([]);
  };
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const col = {sun: "#F0A000", moon: dark ? "#E8ECF7" : "#7C86A0", core: tok("--core")};
  if (S.show.core) curve(arcData.core, col.core, [5, 4]);
  if (S.show.moon) curve(arcData.moon, col.moon);
  if (S.show.sun) curve(arcData.sun, col.sun);
  // Gewählte Uhrzeit
  const i = S.min / 5, x = X(i);
  g.fillStyle = tok("--fg"); g.fillRect(x - 1, 0, 2, H);
  for (const k of ["core", "moon", "sun"]){
    if (!S.show[k]) continue;
    const a = arcData[k][Math.round(i)];
    if (a < -30) continue;
    g.beginPath(); g.arc(x, Y(a), k === "sun" ? 7 : 6, 0, 7);
    g.fillStyle = k === "sun" ? (a < A.GOLD_HIGH ? BODY.sun.low : BODY.sun.color) : BODY[k].color;
    g.globalAlpha = a >= 0 ? 1 : 0.5; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = BODY[k].stroke; g.stroke(); g.globalAlpha = 1;
  }
}

/* ---------- Wetter (Open-Meteo, kostenlos für nicht-kommerzielle Nutzung) ---------- */
const wxCache = new Map();
async function fetchWeather(s){
  const key = s.lat.toFixed(2) + "," + s.lng.toFixed(2) + "," + S.date;
  if (wxCache.has(key)) return wxCache.get(key);
  const p = (async () => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${s.lat.toFixed(3)}&longitude=${s.lng.toFixed(3)}&hourly=cloud_cover,cloud_cover_low,cloud_cover_high,precipitation_probability&timezone=GMT&start_date=${A.addDays(S.date, -1)}&end_date=${A.addDays(S.date, 1)}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("wx");
    const j = await r.json();
    return {t: j.hourly.time.map(x => Date.parse(x + ":00Z")), h: j.hourly};
  })();
  wxCache.set(key, p);
  p.catch(() => wxCache.delete(key));
  return p;
}
function wxAt(w, date){
  if (!(date instanceof Date) || isNaN(date)) return null;
  let best = -1, bd = Infinity;
  w.t.forEach((t, i) => { const d = Math.abs(t - date.getTime()); if (d < bd){ bd = d; best = i; } });
  if (best < 0 || bd > 90 * 60000) return null;
  const v = k => w.h[k]?.[best];
  return {all: v("cloud_cover"), low: v("cloud_cover_low"), high: v("cloud_cover_high"), rain: v("precipitation_probability")};
}
function wxCard(label, x){
  if (!x || x.all == null) return `<div class="tcard"><span class="k">${label}</span><span class="v">—</span></div>`;
  return `<div class="tcard"><span class="k">${label}</span><span class="v">☁ ${Math.round(x.all)} %</span><span class="s">tief ${Math.round(x.low ?? 0)} · hoch ${Math.round(x.high ?? 0)}${x.rain != null ? " · 🌧 " + Math.round(x.rain) + " %" : ""}</span></div>`;
}
function wxHint(x){
  if (!x || x.all == null) return "";
  if (x.low > 70) return "Viele tiefe Wolken: Die Sonne ist wahrscheinlich verdeckt.";
  if (x.high >= 25 && x.high <= 80 && x.low < 40) return "Hohe Wolken bei freiem Horizont: gute Chancen auf einen farbigen Himmel.";
  if (x.all < 15) return "Fast wolkenlos: klares Licht, aber wenig Farbe am Himmel.";
  return "";
}
async function loadWeather(){
  const box = $("#wx"), s = getSpot(S.sel); if (!box || !s || box.dataset.done === S.date) return;
  box.dataset.done = S.date;
  const tz = A.tzFor(s.lat, s.lng), t = A.sunTimes(s.lat, s.lng, S.date, tz);
  const today = A.dateInTz(new Date(), tz);
  const days = (Date.parse(S.date) - Date.parse(today)) / 864e5;
  if (days < 0 || days > 14){ box.innerHTML = `<p class="muted small">Eine Wettervorhersage gibt es nur für die nächsten zwei Wochen.</p>`; return; }
  const forDate = S.date, forId = s.id;
  try {
    const w = await fetchWeather(s);
    if (S.date !== forDate || S.sel !== forId || !$("#wx")) return;
    S.wx = w;
    const sr = wxAt(w, t.sunrise), ss = wxAt(w, t.sunset);
    $("#wx").innerHTML = `<div class="wx">${wxCard("Sonnenaufgang", sr)}<div id="wxNow"></div>${wxCard("Sonnenuntergang", ss)}</div>
      <p class="small" id="wxHint">${esc(wxHint(ss) || wxHint(sr))}</p>
      <p class="muted small">Vorhersage: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p>`;
    updateWeatherNow();
    markTopic();
  } catch {
    if ($("#wx")){ $("#wx").innerHTML = `<p class="muted small">Die Wettervorhersage ist gerade nicht erreichbar.</p>`; $("#wx").dataset.done = ""; }
  }
}
function updateWeatherNow(){
  const box = $("#wxNow"), s = getSpot(S.sel); if (!box || !S.wx || !s) return;
  const tz = A.tzFor(s.lat, s.lng), now = A.zonedTime(S.date, S.min, tz);
  box.outerHTML = `<div id="wxNow" style="display:contents">${wxCard(A.fmtTime(now, tz) + " Uhr", wxAt(S.wx, now))}</div>`;
}

function wireMedia(s){
  $("#ytAdd") && ($("#ytAdd").onclick = () => {
    const u = $("#ytIn").value.trim();
    if (!YT.test(u)){ const m = $("#ytMsg"); m.hidden = false; m.textContent = "Bitte einen Link von youtube.com oder youtu.be einfügen (beginnt mit https://)."; return; }
    try { store.put({...s, videos: [...s.videos, u], updatedAt: Date.now()}); toast("Video hinzugefügt."); }
    catch (e) { toast(e.message); }
  });
}

/* ---------- Spot öffnen und schließen ---------- */
function selectSpot(id, fly){
  if (!confirmDiscard()) return;
  const s = getSpot(id); if (!s) return;
  if (S.sel !== id){ S.min = null; S.wx = null; }
  S.sel = id; S.mode = "spot"; S.dirty = false; S.menu = false; S.draft = null;
  if (!S.date) S.date = A.dateInTz(new Date(), A.tzFor(s.lat, s.lng));
  history.replaceState(null, "", "#" + shareHash(s));
  drawSpots(); render();
  // erst nach dem Zeichnen fliegen, damit die Höhe des Docks bekannt ist
  requestAnimationFrame(() => {
    if (map && (fly || !map.getBounds().contains([s.lng, s.lat]))) map.flyTo({center: [s.lng, s.lat], zoom: Math.max(map.getZoom(), 14), duration: 800, padding: mapPadding()});
    else syncPadding();
    drawSky();
  });
}
function closeSpot(){
  S.sel = null; S.mode = "browse"; S.open = false;
  history.replaceState(null, "", location.pathname + location.search);
  drawSpots(); drawSky(); render();
  requestAnimationFrame(syncPadding);
}

/* ---------- Menü ---------- */
function renderMenu(){
  const fs = isStandalone() ? "<p>Du nutzt FotoLoco schon als App im Vollbild.</p>"
    : isIOS ? "<p>Auf dem iPhone geht Vollbild nur als App: Tippe in Safari auf <b>Teilen</b> (Quadrat mit Pfeil) und dann auf <b>Zum Home-Bildschirm</b>. Starte FotoLoco danach über das neue Symbol.</p>"
    : "<p>Tippe oben auf das Vollbild-Symbol. Oder installiere FotoLoco als App: im Browser-Menü (⋮) auf <b>App installieren</b> bzw. <b>Zum Startbildschirm hinzufügen</b>.</p>";
  panel.innerHTML = `
  <section class="sec">
    <div class="spread"><h2>FotoLoco</h2><button class="close" id="menuClose" type="button" aria-label="Menü schließen">✕</button></div>
  </section>
  <section class="sec"><h3>Vollbild</h3>${fs}</section>
  <section class="sec">
    <h3>So funktioniert FotoLoco</h3>
    <p>Tippe auf einen Spot. Unten erscheinen Themen wie <b>Sonne & Mond</b>, <b>Wetter</b> oder <b>Anfahrt</b>. Ein Tipp klappt das Thema auf, seitlich wischen wechselt zum nächsten.</p>
    <p>Auf der Karte siehst du dann einen <b>Kreis um den Spot: das ist der Horizont</b>. Je näher etwas zur Mitte rückt, desto höher steht es am Himmel.</p>
    <div class="legend">
      <span><i class="dot" style="--c:${BODY.sun.color}"></i>Sonne</span><span><i class="dot" style="--c:${BODY.moon.color}"></i>Mond</span><span><i class="dot" style="--c:${BODY.core.color}"></i>Milchstraße (Zentrum)</span>
      <span><i class="dots" style="--c:${BODY.sun.color}"></i>Bahn über den Tag</span><span style="--c:#FFB020"><i></i>Aufgang</span><span style="--c:#FF6B3D"><i></i>Untergang</span>
    </div>
    <p>In der Bogengrafik unter „Sonne & Mond“ ziehst du mit dem Finger die Uhrzeit. Sonne, Mond und Milchstraße wandern auf der Karte mit.</p>
  </section>
  <section class="sec">
    <div class="note">Testversion: Deine Spots werden nur in diesem Browser gespeichert. Mach ab und zu eine Sicherung.</div>
    <div class="foot">
      <button type="button" id="exportBtn">Sicherung herunterladen</button>
      <button type="button" id="importBtn">Sicherung laden</button>
      <input type="file" id="importIn" accept="application/json,.json" hidden>
      <a href="impressum.html">Impressum</a><a href="datenschutz.html">Datenschutz</a>
    </div>
  </section>`;
  $("#menuClose").onclick = () => { S.menu = false; render(); };
  $("#exportBtn").onclick = exportBackup;
  $("#importBtn").onclick = () => $("#importIn").click();
  $("#importIn").onchange = e => importBackup(e.target.files[0]);
}
$("#menuBtn").onclick = () => {
  if (S.mode === "form"){ if (!confirmDiscard()) return; S.draft = null; S.dirty = false; S.mode = S.sel && getSpot(S.sel) ? "spot" : "browse"; removePickMarker(); }
  S.menu = !S.menu; render();
};

/* ---------- Teilen ---------- */
const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
function shareHash(s){ return "spot=" + b64(JSON.stringify({n: s.name, c: s.cat, a: +s.lat.toFixed(5), o: +s.lng.toFixed(5)})); }
async function shareSpot(s){
  const url = location.origin + location.pathname + "#" + shareHash(s);
  try {
    if (navigator.share){ await navigator.share({title: s.name + " – FotoLoco", text: "Foto-Spot: " + s.name, url}); return; }
    await navigator.clipboard.writeText(url); toast("Link kopiert. Du kannst ihn jetzt z. B. per WhatsApp verschicken.");
  } catch (e) { if (e?.name !== "AbortError") prompt("Link zum Kopieren:", url); }
}
function readHash(){
  const m = location.hash.match(/^#spot=([\w-]+)$/); if (!m) return;
  try {
    const j = JSON.parse(unb64(m[1]));
    const found = S.spots.find(s => Math.abs(s.lat - j.a) < 1e-4 && Math.abs(s.lng - j.o) < 1e-4);
    if (found){ S.sel = found.id; S.mode = "spot"; return; }
    const s = cleanSpot("geteilt", {name: j.n, cat: j.c, lat: j.a, lng: j.o}, false);
    if (s){ s.shared = true; S.shared = s; S.sel = s.id; S.mode = "spot"; }
  } catch {}
}
function adoptShared(s){
  const copy = {...s, id: newId(), priv: true, shared: false, createdAt: Date.now(), updatedAt: Date.now()};
  delete copy.shared;
  try { store.put(copy); S.shared = null; S.sel = copy.id; toast("Als privater Spot gespeichert."); history.replaceState(null, "", "#" + shareHash(copy)); render(); }
  catch (e) { toast(e.message); }
}

/* ---------- Formular ---------- */
function openForm(spot, lngLat){
  if (spot) S.draft = {...spot, bestTimes: [...spot.bestTimes], _new: false};
  else S.draft = {id: newId(), name: "", cat: S.filter.size === 1 ? [...S.filter][0] : "aussicht", lat: lngLat.lat, lng: lngLat.lng, desc: "", bestTimes: [],
    parking: "", changing: "", crowd: 0, risk: "", legal: "", drone: "", videos: [], photos: [], priv: false, _new: true};
  S.mode = "form"; S.menu = false; S.dirty = !spot;
  render(); drawSky();
  panel.scrollTop = 0;
}
const CROWD_SHORT = ["–", "leer", "wenig", "mittel", "belebt", "voll"];
function renderForm(){
  const d = S.draft;
  const opts = (obj, cur) => `<option value="">Keine Angabe</option>` + Object.entries(obj).map(([k, v]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${esc(v)}</option>`).join("");
  panel.innerHTML = `
  <section class="sec">
    <div class="spread"><h2>${d._new ? "Neuer Spot" : "Spot bearbeiten"}</h2><button class="btn ghost" id="fCancel" type="button">Abbrechen</button></div>
    <div class="row small"><span class="mono muted">${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}</span><button class="btn" id="fRepick" type="button">Position ändern</button></div>
    <label class="f">Name <span class="req" aria-hidden="true">*</span><input type="text" id="fName" maxlength="120" required value="${esc(d.name)}" placeholder="z. B. Parkdeck Altmarkt, oberste Ebene"></label>
    <label class="f">Kategorie<select id="fCat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${d.cat === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
    <div class="f">Sichtbarkeit
      <div class="seg" role="group" aria-label="Sichtbarkeit"><button type="button" id="vPub" aria-pressed="${!d.priv}">Öffentlich</button><button type="button" id="vPriv" aria-pressed="${d.priv}">🔒 Privat</button></div>
      <small>${d.priv ? "Nur du siehst diesen Spot." : "Später sehen alle Nutzer diesen Spot und können ihn bewerten."}</small>
    </div>
    ${d.cat === "lostplace" && !d.priv ? '<div class="note warn">Lost Places liegen oft auf Privatgelände und werden schnell zerstört, wenn der Ort bekannt wird. Speichere sie besser privat.</div>' : ""}
    <label class="f">Beschreibung<textarea id="fDesc" maxlength="2000" placeholder="Was macht den Ort besonders? Welches Motiv, welche Perspektive?">${esc(d.desc)}</textarea></label>
  </section>
  <section class="sec">
    <h3>Beste Zeit</h3>
    <div class="wrapchips" id="fBest">${BEST.map(b => `<button type="button" class="chip" data-b="${esc(b)}" aria-pressed="${d.bestTimes.includes(b)}">${esc(b)}</button>`).join("")}</div>
  </section>
  <section class="sec">
    <h3>Vor Ort</h3>
    <label class="f">Anfahrt & Parken<textarea id="fPark" maxlength="1500" placeholder="Wo parken, wie lang ist der Fußweg, Kosten, ÖPNV …">${esc(d.parking)}</textarea></label>
    <label class="f">Umziehen für Models<select id="fChg">${opts(CHANGING, d.changing)}</select></label>
    <div class="f">Andrang<div class="seg" id="fCrowd" role="group" aria-label="Andrang">${CROWD_SHORT.map((l, i) => `<button type="button" data-v="${i}" aria-pressed="${d.crowd === i}" title="${esc(CROWD[i])}">${l}</button>`).join("")}</div><small id="fCrowdL">${esc(CROWD[d.crowd])}</small></div>
    <label class="f">Risiko<select id="fRisk">${opts(RISK, d.risk)}</select></label>
    ${d.cat === "parkdeck" ? `<div class="note">${PARKDECK_HINT}</div>` : ""}
    <label class="f">Rechtliches<textarea id="fLegal" maxlength="1500" placeholder="Privatgelände? Genehmigung nötig? Fotografieren erlaubt?">${esc(d.legal)}</textarea></label>
    <label class="f">Drohne<select id="fDrone">${opts(DRONE, d.drone)}</select></label>
  </section>
  <section class="sec">
    <p class="small" id="fMsg" role="alert" hidden></p>
    <div class="row"><button class="btn primary" id="fSave" type="button">Spot speichern</button>
    ${d._new ? "" : '<button class="btn danger" id="fDel" type="button">Löschen</button>'}</div>
  </section>`;
  const keep = () => {
    d.name = $("#fName").value; d.cat = $("#fCat").value; d.desc = $("#fDesc").value; d.parking = $("#fPark").value;
    d.changing = $("#fChg").value; d.risk = $("#fRisk").value; d.legal = $("#fLegal").value; d.drone = $("#fDrone").value;
  };
  panel.querySelectorAll("input,textarea,select").forEach(el => el.addEventListener("input", () => S.dirty = true));
  $("#fCancel").onclick = () => {
    if (!confirmDiscard()) return;
    S.dirty = false; S.draft = null; removePickMarker();
    if (!d._new && getSpot(d.id)){ S.mode = "spot"; S.sel = d.id; } else S.mode = "browse";
    render(); drawSky(); requestAnimationFrame(syncPadding);
  };
  $("#fRepick").onclick = () => { keep(); startPick(); };
  $("#vPub").onclick = () => { keep(); d.priv = false; S.dirty = true; renderForm(); };
  $("#vPriv").onclick = () => { keep(); d.priv = true; S.dirty = true; renderForm(); };
  $("#fCat").onchange = () => { keep(); renderForm(); };
  $("#fCrowd").querySelectorAll("button").forEach(b => b.onclick = () => {
    d.crowd = +b.dataset.v; S.dirty = true;
    $("#fCrowd").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    $("#fCrowdL").textContent = CROWD[d.crowd];
  });
  $("#fBest").querySelectorAll("button").forEach(b => b.onclick = () => {
    const v = b.dataset.b, i = d.bestTimes.indexOf(v);
    i >= 0 ? d.bestTimes.splice(i, 1) : d.bestTimes.push(v);
    b.setAttribute("aria-pressed", i < 0); S.dirty = true;
  });
  $("#fSave").onclick = () => { keep(); saveDraft(); };
  $("#fDel") && ($("#fDel").onclick = e => {
    if (e.target.dataset.confirm !== "1"){ e.target.dataset.confirm = "1"; e.target.textContent = "Wirklich löschen?"; return; }
    try { store.remove(d.id); S.dirty = false; S.draft = null; S.sel = null; S.mode = "browse"; toast("Spot gelöscht."); history.replaceState(null, "", location.pathname); render(); drawSky(); }
    catch (err) { showFormMsg(err.message); }
  });
}
function showFormMsg(t){ const m = $("#fMsg"); if (m){ m.hidden = false; m.textContent = t; } }
function saveDraft(){
  const d = S.draft;
  if (!d.name.trim()){ showFormMsg("Bitte gib dem Spot einen Namen."); $("#fName").focus(); return; }
  const rec = {...d, name: d.name.trim(), desc: d.desc.trim(), parking: d.parking.trim(), legal: d.legal.trim(),
    lat: +d.lat.toFixed(6), lng: +d.lng.toFixed(6), createdAt: d.createdAt || Date.now(), updatedAt: Date.now(), createdBy: "local"};
  delete rec._new;
  const clean = cleanSpot(rec.id, rec, rec.priv);
  if (!clean){ showFormMsg("Die Position ist ungültig. Bitte setze sie neu."); return; }
  try {
    S.dirty = false; S.draft = null; S.mode = "browse";
    store.put(clean);
    removePickMarker();
    toast(d._new ? "Spot gespeichert." : "Änderungen gespeichert.");
    S.sel = null; selectSpot(clean.id);
  } catch (e) { S.draft = d; S.mode = "form"; S.dirty = true; showFormMsg(e.message || "Speichern hat nicht geklappt."); }
}

/* ---------- Spot setzen ---------- */
let pickMarker = null;
function startPick(){
  S.pick = true; $("#pickbar").hidden = false;
  if (map) map.getCanvas().style.cursor = "crosshair";
  sheet.hidden = true; setModeAttr();
  document.documentElement.style.setProperty("--dock-h", "0px");
  syncPadding();
}
function endPick(){ S.pick = false; $("#pickbar").hidden = true; if (map) map.getCanvas().style.cursor = ""; setModeAttr(); }
function removePickMarker(){ pickMarker?.remove(); pickMarker = null; }
function placePick(ll){
  endPick();
  if (!pickMarker){
    const img = new Image(); img.src = drawPin(S.draft?.cat || "aussicht", false, tok("--accent"), 2, true).toDataURL(); img.width = 32;
    pickMarker = new maplibregl.Marker({element: img, anchor: "bottom", draggable: true});
    pickMarker.on("dragend", () => { if (S.draft){ const p = pickMarker.getLngLat(); S.draft.lat = p.lat; S.draft.lng = p.lng; S.dirty = true; renderForm(); } });
  }
  pickMarker.setLngLat(ll).addTo(map);
  if (S.mode === "form" && S.draft){ S.draft.lat = ll.lat; S.draft.lng = ll.lng; S.dirty = true; render(); }
  else openForm(null, ll);
}
$("#pickCancel").onclick = () => { endPick(); render(); requestAnimationFrame(syncPadding); };
$("#addBtn").onclick = () => {
  if (!confirmDiscard()) return;
  S.dirty = false; S.menu = false;
  if (!map){ toast("Ohne Karte kann kein Spot gesetzt werden."); return; }
  if (S.mode === "form"){ S.draft = null; S.mode = "browse"; render(); }
  removePickMarker(); startPick();
};

/* ---------- Filter ---------- */
function renderChips(){
  const box = $("#chips");
  box.innerHTML = Object.entries(CATS).map(([k, v]) => `<button type="button" class="chip" data-c="${k}" style="--c:var(--cat-${k})" aria-pressed="${S.filter.has(k)}"><span class="dot"></span>${esc(v)}</button>`).join("");
  box.querySelectorAll("button").forEach(b => b.onclick = () => {
    S.filter.has(b.dataset.c) ? S.filter.delete(b.dataset.c) : S.filter.add(b.dataset.c);
    renderChips(); drawSpots(); if (S.mode === "browse") renderBrowseList();
  });
}

/* ---------- Suche ---------- */
const q = $("#q"), results = $("#results");
let cities = [];
fetch("data/cities.json").then(r => r.json()).then(c => cities = c).catch(() => {});
const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
let lastQuery = "", remote = [];
function renderResults(){
  const t = norm(q.value.trim());
  if (t.length < 2){ results.hidden = true; return; }
  const spots = S.spots.filter(s => norm(s.name).includes(t)).slice(0, 4);
  const cs = [];
  for (const c of cities){ if (norm(c[0]).startsWith(t)){ cs.push(c); if (cs.length >= 4) break; } }
  let html = "";
  if (spots.length) html += "<h4>Spots</h4>" + spots.map(s => `<button type="button" data-spot="${esc(s.id)}"><span>${esc(s.name)}</span><small>${esc(CATS[s.cat])}</small></button>`).join("");
  if (cs.length) html += "<h4>Städte</h4>" + cs.map((c, i) => `<button type="button" data-city="${i}"><span>${esc(c[0])}</span><small>Stadt</small></button>`).join("");
  if (remote.length) html += "<h4>Orte & Adressen</h4>" + remote.map((r, i) => `<button type="button" data-r="${i}"><span>${esc(r.label)}</span><small>${esc(r.sub)}</small></button>`).join("");
  if (!html) html = `<div class="empty">${t.length >= 3 ? "Suche …" : "Weiter tippen …"}</div>`;
  results.innerHTML = html; results.hidden = false;
  results.querySelectorAll("[data-spot]").forEach(b => b.onclick = () => { closeSearch(); selectSpot(b.dataset.spot, true); });
  results.querySelectorAll("[data-city]").forEach(b => b.onclick = () => { const c = cs[+b.dataset.city]; closeSearch(); map?.flyTo({center: [c[2], c[1]], zoom: 12}); });
  results.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { const r = remote[+b.dataset.r]; closeSearch(); goTo(r); });
}
function goTo(r){
  if (!map) return;
  if (r.extent) map.fitBounds([[r.extent[0], r.extent[3]], [r.extent[2], r.extent[1]]], {maxZoom: 17, duration: 800});
  else map.flyTo({center: [r.lng, r.lat], zoom: 17});
}
function closeSearch(){ results.hidden = true; q.blur(); }
// Ortssuche über Photon (OpenStreetMap-Daten, komoot). Erst ab 3 Zeichen und mit Pause, um den Dienst zu schonen.
const PLACE_TYPES = {parking: "Parkplatz/Parkhaus", multi_storey: "Parkhaus", viewpoint: "Aussichtspunkt", peak: "Gipfel", city: "Stadt", town: "Stadt", village: "Dorf", street: "Straße", house: "Adresse"};
const searchRemote = debounce(async text => {
  if (text.length < 3) return;
  lastQuery = text;
  try {
    const c = map?.getCenter();
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=6&lang=de${c ? `&lat=${c.lat.toFixed(3)}&lon=${c.lng.toFixed(3)}` : ""}`);
    const j = await r.json();
    if (text !== lastQuery) return;
    remote = (j.features || []).map(f => {
      const p = f.properties || {};
      const label = [p.name, p.street && (p.street + (p.housenumber ? " " + p.housenumber : ""))].filter(Boolean).join(", ") || p.city || "Ort";
      const sub = PLACE_TYPES[p.osm_value] || [p.city, p.country].filter(Boolean).join(", ");
      return {label, sub, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], extent: p.extent};
    });
    renderResults();
  } catch { remote = []; renderResults(); }
}, 400);
q.addEventListener("input", () => { remote = []; renderResults(); searchRemote(q.value.trim()); });
q.addEventListener("focus", () => q.value.trim().length >= 2 && renderResults());
q.addEventListener("keydown", e => {
  if (e.key === "Escape") closeSearch();
  if (e.key === "Enter") results.querySelector("button")?.click();
});
document.addEventListener("pointerdown", e => { if (!e.target.closest(".search")) results.hidden = true; });

/* ---------- Sicherung ---------- */
function exportBackup(){
  const blob = new Blob([store.exportJSON()], {type: "application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "fotoloco-sicherung-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importBackup(file){
  if (!file) return;
  try { const n = store.importJSON(await file.text()); toast(n + " Spots geladen."); }
  catch (e) { toast(e.message || "Die Datei konnte nicht gelesen werden."); }
}

/* ---------- Start ---------- */
store.subscribe(() => {
  S.spots = store.all();
  drawSpots();
  if (S.mode !== "form") render();
  drawSky();
});
async function start(){
  if (store.isEmpty()){
    try { const ex = await fetch("data/beispiel-spots.json").then(r => r.json()); store.seed(ex); } catch {}
  }
  S.spots = store.all();
  readHash();
  renderChips();
  render();
  drawSpots(); drawSky();
  if (S.mode === "spot" && map){ const s = getSpot(S.sel); s && map.jumpTo({center: [s.lng, s.lat], zoom: 14, padding: mapPadding()}); }
}
window.addEventListener("resize", debounce(() => { syncPadding(); markTopic(); drawArc(); drawSky(); }, 150));
window.addEventListener("hashchange", () => { readHash(); render(); drawSpots(); drawSky(); });
window.addEventListener("beforeunload", e => { if (S.mode === "form" && S.dirty){ e.preventDefault(); e.returnValue = ""; } });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { render(); drawSky(); });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
if (/[?&]debug\b/.test(location.search)) window.FL = {map, S};
start();
