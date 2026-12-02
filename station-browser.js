import { railRoutes } from "./rail-routes.js";

export function createStationBrowser(metro, stations, chooseStation, showCity, distanceMeters, chooseHome) {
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
  let active = routes.find((route) => route.line === "2") || routes[0];
  if (!active) return null;
  const served = [...new Set(routes.flatMap((route) => route.stations))];
  const home = chooseHome(served);
  const homeRoute = active.stations.includes(home) ? active : routes.find((route) => route.stations.includes(home));
  active = homeRoute;
  let current = home;

  for (const route of routes) {
    const branched = routes.filter((other) => other.line === route.line).length > 1;
    const name = branched ? route.label + " · " + route.stations[0].name + "—" + route.stations.at(-1).name : route.label;
    lines.add(new Option(name, String(route.relation)));
  }
  function paintRoute() {
    lines.value = String(active.relation);
    stationSelect.replaceChildren(...active.stations.map((station) => new Option(station.name, station.name)));
    const color = colors.get(active.line) || "#98c844";
    panel.style.setProperty("--route-color", color);
    const [r, g, b] = color.slice(1).match(/../g).map((n) => {
      const c = parseInt(n, 16) / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    const light = .2126 * r + .7152 * g + .0722 * b;
    panel.style.setProperty("--route-ink", light > .22 ? "#111b13" : "#fff");
    document.getElementById("rail-number").textContent = active.line;
  }
  function paintStops() {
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
    stationSelect.value = current.name;
    document.getElementById("rail-name").textContent = current.name;
  }
  function openStation(station) {
    if (station) chooseStation(station);
  }
  track.addEventListener("click", (event) => {
    const name = event.target.closest("[data-station]")?.dataset.station;
    if (name) openStation(active.stations.find((station) => station.name === name));
  });
  stationSelect.addEventListener("change", () => openStation(active.stations[stationSelect.selectedIndex]));
  lines.addEventListener("change", () => {
    active = routes.find((route) => String(route.relation) === lines.value);
    const closest = active.stations.reduce((best, station) =>
      distanceMeters(current.coordinates, station.coordinates) < distanceMeters(current.coordinates, best.coordinates) ? station : best);
    paintRoute();
    openStation(closest);
  });
  document.getElementById("rail-city").addEventListener("click", showCity);
  reopen.addEventListener("click", () => openStation(current));
  paintRoute();
  paintStops();
  function sync(origin, summary) {
    const matches = origin?.type === "地铁站";
    const findStation = (route) => matches && route.stations.find((s) => s.name === origin.name
      && distanceMeters(s.coordinates, origin.coordinates) < 150);
    const route = findStation(active) ? active : matches && routes.find(findStation);
    panel.hidden = false;
    panel.dataset.active = String(Boolean(route));
    reopen.hidden = Boolean(route);
    const count = document.getElementById("rail-count");
    if (!route) {
      count.textContent = "选择车站查看附近餐厅";
      return;
    }
    if (active !== route) { active = route; paintRoute(); }
    current = findStation(active);
    paintStops();
    count.textContent = "沿线吃饭 · " + summary;
  }
  function openHome(initial = false) {
    active = homeRoute;
    paintRoute();
    chooseStation(home, initial);
  }
  return { sync, openHome };
}
