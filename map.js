import "./places.js";
import { node, graphic, cuisineArt, link, videoUrl, timecode, navigation, isCreatorPrice, dishLine, distanceLabel, makeTicket } from "./food-ticket.js?v=6";
import { createWishList } from "./wish-list.js?v=6";
import { animateElement, reduceMotion, revealTicket } from "./motion.js?v=1";
import { playCue } from "./sounds.js?v=1";
import { createStationBrowser } from "./station-browser.js?v=5";
import { center, bounds, mapStyle, featureCollection, foodLayers, stationLayers, metroLayerIds } from "./map-style.js?v=6";
import { locationSearch } from "./location-search.js?v=7";
import { installMarkerImages } from "./marker-images.js?v=3";

const places = window.KYLE_PLACES;
const placesById = new Map(places.map((place) => [place.id, place]));
const el = (id) => document.getElementById(id);
const dishFilter = el("dish-filter");
const sheet = el("nearby-sheet");
const detailPanel = el("selection-panel");
const phone = window.matchMedia("(max-width: 760px), (max-width: 1000px) and (max-height: 540px) and (pointer: coarse)");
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
const mobileDirectoryToggle = mobileRestaurantLabel.closest("button");
const tabs = [...document.querySelectorAll("[data-mode]")];
const wishes = createWishList(placesById, selectPlace);
const originSearch = locationSearch(chooseSearchResult, (query) => places.filter((place) => matchesDish(place, query)).length);

let map;
let mapReady = false;
let mapWarning = "";
let metro = featureCollection();
let mode = "mapped";
let selected = null;
let popup;
let originMarker;
let renderedOrigin;
let renderedPlaces = [];
const pinnedMarkers = new Map();
let hoverPreview;
let hoverTimer;
let distanceGuide;
let dishQuery = "";
let visible = [];
let mappedMatches = [];
let lastDirectoryEntries = [];
let origin;
let picking = false;
let metroVisible = true;
let stationBrowser;
let cityExtent = bounds;
let followingOverview = true;
const minZoom = 6;
const maxZoom = 18.6;
const firstTicket = chooseFirstTicket();
let proposedOrigin;
let previewMarker;
let hitRequest = 0;
let statusTimer;

function matchesDish(place, query) {
  const terms = [place.cuisine, place.dishes, ...place.prices.map((item) => item.dish)];
  const normalized = query.normalize("NFKC").toLowerCase();
  return terms.some((term) => term && term.normalize("NFKC").toLowerCase().includes(normalized));
}

function distanceMeters(start, end) {
  const radians = Math.PI / 180;
  const latitude = (end[1] - start[1]) * radians;
  const longitude = (end[0] - start[0]) * radians;
  const halfChord = Math.sin(latitude / 2) ** 2
    + Math.cos(start[1] * radians) * Math.cos(end[1] * radians) * Math.sin(longitude / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(halfChord)));
}

function coordinatesOf(place) {
  const [lat, lng] = place.coords;
  return [lng, lat];
}

function chooseFirstTicket() {
  const key = "kyle-shanghai-food-map:first-ticket:v1";
  const candidates = places.filter((place) => place.coords && !place.approximate && place.status !== "旧址");
  if (!candidates.length) return null;
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Storage is optional. */ }
  if (candidates.some((place) => place.id === saved)) return saved;
  const id = candidates[Math.floor(Math.random() * candidates.length)].id;
  try { localStorage.setItem(key, id); } catch { /* Keep the ticket for this visit. */ }
  return id;
}

function updateOverviewTools() {
  const show = mapReady && followingOverview && isCityOverview() && !selected && !picking && !proposedOrigin;
  el("city-caption").hidden = !show;
}

function makeCard({ place, distance, rank }) {
  const card = node("article", "card directory-ticket");
  card.dataset.place = place.id;
  const meta = node("div", "card-meta");
  if (place.district) meta.append(node("span", "area", place.district));
  if (place.cuisine) meta.append(node("span", "kind", place.cuisine));
  const stamp = node("span", "wish-stamp mini-stamp", "想吃");
  stamp.dataset.wishStamp = place.id;
  stamp.hidden = !wishes.has(place.id);
  meta.append(stamp);
  const heading = node("h2");
  if (rank) heading.append(node("span", "list-rank", String(rank)));
  const nameButton = node("button", "place-name", place.name);
  nameButton.type = "button";
  nameButton.addEventListener("click", () => selectPlace(place));
  heading.append(nameButton);
  const title = node("div", "card-title");
  title.append(heading);
  if (Number.isFinite(distance)) meta.append(node("span", "distance", "直线 " + distanceLabel(distance)));
  const info = node("div", "card-info");
  info.append(meta, title, dishLine(place));
  card.append(cuisineArt(place), info, graphic("i-chevron", "icon card-chevron"));
  const address = [place.status, place.approximate ? "大致位置" : !place.coords ? "点位待核对" : "", place.address].filter(Boolean).join(" · ");
  if (address) {
    const location = node("p", "address", address);
    location.prepend(graphic("i-pin"));
    card.append(location);
  }
  const actions = node("div", "links");
  const open = node("button", "open-ticket", "看饭票");
  open.type = "button";
  open.addEventListener("click", () => selectPlace(place));
  open.prepend(graphic("i-ticket"));
  const video = link(Number.isFinite(place.time) ? "原片 " + timecode(place.time) : "查看原片", videoUrl(place, place.time));
  video.prepend(graphic("i-video"));
  actions.append(open, video);
  if (place.address && place.status !== "旧址") {
    const route = link("高德地图", navigation(place));
    route.prepend(graphic("i-nav"));
    actions.append(route);
  }
  card.append(actions);
  return card;
}

