import { railRoutes } from "./rail-routes.js";

export function createStationBrowser(metro, stations, chooseStation, showCity, distanceMeters) {
  const panel = document.getElementById("rail-panel");
  const reopen = document.getElementById("rail-reopen");
  const lines = document.getElementById("rail-line");
  const stationSelect = document.getElementById("rail-station");
  const track = document.getElementById("rail-track");
  const colors = new Map(metro.features.filter((f) => f.properties.line).map((f) => [f.properties.line, f.properties.color]));
  const routes = railRoutes.map((route) => {
    const label = /^\d+$/.test(route.line) ? route.line + "号线" : route.line + "线";
    const members = new Map(stations.filter((station) => station.context.split(" · ").includes(label)).map((station) => [station.name, station]));
    const loop = route.stops[0] === route.stops.at(-1);
    const names = loop ? route.stops.slice(0, -1) : route.stops;
    return { ...route, label, loop, stations: names.map((name) => members.get(name)) };
  }).filter((route) => route.stations.length && route.stations.every(Boolean));
  if (!routes.length) return null;
  let active;
  let origin;
  let summary = "";
  let browsing = false;

  function placeholder(text) {
    const option = new Option(text, "");
    option.disabled = true;
    return option;
  }
  lines.add(placeholder("选择线路"));
  for (const route of routes) {
    const branched = routes.filter((other) => other.line === route.line).length > 1;
    const name = branched ? route.label + " · " + route.stations[0].name + "—" + route.stations.at(-1).name : route.label;
    lines.add(new Option(name, String(route.relation)));
  }
  function paintRoute() {
    lines.value = active ? String(active.relation) : "";
    const stops = active?.stations || [];
    stationSelect.replaceChildren(placeholder("选择车站"), ...stops.map((station) => new Option(station.name, station.name)));
    stationSelect.disabled = !active;
    const color = colors.get(active?.line) || "#c9d3c4";
    panel.style.setProperty("--route-color", color);
    const [r, g, b] = color.slice(1).match(/../g).map((n) => {
      const c = parseInt(n, 16) / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    const light = .2126 * r + .7152 * g + .0722 * b;
    panel.style.setProperty("--route-ink", light > .22 ? "#111b13" : "#fff");
    document.getElementById("rail-number").textContent = active?.line || "—";
  }
  function stationOn(route) {
    if (origin?.type !== "地铁站") return undefined;
    return route?.stations.find((station) => station.name === origin.name && distanceMeters(station.coordinates, origin.coordinates) < 150);
  }
  function paintStops() {
    const current = stationOn(active);
    panel.hidden = false;
    panel.dataset.active = String(browsing);
    reopen.hidden = browsing;
    stationSelect.value = current?.name || "";
    document.getElementById("rail-name").textContent = current?.name || "选择车站";
    document.getElementById("rail-count").textContent = current ? "沿线吃饭 · " + summary : active ? "选择车站查看附近餐厅" : "先选择一条地铁线路";
    track.hidden = !current;
    if (!current) {
      track.replaceChildren();
      return;
    }
    const stops = active.stations;
    const i = stops.indexOf(current);
    const start = Math.max(0, Math.min(i - 1, stops.length - 3));
    const segment = active.loop ? [-1, 0, 1].map((d) => stops[(i + d + stops.length) % stops.length]) : stops.slice(start, start + 3);
    track.style.setProperty("--stop-count", segment.length);
    track.style.setProperty("--active-stop", segment.indexOf(current));
    // Keep the buttons mounted so the indicator can slide and keyboard focus survives a station change.
    while (track.children.length > segment.length) track.lastElementChild.remove();
    segment.forEach((station, index) => {
      let button = track.children[index];
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        track.append(button);
      }
      button.dataset.station = station.name;
      button.textContent = station.name;
      button.setAttribute("aria-pressed", String(station === current));
    });
  }
  function openStation(station) {
    if (station) chooseStation(station);
  }
  track.addEventListener("click", (event) => {
    const name = event.target.closest("[data-station]")?.dataset.station;
    if (name) openStation(active.stations.find((station) => station.name === name));
  });
  stationSelect.addEventListener("change", () => {
    openStation(active?.stations.find((station) => station.name === stationSelect.value));
  });
  lines.addEventListener("change", () => {
    browsing = true;
    active = routes.find((route) => String(route.relation) === lines.value);
    paintRoute();
    paintStops();
  });
  document.getElementById("rail-city").addEventListener("click", showCity);
  reopen.addEventListener("click", () => {
    browsing = true;
    paintStops();
    lines.focus({ preventScroll: true });
  });
  function reset() {
    origin = null;
    active = null;
    browsing = false;
    paintRoute();
    paintStops();
  }
  function sync(nextOrigin, nextSummary) {
    if (nextOrigin !== origin) {
      origin = nextOrigin;
      active = stationOn(active) ? active : routes.find(stationOn);
      browsing = Boolean(active);
      paintRoute();
    }
    summary = nextSummary;
    paintStops();
  }
  reset();
  return { sync, reset };
}
