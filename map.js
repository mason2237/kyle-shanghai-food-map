import "./places.js";
import { center, bounds, mapStyle, featureCollection, foodLayers, stationLayers, metroLayerIds } from "./map-style.js";
import { locationSearch } from "./location-search.js";
import { installMarkerImages } from "./marker-images.js";

const places = window.KYLE_PLACES;
const placesById = new Map(places.map((place) => [place.id, place]));
const el = (id) => document.getElementById(id);
const search = el("search");
const district = el("district");
const price = el("price");
const radius = el("radius");
const cards = el("cards");
const directoryPanel = el("directory-panel");
const fitButton = el("fit");
const pickButton = el("pick-origin");
const metroButton = el("toggle-metro");
const locateButton = el("locate-origin");
const mobileRestaurantCount = el("mobile-restaurant-count");
const mobileRestaurantLabel = el("mobile-restaurant-label");
const tabs = [...document.querySelectorAll("[data-mode]")];
const originSearch = locationSearch(setOrigin);

let map;
let mapReady = false;
let mapWarning = "";
let metro = featureCollection();
let mode = "mapped";
let selected = null;
let popup;
let originMarker;
let visible = [];
let origin;
let picking = false;
let metroVisible = true;

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text != null) item.textContent = text;
  return item;
}

function link(label, href) {
  const item = node("a", "", label);
  item.href = href;
  item.target = "_blank";
  item.rel = "noopener";
  return item;
}

function videoUrl(place, time) {
  const url = new URL(`https://www.bilibili.com/video/${place.video}/`);
  if (Number.isFinite(time)) url.searchParams.set("t", time);
  return url.href;
}

function timecode(seconds) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function navigation(place) {
  return place.mapUrl || `https://uri.amap.com/search?keyword=${encodeURIComponent(place.name + " " + place.address)}&city=%E4%B8%8A%E6%B5%B7`;
}

function isCreatorPrice(item) {
  return item.source === "description" || item.source === "comment";
}

function priceTag(place) {
  const videoPrice = place.prices.find((item) => item.source === "video");
  const creatorPrice = place.prices.find(isCreatorPrice);
  const externalPrice = place.prices.find((item) => item.source === "external");
  if (videoPrice) return node("span", "tag-price", `¥${videoPrice.value} / ${videoPrice.unit}`);
  if (creatorPrice) return node("span", "tag-price external", `¥${creatorPrice.value} / ${creatorPrice.unit}`);
  if (externalPrice) return node("span", "tag-price external", "有参考价");
  return node("span", "tag-price unknown", "价格待核对");
}

function makeProof(place) {
  const proof = node("details", "proof");
  const list = node("ul");
  if (place.where && Number.isFinite(place.time)) {
    const entry = node("li", "", `${place.where} · `);
    entry.append(link(timecode(place.time), videoUrl(place, place.time)));
    list.append(entry);
  }
  for (const item of place.prices) {
    const entry = node("li", "", `${item.dish} ¥${item.value} / ${item.unit} · `);
    const label = item.source === "video" ? `视频 ${timecode(item.time)}` : item.label;
    entry.append(link(label, item.url || videoUrl(place, item.time)));
    list.append(entry);
  }
  for (const item of place.sources || []) {
    const entry = node("li");
    entry.append(link(item.label, item.url));
    list.append(entry);
  }
  if (!list.children.length) return null;
  proof.append(node("summary", "", "查看核对出处"), list);
  return proof;
}

function distanceMeters(start, end) {
  const radians = Math.PI / 180;
  const latitude = (end[1] - start[1]) * radians;
  const longitude = (end[0] - start[0]) * radians;
  const halfChord = Math.sin(latitude / 2) ** 2
    + Math.cos(start[1] * radians) * Math.cos(end[1] * radians) * Math.sin(longitude / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(halfChord)));
}

function distanceLabel(distance) {
  if (distance < 10) return "约 10 米内";
  if (distance < 1000) return `${Math.round(distance / 10) * 10} 米`;
  return `${(distance / 1000).toFixed(1)} 公里`;
}