function rangeSummary() {
  const range = radius.value ? `${radius.value} 公里内` : "全市";
  return `${range} ${visible.length} 家`;
}

function expandRangeButton() {
  const next = { "1": "3", "3": "5", "5": "" }[radius.value];
  if (next === undefined) return null;
  const button = node("button", "text-button", next ? `扩大到 ${next} 公里` : "查看不限距离结果");
  button.type = "button";
  button.addEventListener("click", () => {
    radius.value = next;
    changeRadius();
  });
  return button;
}

function emptyResults(inMapView = false) {
  const empty = node("div", "empty");
  if (inMapView && visible.length) {
    empty.append(node("p", "", "这片地图内没有符合条件的餐厅。"));
    const city = node("button", "text-button", `查看全市 ${visible.length} 家`);
    city.type = "button";
    city.addEventListener("click", frameCity);
    empty.append(city);
    return empty;
  }
  empty.append(node("p", "", origin ? "当前范围内没有符合条件的餐厅。" : "没有匹配的餐厅。可以清除筛选或切换目录。"));
  const more = origin && expandRangeButton();
  if (more) empty.append(more);
  return empty;
}

function renderSheet() {
  sheet.hidden = !origin || Boolean(selected);
  if (!origin) return;
  const station = origin.type === "地铁站" && !origin.name.endsWith("站") ? `${origin.name}站` : origin.name;
  el("sheet-summary").textContent = [station, dishQuery, rangeSummary()].filter(Boolean).join(" · ");
  el("sheet-directory").textContent = `全部 ${visible.length} 家 · 查看筛选`;
  const entries = visible.slice(0, 3).map(({ place, distance, rank }) => {
    const row = node("button", "nearby-row");
    row.type = "button";
    row.dataset.place = place.id;
    const body = node("span", "nearby-body");
    body.append(node("strong", "nearby-name", place.name), dishLine(place, false));
    row.append(node("span", "list-rank", rank), body, node("small", "row-distance", "直线 " + distanceLabel(distance)));
    row.addEventListener("click", () => selectPlace(place));
    return row;
  });
  el("sheet-results").replaceChildren(...(entries.length ? entries : [emptyResults()]));
}

function isCityOverview() {
  return !origin && !dishQuery && !district.value && !price.value && mode === "mapped";
}

function cityPadding() {
  const { clientWidth, clientHeight } = el("map");
  const side = Math.min(32, Math.round(clientWidth * .04));
  return { left: side, right: side, top: Math.min(phone.matches ? 30 : 74, clientHeight * .18), bottom: Math.min(55, clientHeight * .18) };
}

function frameCity() {
  followingOverview = true;
  if (!map) return;
  map.resize();
  map.fitBounds(cityExtent, { padding: cityPadding(), duration: 0 });
}

function updateCityExtent() {
  if (!map) return;
  const area = new maplibregl.LngLatBounds();
  for (const place of places) {
    if (place.coords) area.extend(coordinatesOf(place));
  }
  for (const { geometry } of metro.features) {
    if (geometry.type === "Point") {
      area.extend(geometry.coordinates);
    } else if (geometry.type === "LineString") {
      for (const point of geometry.coordinates) area.extend(point);
    }
  }
  if (!area.isEmpty()) cityExtent = area;
  if (followingOverview && isCityOverview() && !selected && !picking && !proposedOrigin) frameCity();
  else if (mapReady && !origin) renderDirectory();
}

function fitMap() {
  if (isCityOverview()) return frameCity();
  followingOverview = false;
  if (!mapReady) return;
  map.resize();
  const matching = origin ? visible.slice(0, 3) : visible;
  const points = matching.filter(({ place }) => place.coords).map(({ place }) => coordinatesOf(place));
  if (origin) points.push(origin.coordinates);
  if (points.length < 2) {
    map.easeTo({ center: points[0] || center, zoom: points.length ? 14.1 : 13, duration: reduceMotion.matches ? 0 : 250 });
    return;
  }
  const area = new maplibregl.LngLatBounds();
  points.forEach((point) => area.extend(point));
  const height = map.getContainer().clientHeight;
  const narrow = map.getContainer().clientWidth < 530;
  const padding = {
    top: Math.min(origin ? (phone.matches ? 94 : 130) : 78, height * .4),
    right: narrow ? 44 : 52, bottom: Math.min(66, height * .24), left: narrow ? 44 : 42
  };
  const camera = map.cameraForBounds(area, { padding, maxZoom: origin ? 15.3 : 13.5 });
  if (camera) map.easeTo({ ...camera, duration: reduceMotion.matches ? 0 : 250 });
}

function focusOrigin() {
  if (mapReady && origin) map.easeTo({ center: origin.coordinates, duration: reduceMotion.matches ? 0 : 250 });
}

function selectPlace(place, fromMap = false) {
  followingOverview = false;
  setPicking(false);
  clearSelection();
  selected = place.id;
  updateOverviewTools();
  playCue("ticket");
  const entry = visible.find((item) => item.place.id === selected);
  const distance = origin && place.coords ? distanceMeters(origin.coordinates, coordinatesOf(place)) : undefined;
  const ticket = makeTicket(entry || { place, distance }, origin?.name, wishes);
  el("selected-card").replaceChildren(ticket);
  detailPanel.setAttribute("aria-label", "上海饭票，" + place.name);
  detailPanel.hidden = false;
  detailPanel.scrollTop = 0;
  sheet.hidden = true;
  const card = [...cards.children].find((item) => item.dataset.place === selected);
  card?.classList.add("is-selected");
  document.dispatchEvent(new Event("map-restaurant-selected"));
  if (fromMap && card && cards.scrollHeight > cards.clientHeight) {
    cards.scrollTop += card.getBoundingClientRect().top - cards.getBoundingClientRect().top;
  }
  detailPanel.focus({ preventScroll: true });
  if (mapReady) {
    layerData();
    map.resize();
    if (place.coords) focusRestaurant(place);
  }
  revealTicket(detailPanel);
}

function focusRestaurant(place) {
  const point = coordinatesOf(place);
  const screen = map.project(point);
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const mapRect = map.getContainer().getBoundingClientRect();
  const detailRect = detailPanel.getBoundingClientRect();
  const x = mapRect.left + screen.x, y = mapRect.top + screen.y;
  const covered = x >= detailRect.left - 18 && x <= detailRect.right + 18
    && y >= detailRect.top && y <= detailRect.bottom + 30;
  const zoomToPlace = !origin && map.getZoom() < 12;
  if (zoomToPlace || covered || screen.x < 32 || screen.x > width - 32 || screen.y < 90 || screen.y > height - 46) {
    const openHeight = Math.max(0, Math.min(height, detailRect.top - mapRect.top));
    const openWidth = Math.max(0, mapRect.right - detailRect.right);
    // Center in the larger unobstructed region beside or above the ticket.
    const offset = [0, 0];
    if (openWidth > 160 && (openHeight < 140 || width / 2 < width - openWidth + 36)) {
      offset[0] = (width - openWidth) / 2;
    } else if (phone.matches || (width / 2 < width - openWidth + 36 && height / 2 > openHeight - 30)) {
      offset[1] = (openHeight - height) / 2 + (phone.matches ? 12 : 40);
    }
    map.easeTo({ center: point, offset, zoom: zoomToPlace ? 14.1 : map.getZoom(), duration: reduceMotion.matches ? 0 : 300 });
  }
}

function clearSelection() {
  clearDistanceGuide();
  clearCardPreview();
  hitRequest++;
  cards.querySelector(".is-selected")?.classList.remove("is-selected");
  popup?.remove();
  popup = null;
  selected = null;
  detailPanel.hidden = true;
  sheet.hidden = !origin;
}

function closeDetail() {
  clearSelection();
  layerData();
}

function chooseSearchResult(item) {
  el("origin-search").blur();
  if (item.type === "餐厅") {
    selectPlace(placesById.get(item.id));
  } else if (item.type === "菜品") {
    dishQuery = item.name;
    filterRestaurants(true);
    document.dispatchEvent(new Event("map-directory-requested"));
  } else {
    setOrigin(item);
  }
}