function coordinatesOf(place) {
  const [lat, lng] = place.coords;
  return [lng, lat];
}

function makeCard({ place, distance }) {
  const card = node("article", "card");
  card.dataset.place = place.id;
  const meta = node("div", "card-meta");
  meta.append(node("span", "kind", place.cuisine), node("span", "", place.district || "区域待核对"));
  if (place.status) meta.append(node("span", "status", place.status));
  if (place.approximate) meta.append(node("span", "", "附近点位"));
  const heading = node("h2");
  if (place.coords && map) {
    const button = node("button", "place-name", place.name);
    button.type = "button";
    button.addEventListener("click", () => selectPlace(place, false));
    heading.append(button);
  } else {
    heading.textContent = place.name;
  }
  const title = node("div", "card-title");
  title.append(heading);
  if (Number.isFinite(distance)) {
    meta.append(priceTag(place));
    title.append(node("span", "distance", distanceLabel(distance)));
  } else {
    title.append(priceTag(place));
  }
  card.append(meta, title);
  if (place.address) card.append(node("p", "address", place.address));
  if (place.dishes) card.append(node("p", "dish", place.dishes));
  if (place.note) card.append(node("p", "note", place.note));
  const actions = node("div", "links");
  actions.append(link(Number.isFinite(place.time) ? `原片 ${timecode(place.time)}` : "查看原片", videoUrl(place, place.time)));
  if (place.address && place.status !== "旧址") actions.append(link("高德地图", navigation(place)));
  const date = node("time", "video-date", place.date);
  date.dateTime = place.date;
  actions.append(date);
  card.append(actions);
  const proof = makeProof(place);
  if (proof) card.append(proof);
  return card;
}

function makePopup(place) {
  const content = node("div");
  const address = place.approximate ? `${place.address} · 附近点位` : place.address;
  content.append(node("strong", "", place.name), node("p", "", address), priceTag(place));
  if (origin) content.append(node("span", "distance", distanceLabel(distanceMeters(origin.coordinates, coordinatesOf(place)))));
  const actions = node("div", "links");
  actions.append(link("原片", videoUrl(place, place.time)));
  if (place.status !== "旧址") actions.append(link("高德地图", navigation(place)));
  content.append(actions);
  return content;
}

function fitMap() {
  if (!map) return;
  map.resize();
  const matching = origin ? visible.slice(0, 5) : visible;
  const points = matching.filter(({ place }) => place.coords).map(({ place }) => coordinatesOf(place));
  if (origin) points.push(origin.coordinates);
  if (points.length < 2) {
    map.jumpTo({ center: points[0] || center, zoom: points.length ? 14.1 : 12.1 });
    return;
  }
  const area = new maplibregl.LngLatBounds();
  points.forEach((point) => area.extend(point));
  const narrow = map.getContainer().clientWidth < 530;
  const padding = { top: origin ? 122 : 86, right: narrow ? 37 : 63, bottom: 58, left: narrow ? 37 : 63 };
  map.fitBounds(area, { padding, maxZoom: origin ? 14.3 : 12.7, duration: 0 });
}

function focusOrigin() {
  if (!map || !origin) return;
  map.resize();
  map.jumpTo({ center: origin.coordinates, zoom: Math.max(14.25, Math.min(16, map.getZoom())) });
}

function selectPlace(place, fromMap) {
  if (!mapReady) return;
  clearSelection();
  selected = place.id;
  map.setFeatureState({ source: "restaurants", id: selected }, { selected: true });
  const card = [...cards.children].find((item) => item.dataset.place === selected);
  card?.classList.add("is-selected");
  if (fromMap) {
    if (card && cards.scrollHeight > cards.clientHeight) {
      cards.scrollTop += card.getBoundingClientRect().top - cards.getBoundingClientRect().top;
    }
  } else {
    document.dispatchEvent(new Event("map-restaurant-selected"));
    map.resize();
    map.easeTo({ center: coordinatesOf(place), zoom: Math.max(17.4, map.getZoom()), duration: 350 });
  }
  popup = new maplibregl.Popup({
    className: "map-food-popup", offset: { bottom: [0, -41], "bottom-left": [16, -32], "bottom-right": [-16, -32] },
    maxWidth: "265px", focusAfterOpen: false
  })
    .setLngLat(coordinatesOf(place))
    .setDOMContent(makePopup(place))
    .addTo(map);
}

function clearSelection() {
  if (mapReady && selected) map.removeFeatureState({ source: "restaurants", id: selected }, "selected");
  cards.querySelector(".is-selected")?.classList.remove("is-selected");
  popup?.remove();
  popup = null;
  selected = null;
}

function updateOriginMarker() {
  originMarker?.remove();
  originMarker = null;
  if (!origin) return;
  const marker = node("div", "map-origin-marker");
  marker.setAttribute("role", "img");
  marker.setAttribute("aria-label", `出发点 ${origin.name}`);
  const label = node("span", "map-origin-label");
  label.append(node("small", "", "出发点"), node("strong", "", origin.name));
  const pin = node("span", "map-origin-pin");
  pin.setAttribute("aria-hidden", "true");
  marker.append(label, pin);
  originMarker = new maplibregl.Marker({ element: marker, anchor: "bottom" }).setLngLat(origin.coordinates).addTo(map);
}

function layerData() {
  if (!mapReady) return;
  const features = visible.filter(({ place }) => place.coords).map(({ place }) => ({
    type: "Feature", id: place.id,
    properties: { id: place.id, closed: place.status === "旧址" },
    geometry: { type: "Point", coordinates: coordinatesOf(place) }
  }));
  map.getSource("restaurants").setData(featureCollection(features));
  const originFeatures = origin ? [{ type: "Feature", geometry: { type: "Point", coordinates: origin.coordinates }, properties: {} }] : [];
  map.getSource("origin").setData(featureCollection(originFeatures));
  updateOriginMarker();
}

function render(followMatches = false) {
  const keyword = search.value.trim().toLowerCase();
  const matching = places.filter((place) => {
    const names = [place.name, place.cuisine, place.title, place.address, place.district, place.dishes].join(" ").toLowerCase();
    const selectedSource = price.value;
    const priceMatch = !selectedSource || (selectedSource === "unknown"
      ? !place.prices.length
      : place.prices.some((item) => selectedSource === "creator" ? isCreatorPrice(item) : item.source === selectedSource));
    return names.includes(keyword) && (!district.value || place.district === district.value) && priceMatch;
  });
  const mapped = matching.filter((place) => place.coords);
  const pending = matching.filter((place) => !place.coords);
  if (!origin && followMatches && mapped.length && !pending.length) mode = "mapped";
  if (!origin && followMatches && pending.length && !mapped.length) mode = "pending";

  if (origin) {
    const maximumDistance = radius.value ? Number(radius.value) * 1000 : Infinity;
    visible = mapped
      .filter((place) => place.status !== "旧址")
      .map((place) => ({ place, distance: distanceMeters(origin.coordinates, coordinatesOf(place)) }))
      .filter(({ distance }) => distance <= maximumDistance)
      .sort((a, b) => a.distance - b.distance);
  } else {
    visible = (mode === "mapped" ? mapped : pending).map((place) => ({ place }));
  }

  el("directory-title").textContent = origin ? "附近餐厅" : "上海探店";
  el("tab-located").textContent = mapped.length;
  el("tab-pending").textContent = pending.length;
  el("summary").textContent = origin ? `${visible.length} 家符合条件` : `${visible.length} 条探店记录`;
  if (mobileRestaurantCount) mobileRestaurantCount.textContent = visible.length;
  mobileRestaurantLabel.textContent = origin ? "附近餐厅" : "餐厅列表";
  if (locateButton) locateButton.hidden = !origin || !mapReady;
  el("directory-switch").hidden = Boolean(origin);
  el("origin-panel").hidden = !origin;
  el("origin-name").textContent = origin?.name || "";
  el("origin-context").textContent = origin?.context || "";
  el("origin-context").hidden = !origin?.context;
  el("nearby-options").hidden = !origin;
  el("origin-key").hidden = !origin;
  el("reset").hidden = !(search.value || district.value || price.value);
  for (const button of tabs) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  clearSelection();
  const content = visible.map(makeCard);
  cards.replaceChildren(...(content.length ? content : [node("p", "empty", origin ? "这一区域没有符合条件的餐厅。可以扩大范围或调整筛选。" : "没有匹配的餐厅。可以清除筛选或切换目录。")]));
  cards.scrollTop = 0;
  directoryPanel.scrollTop = 0;
  const text = mapWarning || (!origin && mode === "pending" ? "待核对的门店还缺地图点位。" : "");
  el("map-message").textContent = text;
  el("map-message").hidden = !text;
  fitButton.disabled = !map || !(origin || visible.some(({ place }) => place.coords));
  fitButton.textContent = origin ? "查看最近餐厅" : "查看全部点位";
  layerData();
}