function updateOriginMarker() {
  if (renderedOrigin === origin) return;
  renderedOrigin = origin;
  originMarker?.remove();
  originMarker = null;
  const features = origin ? [{ type: "Feature", geometry: { type: "Point", coordinates: origin.coordinates }, properties: {} }] : [];
  map.getSource("origin").setData(featureCollection(features));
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

function addPlaceMarker(place, rank) {
  const button = node("button", "numbered-marker");
  button.type = "button";
  button.dataset.markerPlace = place.id;
  button.classList.toggle("approximate", Boolean(place.approximate));
  if (rank) button.style.setProperty("--rank", rank);
  const label = [rank && `附近第 ${rank} 家`, place.name, place.approximate && "大致位置"].filter(Boolean).join("，");
  button.setAttribute("aria-label", label);
  button.title = label;
  const face = node("span", "marker-face", rank);
  if (!rank) face.append(graphic("i-bowl", "marker-bowl"));
  button.append(face);
  button.addEventListener("click", (event) => {
    if (picking) return;
    event.stopPropagation();
    if (!event.detail) return selectPlace(place, true);
    const canvas = map.getCanvas().getBoundingClientRect();
    openFoodsAt([event.clientX - canvas.left, event.clientY - canvas.top], place);
  });
  const marker = new maplibregl.Marker({ element: button, anchor: "bottom" })
    .setLngLat(coordinatesOf(place)).addTo(map);
  pinnedMarkers.set(place.id, { marker, button, rank });
}

function layerData() {
  if (!mapReady) return;
  const pins = new Map(visible.filter((entry) => entry.rank).map((entry) => [entry.place.id, entry]));
  const chosen = placesById.get(selected);
  if (chosen?.coords && !pins.has(selected)) pins.set(selected, { place: chosen });

  // Retain unchanged pins so selecting a neighbor never restarts the whole drop animation.
  for (const [id, pin] of pinnedMarkers) {
    if (pins.has(id) && pins.get(id).rank === pin.rank) continue;
    pin.marker.remove();
    pinnedMarkers.delete(id);
  }
  for (const [id, { place, rank }] of pins) {
    if (!pinnedMarkers.has(id)) addPlaceMarker(place, rank);
    const { button } = pinnedMarkers.get(id);
    button.classList.toggle("selected", selected === id);
    button.setAttribute("aria-pressed", String(selected === id));
  }
  updateOriginMarker();
  if (chosen?.coords && origin) showDistanceGuide(chosen);

  // MapLibre rebuilds the cluster index on setData. Only send changed sets of places.
  const points = visible.map(({ place }) => place).filter((place) => place.coords && !pins.has(place.id));
  if (points.length === renderedPlaces.length && points.every((place, i) => renderedPlaces[i] === place)) return;
  renderedPlaces = points;
  const features = points.map((place) => ({
    type: "Feature", id: place.id,
    properties: { id: place.id, closed: place.status === "旧址", approximate: Boolean(place.approximate) },
    geometry: { type: "Point", coordinates: coordinatesOf(place) }
  }));
  map.getSource("restaurants").setData(featureCollection(features));
}

function inMapView(coordinates) {
  const { x, y } = map.project(coordinates);
  const { clientWidth, clientHeight } = map.getContainer();
  return x >= 0 && x <= clientWidth && y >= 0 && y <= clientHeight;
}

// This is a straight-line distance indicator, not a walking route. Keep it below
// the pins, and omit it when either endpoint would be off the map.
function positionDistanceGuide() {
  if (!distanceGuide) return;
  const { element, from, to } = distanceGuide;
  const a = map.project(from);
  const b = map.project(to);
  const length = a.dist(b);
  const { clientWidth, clientHeight } = el("map");
  const outside = (p) => p.x < 0 || p.y < 0 || p.x > clientWidth || p.y > clientHeight;
  element.hidden = length < 48 || outside(a) || outside(b);
  if (element.hidden) return;
  element.style.width = length + "px";
  element.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
}

function clearDistanceGuide() {
  if (!distanceGuide) return;
  map.off("move", positionDistanceGuide);
  distanceGuide.element.remove();
  distanceGuide = null;
}

function showDistanceGuide(place) {
  clearDistanceGuide();
  const element = node("div", "distance-guide");
  element.setAttribute("aria-hidden", "true");
  distanceGuide = { element, from: origin.coordinates, to: coordinatesOf(place) };
  el("map").append(element);
  positionDistanceGuide();
  map.on("move", positionDistanceGuide);
}

// A temporary label can point at a restaurant even when it belongs to a cluster.
// Do not change the camera, the current ticket or the user's origin.
function clearCardPreview() {
  clearTimeout(hoverTimer);
  if (hoverPreview) clearDistanceGuide();
  hoverPreview?.remove();
  hoverPreview = null;
}

function previewCard(card) {
  clearCardPreview();
  if (!card || phone.matches || !mapReady || picking || selected || popup?.isOpen()) return;
  const place = placesById.get(card.dataset.place);
  if (!place?.coords) return;
  hoverTimer = setTimeout(() => {
    if (!card.isConnected || map.isMoving()) return;
    const { x, y } = map.project(coordinatesOf(place));
    const { clientWidth, clientHeight } = el("map");
    if (x < 0 || y < 0 || x > clientWidth || y > clientHeight) return;
    hoverPreview = node("div", "card-preview");
    hoverPreview.setAttribute("aria-hidden", "true");
    hoverPreview.style.left = x + "px";
    hoverPreview.style.top = y + "px";
    const title = node("span", "", place.name);
    const hints = [place.status, place.approximate && "大致位置"];
    if (origin) {
      const meters = distanceMeters(origin.coordinates, coordinatesOf(place));
      hints.push("直线 " + distanceLabel(meters));
      showDistanceGuide(place);
    }
    if (hints.some(Boolean)) title.append(node("small", "", hints.filter(Boolean).join(" · ")));
    title.style.left = Math.max(122 - x, Math.min(0, clientWidth - x - 122)) + "px";
    hoverPreview.classList.toggle("at-pin", pinnedMarkers.has(place.id));
    hoverPreview.classList.toggle("below", y < 155);
    hoverPreview.append(title);
    el("map").append(hoverPreview);
  }, 100);
}

cards.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse") return;
  const card = event.target.closest(".directory-ticket");
  if (card && card.contains(event.relatedTarget)) return;
  previewCard(card);
});
cards.addEventListener("focusin", (event) => previewCard(event.target.closest(".directory-ticket")));
cards.addEventListener("focusout", clearCardPreview);
cards.addEventListener("pointerleave", clearCardPreview);
cards.addEventListener("scroll", clearCardPreview, { passive: true });