function setOrigin(item) {
  origin = item;
  originSearch.setValue(item.type === "地图选点" ? "" : item.name);
  setPicking(false);
  render();
  document.dispatchEvent(new CustomEvent("map-origin-selected", { detail: { mapAvailable: Boolean(map) } }));
  focusOrigin();
}

function setPicking(pick) {
  picking = pick;
  el("map").classList.toggle("is-picking", pick);
  pickButton.setAttribute("aria-pressed", String(pick));
  pickButton.lastElementChild.textContent = pick ? "取消选点" : "地图选点";
  el("pick-hint").hidden = !pick;
  if (map) map.getCanvas().style.cursor = pick ? "crosshair" : "";
}

function chooseMapPoint(point) {
  setOrigin({
    name: "地图选点", type: "地图选点", coordinates: point.toArray(),
    context: `北纬 ${point.lat.toFixed(5)} · 东经 ${point.lng.toFixed(5)}`
  });
}

function nearbyChoices(point, restaurants) {
  clearSelection();
  const content = node("div", "map-food-options");
  content.append(node("strong", "", "此处有多家餐厅"));
  for (const place of restaurants) {
    const button = node("button", "map-food-choice", place.name);
    button.type = "button";
    button.addEventListener("click", () => selectPlace(place, false));
    content.append(button);
  }
  popup = new maplibregl.Popup({ className: "map-food-popup", offset: 16, maxWidth: "265px" })
    .setLngLat(point)
    .setDOMContent(content)
    .addTo(map);
}

async function mapClick(event) {
  if (picking) return chooseMapPoint(event.lngLat);
  let hits = map.queryRenderedFeatures(event.point, { layers: foodLayers });
  if (!hits.length) {
    const { x, y } = event.point;
    hits = map.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: foodLayers });
  }
  const hit = hits[0];
  if (hit?.properties.cluster) {
    const zoom = await map.getSource("restaurants").getClusterExpansionZoom(hit.properties.cluster_id).catch(() => null);
    if (Number.isFinite(zoom)) map.easeTo({ center: hit.geometry.coordinates, zoom, duration: 350 });
    return;
  }
  if (hit) {
    const restaurants = [...new Set(hits.map((feature) => placesById.get(feature.properties.id)).filter(Boolean))];
    if (restaurants.length > 1) nearbyChoices(event.lngLat, restaurants);
    else if (restaurants[0]) selectPlace(restaurants[0], true);
    return;
  }
  if (metroVisible) {
    const stations = map.queryRenderedFeatures(event.point, { layers: stationLayers });
    const station = stations[0];
    if (station) setOrigin({
      name: station.properties.name, type: "地铁站", coordinates: station.geometry.coordinates,
      context: station.properties.lines
    });
  }
}