function viewingPartOfCity() {
  if (!mapReady || origin) return false;
  const extent = maplibregl.LngLatBounds.convert(cityExtent);
  return ![extent.getNorthWest(), extent.getNorthEast(), extent.getSouthWest(), extent.getSouthEast()].every(inMapView);
}

function renderDirectory(refreshCards = false) {
  const inView = viewingPartOfCity()
    ? new Set(mappedMatches.filter((place) => inMapView(coordinatesOf(place))))
    : null;
  const areaList = inView !== null && mode === "mapped";
  let entries = visible;
  if (areaList) {
    entries = visible.filter(({ place }) => inView.has(place));
  } else if (isCityOverview() && firstTicket) {
    entries = visible.slice().sort((a, b) => Number(b.place.id === firstTicket) - Number(a.place.id === firstTicket));
  }

  let title = "全市餐厅";
  let summary = `${entries.length} 条探店记录`;
  if (origin) {
    title = "附近餐厅";
    summary = rangeSummary();
  } else if (areaList) {
    title = "这片的餐厅";
    summary = `当前地图范围内 ${entries.length} 家`;
  } else if (mode === "pending") {
    title = "待核对餐厅";
    summary = `全市 ${entries.length} 条点位待核对的记录`;
  }
  updateOverviewTools();
  const sameScope = el("directory-title").textContent === title;
  el("directory-title").textContent = title;
  if (el("summary").textContent !== summary) el("summary").textContent = summary;
  mobileRestaurantLabel.textContent = title;
  mobileRestaurantCount.textContent = entries.length;
  el("tab-located").textContent = inView?.size ?? mappedMatches.length;

  if (!refreshCards && sameScope && entries.length === lastDirectoryEntries.length
      && entries.every((entry, i) => entry === lastDirectoryEntries[i])) return;
  lastDirectoryEntries = entries;
  const previous = new Map();
  if (!refreshCards) {
    for (const card of cards.children) previous.set(card.dataset.place, card);
  }
  const focused = cards.contains(document.activeElement) ? document.activeElement : null;
  const content = entries.map((entry) => {
    const card = previous.get(entry.place.id) || makeCard(entry);
    card.classList.toggle("is-selected", entry.place.id === selected);
    return card;
  });
  cards.replaceChildren(...(content.length ? content : [emptyResults(areaList)]));
  if (focused?.isConnected) focused.focus({ preventScroll: true });
}

function render(followMatches = false) {
  cancelPoint();
  const matching = places.filter((place) => {
    const selectedSource = price.value;
    const priceMatch = !selectedSource || (selectedSource === "unknown"
      ? !place.prices.length
      : place.prices.some((item) => selectedSource === "creator" ? isCreatorPrice(item) : item.source === selectedSource));
    return (!dishQuery || matchesDish(place, dishQuery)) && (!district.value || place.district === district.value) && priceMatch;
  });
  mappedMatches = matching.filter((place) => place.coords);
  const pending = matching.filter((place) => !place.coords);
  if (!origin && followMatches && mappedMatches.length && !pending.length) mode = "mapped";
  if (!origin && followMatches && pending.length && !mappedMatches.length) mode = "pending";

  if (origin) {
    const maximumDistance = radius.value ? Number(radius.value) * 1000 : Infinity;
    visible = mappedMatches
      .filter((place) => place.status !== "旧址")
      .map((place) => ({ place, distance: distanceMeters(origin.coordinates, coordinatesOf(place)) }))
      .filter(({ distance }) => distance <= maximumDistance)
      .sort((a, b) => a.distance - b.distance);
    visible.slice(0, 3).forEach((entry, index) => { entry.rank = index + 1; });
  } else {
    visible = (mode === "mapped" ? mappedMatches : pending).map((place) => ({ place }));
  }

  el("tab-pending").textContent = pending.length;
  if (locateButton) locateButton.hidden = !origin || !mapReady;
  el("back-city").hidden = !origin;
  el("directory-switch").hidden = Boolean(origin);
  el("origin-panel").hidden = !origin;
  el("origin-name").textContent = origin?.name || "";
  el("origin-context").textContent = origin?.context || "";
  el("origin-context").hidden = !origin?.context;
  el("nearby-options").hidden = !origin;
  el("origin-key").hidden = !origin;
  dishFilter.textContent = dishQuery ? `${dishQuery} ×` : "";
  dishFilter.setAttribute("aria-label", `清除菜品筛选 ${dishQuery}`);
  dishFilter.hidden = !dishQuery;
  el("reset").hidden = !(dishQuery || district.value || price.value);
  for (const button of tabs) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  clearSelection();
  renderDirectory(true);
  renderSheet();
  stationBrowser?.sync(origin, origin ? rangeSummary() : "");

  cards.scrollTop = 0;
  directoryPanel.scrollTop = 0;
  const text = mapWarning || (!origin && mode === "pending" ? "待核对的门店还缺地图点位。" : "");
  el("map-message").textContent = text;
  el("map-message").hidden = !text;
  fitButton.disabled = !map || !(origin || visible.some(({ place }) => place.coords));
  fitButton.lastElementChild.textContent = origin ? "查看最近餐厅" : isCityOverview() ? "全市总览" : "查看筛选结果";
  layerData();
}