function createMap() {
  try {
    map = new maplibregl.Map({
      container: "map",
      style: mapStyle(),
      attributionControl: { compact: true },
      center,
      zoom: 12.1,
      minZoom: 8.5,
      maxZoom: 18.6,
      maxBounds: bounds,
      renderWorldCopies: false,
      pitchWithRotate: false,
      dragRotate: false,
      localIdeographFontFamily: "Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif",
      locale: {
        "NavigationControl.ZoomIn": "放大",
        "NavigationControl.ZoomOut": "缩小",
        "AttributionControl.ToggleAttribution": "地图数据来源",
        "Popup.Close": "关闭"
      }
    });
  } catch {
    mapWarning = "浏览器无法启动矢量地图。仍可通过地名搜索附近餐厅。";
    pickButton.disabled = true;
    metroButton.disabled = true;
    return;
  }
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.getCanvas().setAttribute("aria-label", "上海地图，用方向键平移");
  map.once("style.load", () => {
    installMarkerImages(map);
    mapReady = true;
    pickButton.disabled = false;
    metroButton.disabled = metro.features.length === 0;
    map.getSource("metro").setData(metro);
    layerData();
    if (origin) {
      if (locateButton) locateButton.hidden = false;
      focusOrigin();
    } else {
      fitMap();
    }
    map.on("click", mapClick);
    map.on("mousemove", (event) => {
      if (picking) return;
      const layers = metroVisible ? [...foodLayers, ...stationLayers] : foodLayers;
      map.getCanvas().style.cursor = map.queryRenderedFeatures(event.point, { layers }).length ? "pointer" : "";
    });
  });
  map.on("error", (event) => {
    if (event.sourceId !== "streets" && !event.error?.url?.startsWith("https://tiles.openfreemap.org/planet")) return;
    mapWarning = "部分街道底图暂时无法加载。地铁站和餐厅点位仍可使用。";
    el("map-message").textContent = mapWarning;
    el("map-message").hidden = false;
  });
}

for (const name of [...new Set(places.map((place) => place.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh"))) {
  const option = node("option", "", name);
  option.value = name;
  district.append(option);
}

const restaurantLocations = places.filter((place) => place.coords).map((place) => ({
  name: place.name, coordinates: coordinatesOf(place), type: "餐厅", context: place.address
}));
originSearch.setCatalog(restaurantLocations);
createMap();

fetch("metro.geojson").then((response) => {
  if (!response.ok) throw new Error("Metro data missing");
  return response.json();
}).then((data) => {
  metro = data;
  metroButton.disabled = !mapReady;
  if (mapReady) map.getSource("metro").setData(metro);
  const stations = metro.features.filter((feature) => feature.geometry.type === "Point").map(({ geometry, properties }) => ({
    name: properties.name, type: "地铁站", coordinates: geometry.coordinates,
    aliases: properties.aliases, context: properties.lines
  }));
  originSearch.setCatalog([...stations, ...restaurantLocations]);
}).catch(() => {
  metroButton.disabled = true;
  mapWarning = "当前无法读取地铁数据。可以搜索地名或在地图上选点。";
  render();
});

for (const button of tabs) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    render();
  });
}
function filterRestaurants() {
  render(true);
  if (!origin && mode === "mapped") fitMap();
}

search.addEventListener("input", filterRestaurants);
district.addEventListener("change", filterRestaurants);
price.addEventListener("change", filterRestaurants);
radius.addEventListener("change", () => {
  render();
  fitMap();
});
el("reset").addEventListener("click", () => {
  search.value = "";
  district.value = "";
  price.value = "";
  mode = "mapped";
  filterRestaurants();
});
el("clear-origin").addEventListener("click", () => {
  origin = null;
  originSearch.setValue("");
  radius.value = "";
  mode = "mapped";
  render();
  fitMap();
});
fitButton.addEventListener("click", fitMap);
locateButton?.addEventListener("click", () => {
  clearSelection();
  focusOrigin();
});
pickButton.addEventListener("click", () => setPicking(!picking));
el("pick-center").addEventListener("click", () => chooseMapPoint(map.getCenter()));
metroButton.addEventListener("click", () => {
  if (!mapReady) return;
  metroVisible = !metroVisible;
  metroButton.setAttribute("aria-pressed", String(metroVisible));
  for (const id of metroLayerIds) map.setLayoutProperty(id, "visibility", metroVisible ? "visible" : "none");
  el("station-key").hidden = !metroVisible;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && picking) setPicking(false);
});

render();