function setOrigin(item, fromRail = false) {
  followingOverview = false;
  playCue(item.type === "地铁站" ? "rail" : "pin");
  origin = item;
  radius.value = "1";
  originSearch.setValue(fromRail || item.type === "地图选点" ? "" : item.name);
  setPicking(false);
  render();
  document.dispatchEvent(new CustomEvent("map-origin-selected", { detail: { mapAvailable: Boolean(map), fromRail } }));
  fitMap();
  if (item.type === "地铁站") {
    animateElement(el("rail-name"), [
      { transform: "translateY(-6px)", opacity: .42 }, { transform: "none", opacity: 1 }
    ]);
  }
}

function setPicking(pick) {
  if (pick) clearCardPreview();
  if (pick && selected) closeDetail();
  picking = pick;
  el("map").classList.toggle("is-picking", pick);
  pickButton.setAttribute("aria-pressed", String(pick));
  pickButton.lastElementChild.textContent = pick ? "取消选点" : "地图选点";
  cancelPoint();
  if (map) map.getCanvas().style.cursor = pick ? "crosshair" : "";
}

function cancelPoint() {
  proposedOrigin = null;
  previewMarker?.remove();
  previewMarker = null;
  el("origin-confirm").hidden = true;
  el("pick-hint").hidden = !picking;
  updateOverviewTools();
}

function proposeOrigin(item) {
  if (!phone.matches) return setOrigin(item);
  if (selected) closeDetail();
  popup?.remove();
  cancelPoint();
  proposedOrigin = item;
  updateOverviewTools();
  const marker = node("span", "pending-origin-pin");
  marker.setAttribute("aria-hidden", "true");
  previewMarker = new maplibregl.Marker({ element: marker }).setLngLat(item.coordinates).addTo(map);
  el("pick-hint").hidden = true;
  el("confirm-name").textContent = item.type === "地图选点" ? item.context : item.name + " · " + item.type;
  el("origin-confirm").hidden = false;
}

function chooseMapPoint(point) {
  proposeOrigin({
    name: "地图选点", type: "地图选点", coordinates: point.toArray(),
    context: `北纬 ${point.lat.toFixed(5)} · 东经 ${point.lng.toFixed(5)}`
  });
}

function nearbyChoices(point, restaurants) {
  closeDetail();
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

async function openFoodsAt(point, tappedPlace) {
  const [x, y] = point;
  const canvas = map.getCanvas().getBoundingClientRect();
  const clientX = x + canvas.left, clientY = y + canvas.top;
  const restaurants = new Set(tappedPlace ? [tappedPlace] : []);
  // Ranked pins are HTML buttons. Include every button under the finger as well as the vector features.
  for (const { button } of pinnedMarkers.values()) {
    const box = button.getBoundingClientRect();
    if (clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom) {
      restaurants.add(placesById.get(button.dataset.markerPlace));
    }
  }
  let hits = map.queryRenderedFeatures(point, { layers: foodLayers });
  if (!hits.length && !restaurants.size) {
    hits = map.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: foodLayers });
  }
  const clusters = new Map();
  for (const hit of hits) {
    if (hit.properties.cluster) clusters.set(hit.properties.cluster_id, hit);
    else if (placesById.has(hit.properties.id)) restaurants.add(placesById.get(hit.properties.id));
  }
  if (!restaurants.size && !clusters.size) return false;
  followingOverview = false;
  cancelPoint();
  const request = ++hitRequest;
  const source = map.getSource("restaurants");
  if (!restaurants.size && clusters.size === 1) {
    const cluster = clusters.values().next().value;
    const zoom = await source.getClusterExpansionZoom(cluster.properties.cluster_id).catch(() => null);
    if (request !== hitRequest) return true;
    if (Number.isFinite(zoom) && zoom > map.getZoom()) {
      playCue("tick");
      map.easeTo({ center: cluster.geometry.coordinates, zoom, duration: reduceMotion.matches ? 0 : 250 });
      return true;
    }
  }
  for (const [id, cluster] of clusters) {
    const members = await source.getClusterLeaves(id, cluster.properties.point_count, 0).catch(() => []);
    if (request !== hitRequest) return true;
    for (const feature of members) {
      const place = placesById.get(feature.properties.id);
      if (place) restaurants.add(place);
    }
  }
  if (restaurants.size > 1) nearbyChoices(map.unproject(point), [...restaurants]);
  else if (restaurants.size) selectPlace(restaurants.values().next().value, true);
  return true;
}

async function mapClick(event) {
  if (picking) return chooseMapPoint(event.lngLat);
  if (await openFoodsAt([event.point.x, event.point.y])) return;
  cancelPoint();
  if (metroVisible) {
    const stations = map.queryRenderedFeatures(event.point, { layers: stationLayers });
    const station = stations[0];
    if (station) proposeOrigin({
      name: station.properties.name, type: "地铁站", coordinates: station.geometry.coordinates,
      context: station.properties.lines
    });
  }
}

function createMap() {
  const viewport = el("map");
  // Keep separate outer-district pins on a small city overview, including after rotation.
  const radiusForViewport = () => Math.min(viewport.clientWidth, viewport.clientHeight) < 382 ? 24 : 32;
  let clusterRadius = radiusForViewport();
  try {
    map = new maplibregl.Map({
      container: "map",
      style: mapStyle(clusterRadius),
      attributionControl: { compact: true },
      bounds: cityExtent,
      fitBoundsOptions: { padding: cityPadding() },
      minZoom,
      maxZoom,
      // Limit the camera center to Shanghai while letting tall or wide screens frame the whole network.
      transformConstrain: (position, zoom) => ({
        center: new maplibregl.LngLat(
          Math.max(bounds[0][0], Math.min(bounds[1][0], position.lng)),
          Math.max(bounds[0][1], Math.min(bounds[1][1], position.lat))
        ),
        zoom: Math.max(minZoom, Math.min(maxZoom, zoom))
      }),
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
  map.on("movestart", (event) => {
    clearCardPreview();
    if (event.originalEvent && event.originalEvent.type !== "resize") followingOverview = false;
    hitRequest++;
    cancelPoint();
  });
  map.on("moveend", () => {
    if (mapReady && !origin) renderDirectory();
  });
  new ResizeObserver(() => {
    const nextRadius = radiusForViewport();
    if (mapReady && nextRadius !== clusterRadius) {
      clusterRadius = nextRadius;
      map.getSource("restaurants").setClusterOptions({ cluster: true, clusterRadius });
    }
    if (followingOverview && isCityOverview()) frameCity();
    else {
      map.resize();
      const place = placesById.get(selected);
      if (mapReady && place?.coords) focusRestaurant(place);
    }
  }).observe(map.getContainer());
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.getCanvas().setAttribute("aria-label", "上海地图，用方向键平移");
  const collapseCredits = () => {
    if (phone.matches) viewport.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show summary")?.click();
  };
  phone.addEventListener("change", collapseCredits);
  map.once("render", collapseCredits);
  map.once("style.load", () => {
    installMarkerImages(map);
    mapReady = true;
    pickButton.disabled = false;
    el("map-zoom-in").disabled = false;
    el("map-zoom-out").disabled = false;
    metroButton.disabled = metro.features.length === 0;
    map.getSource("metro").setData(metro);
    renderDirectory();
    layerData();
    if (origin) {
      if (locateButton) locateButton.hidden = false;
      fitMap();
    } else if (selected && placesById.get(selected)?.coords) {
      map.jumpTo({ center: coordinatesOf(placesById.get(selected)), zoom: 14.1 });
    } else if (dishQuery || district.value || price.value) {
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

const restaurantLocations = places.map((place) => ({
  id: place.id, name: place.name, aliases: [place.name.split(/[（(]/)[0].trim()],
  coordinates: place.coords ? coordinatesOf(place) : null, type: "餐厅",
  context: [place.district, place.address || "门店位置待核对"].filter(Boolean).join(" · ")
}));

originSearch.setCatalog(restaurantLocations);
createMap();
if (!map && phone.matches) document.dispatchEvent(new Event("map-directory-requested"));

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
  stationBrowser = createStationBrowser(metro, stations, (station) => setOrigin(station, true), clearOrigin, distanceMeters);
  document.querySelector('[data-mobile-target="rail"]').disabled = !stationBrowser;
  stationBrowser?.sync(origin, origin ? rangeSummary() : "");
  updateCityExtent();
}).catch(() => {
  metroButton.disabled = true;
  mapWarning = "当前无法读取地铁数据。可以搜索地名或在地图上选点。";
  el("map-message").textContent = mapWarning;
  el("map-message").hidden = false;
});

for (const button of tabs) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    render();
  });
}
function filterRestaurants(searchCity = false) {
  const keepArea = !searchCity && viewingPartOfCity();
  render(true);
  if (!keepArea && (origin || mode === "mapped")) fitMap();
}

dishFilter.addEventListener("click", () => {
  dishQuery = "";
  originSearch.setValue(origin?.type === "地图选点" ? "" : origin?.name || "");
  filterRestaurants();
});
function exitTicket() {
  closeDetail();
  document.dispatchEvent(new Event("map-ticket-closed"));
}
el("close-detail").addEventListener("click", exitTicket);
district.addEventListener("change", () => filterRestaurants());
price.addEventListener("change", () => filterRestaurants());
function changeRadius() {
  render();
  fitMap();
}
radius.addEventListener("change", changeRadius);
el("reset").addEventListener("click", () => {
  dishQuery = "";
  originSearch.setValue(origin?.type === "地图选点" ? "" : origin?.name || "");
  district.value = "";
  price.value = "";
  mode = "mapped";
  filterRestaurants();
});
function clearOrigin() {
  origin = null;
  stationBrowser?.reset();
  setPicking(false);
  originSearch.setValue(dishQuery);
  radius.value = "";
  mode = "mapped";
  render();
  fitMap();
}
el("clear-origin").addEventListener("click", clearOrigin);

mobileDirectoryToggle.addEventListener("click", () => {
  if (!origin && mobileDirectoryToggle.getAttribute("aria-expanded") === "false" && map?.isMoving()) map.stop();
}, { capture: true });
function requestMapView() {
  document.dispatchEvent(new Event("map-view-requested"));
}
fitButton.addEventListener("click", () => { requestMapView(); fitMap(); });
el("back-city").addEventListener("click", () => { requestMapView(); clearOrigin(); });
el("rail-city").addEventListener("click", requestMapView);
el("map-zoom-in").addEventListener("click", () => { requestMapView(); followingOverview = false; map?.zoomIn(); });
el("map-zoom-out").addEventListener("click", () => { requestMapView(); followingOverview = false; map?.zoomOut(); });
locateButton?.addEventListener("click", () => {
  requestMapView();
  closeDetail();
  focusOrigin();
});
pickButton.addEventListener("click", () => { requestMapView(); setPicking(!picking); });
el("pick-cancel").addEventListener("click", () => setPicking(false));
el("cancel-point").addEventListener("click", () => setPicking(false));
el("confirm-point").addEventListener("click", () => { if (proposedOrigin) setOrigin(proposedOrigin); });
el("pick-center").addEventListener("click", () => chooseMapPoint(map.getCenter()));
function setMetroVisible(show) {
  metroVisible = show;
  metroButton.setAttribute("aria-pressed", String(metroVisible));
  if (mapReady) {
    for (const id of metroLayerIds) map.setLayoutProperty(id, "visibility", metroVisible ? "visible" : "none");
  }
  el("station-key").hidden = !metroVisible;
}
metroButton.addEventListener("click", () => {
  playCue("tick");
  setMetroVisible(!metroVisible);
});
document.addEventListener("mobile-view-changed", ({ detail: view }) => {
  cancelPoint();
  if (view === "map") return;
  setPicking(false);
  if (selected || popup) closeDetail();
});
phone.addEventListener("change", () => setPicking(false));

function dismissResetStatus() {
  clearTimeout(statusTimer);
  el("reset-status").textContent = "";
  document.removeEventListener("pointerdown", dismissResetStatus);
  document.removeEventListener("keydown", dismissResetStatus);
  document.removeEventListener("input", dismissResetStatus);
}
el("reset-map").addEventListener("click", () => {
  playCue("reset");
  animateElement(el("reset-map").querySelector(".icon"), [
    { transform: "rotate(0turn)" }, { transform: "rotate(-1turn)" }
  ], { duration: 420 });
  requestMapView();
  if (el("wish-dialog").open) el("wish-dialog").close();
  dishQuery = "";
  district.value = "";
  price.value = "";
  mode = "mapped";
  setMetroVisible(true);
  if (mapReady) map.stop().jumpTo({ bearing: 0, pitch: 0 });
  clearOrigin();
  if (!map && phone.matches) document.dispatchEvent(new Event("map-directory-requested"));
  clearTimeout(statusTimer);
  el("reset-status").textContent = "已回到全市总览";
  statusTimer = setTimeout(dismissResetStatus, 1800);
  document.addEventListener("pointerdown", dismissResetStatus);
  document.addEventListener("keydown", dismissResetStatus);
  document.addEventListener("input", dismissResetStatus);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || el("wish-dialog").open || document.activeElement === el("origin-search")) return;
  if (picking || proposedOrigin) setPicking(false);
  else if (selected) exitTicket();
});

render();
