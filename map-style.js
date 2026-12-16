export const center = [121.464, 31.228];
export const bounds = [[120.78, 30.66], [122.13, 31.91]];
export const featureCollection = (features = []) => ({ type: "FeatureCollection", features });
export const metroLayerIds = ["metro-outline", "metro-lines", "metro-stations", "metro-labels"];
export const foodLayers = ["food-single", "food-cluster", "food-cluster-text"];
export const stationLayers = ["metro-stations", "metro-labels"];

const localName = ["coalesce", ["get", "name:zh-Hans"], ["get", "name:zh"], ["get", "name"], ["get", "name:en"]];
const railWidth = ["interpolate", ["linear"], ["zoom"], 8, 1.85, 11, 2.5, 14, 3.7, 17, 4.8];
const isClass = (...kinds) => ["in", ["get", "class"], ["literal", kinds]];
const isLine = ["==", ["geometry-type"], "LineString"];
const isPoint = ["==", ["geometry-type"], "Point"];
const isMajor = isClass("motorway", "trunk", "primary", "secondary", "tertiary");
const isMinor = isClass("minor", "service", "track", "path");
const isSurface = ["!=", ["get", "brunnel"], "tunnel"];
const roundLine = { "line-join": "round", "line-cap": "round" };
const osmLayers = [
  { id: "land", type: "background", paint: { "background-color": "#f7f5ec" } },
  {
    id: "urban", type: "fill", source: "streets", "source-layer": "landuse",
    filter: isClass("residential", "commercial", "industrial"), paint: { "fill-color": "#eeede4", "fill-opacity": .75 }
  },
  {
    id: "wood", type: "fill", source: "streets", "source-layer": "landcover",
    filter: isClass("wood", "grass"), paint: { "fill-color": "#cfe6c9", "fill-opacity": .68 }
  },
  { id: "park", type: "fill", source: "streets", "source-layer": "park", paint: { "fill-color": "#cfe7cc", "fill-opacity": .8 } },
  { id: "water", type: "fill", source: "streets", "source-layer": "water", filter: isSurface, paint: { "fill-color": "#a9d9e5" } },
  {
    id: "waterway", type: "line", source: "streets", "source-layer": "waterway", filter: isSurface, minzoom: 11,
    paint: { "line-color": "#99cfde", "line-width": ["interpolate", ["linear"], ["zoom"], 11, .7, 16, 2] }
  },
  {
    id: "buildings", type: "fill", source: "streets", "source-layer": "building", minzoom: 14,
    paint: { "fill-color": "#dcded6", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, .23, 17, .8] }
  },
  {
    id: "minor-roads", type: "line", source: "streets", "source-layer": "transportation", minzoom: 12,
    filter: ["all", isLine, isMinor, isSurface], layout: roundLine,
    paint: { "line-color": "#fff", "line-width": ["interpolate", ["linear"], ["zoom"], 12, .55, 15, 2, 18, 9] }
  },
  {
    id: "major-outline", type: "line", source: "streets", "source-layer": "transportation",
    filter: ["all", isLine, isMajor, isSurface], layout: roundLine,
    paint: { "line-color": "#dfdacf", "line-width": ["interpolate", ["linear"], ["zoom"], 9, .5, 12, 2.5, 15, 5.6, 18, 20] }
  },
  {
    id: "major-roads", type: "line", source: "streets", "source-layer": "transportation",
    filter: ["all", isLine, isMajor, isSurface], layout: roundLine,
    paint: {
      "line-color": ["case", isClass("motorway", "trunk"), "#fff7e7", "#fff"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 9, .35, 12, 1.7, 15, 4.35, 18, 17.8]
    }
  }
];

const roadLabels = {
  id: "road-labels", type: "symbol", source: "streets", "source-layer": "transportation_name", minzoom: 12.7,
  filter: isMajor,
  layout: {
    "symbol-placement": "line", "text-field": localName, "text-font": ["Noto Sans Regular"],
    "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 16, 12, 18, 14],
    "symbol-spacing": 315
  },
  paint: { "text-color": "#686e6a", "text-halo-color": "#fff", "text-halo-width": 1 }
};

const placeLabels = {
  id: "locality-labels", type: "symbol", source: "streets", "source-layer": "place", minzoom: 6,
  filter: ["step", ["zoom"], isClass("city", "town"), 7, isClass("city", "town", "suburb", "borough"), 10, isClass("city", "town", "suburb", "neighbourhood", "quarter", "borough", "village")],
  layout: {
    "text-field": localName, "text-font": ["Noto Sans Bold"], "text-padding": 8,
    "text-variable-anchor": ["top", "bottom", "left", "right"], "text-radial-offset": .5,
    "text-size": ["interpolate", ["linear"], ["zoom"], 7, 12, 9, 12, 13, 13, 17, 15]
  },
  paint: { "text-color": "#546960", "text-halo-color": "#fffef9", "text-halo-width": 1.5 }
};

const metroLayers = [
  {
    id: "metro-outline", type: "line", source: "metro", filter: isLine, layout: roundLine,
    paint: { "line-color": "#fff", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2.3, 11, 3.5, 14, 5.5, 17, 7], "line-opacity": .88 }
  },
  {
    id: "metro-lines", type: "line", source: "metro", filter: isLine, layout: roundLine,
    paint: { "line-color": ["get", "color"], "line-width": railWidth, "line-opacity": ["interpolate", ["linear"], ["zoom"], 9, .64, 12, .77, 15, .87] }
  },
  {
    id: "metro-stations", type: "circle", source: "metro", filter: isPoint, minzoom: 10.2,
    paint: {
      "circle-color": "#fff",
      "circle-stroke-color": ["case", ["get", "transfer"], "#193e38", ["get", "color"]],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2, 12, 3, 14, ["case", ["get", "transfer"], 5, 3.7], 17, 4.7],
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 13, 1.6, 17, 2]
    }
  },
  {
    id: "metro-labels", type: "symbol", source: "metro", filter: isPoint, minzoom: 11.4,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Bold"],
      "text-variable-anchor": ["top", "bottom", "right", "left"],
      "text-radial-offset": .66,
      "text-padding": 3,
      "symbol-sort-key": ["case", ["get", "transfer"], 0, 1],
      "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 14, 12, 16, 14]
    },
    paint: { "text-color": "#203e38", "text-halo-color": "#fff", "text-halo-width": 1.7 }
  }
];

const overlayLayers = [
  {
    id: "cluster-halo", type: "circle", source: "restaurants", filter: ["has", "point_count"],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 23, 10, 25, 12, 29],
      "circle-color": "#e9401f", "circle-opacity": .2, "circle-blur": .18
    }
  },
  {
    id: "food-cluster", type: "circle", source: "restaurants", filter: ["has", "point_count"],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 16, 10, 18.5, 12, 22], "circle-color": "#dc3d20", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5, "circle-stroke-opacity": .97 }
  },
  {
    id: "food-cluster-text", type: "symbol", source: "restaurants", filter: ["has", "point_count"],
    layout: {
      "icon-image": "restaurant-cutlery", "icon-offset": [-9, 0], "icon-size": .86,
      "icon-allow-overlap": true, "icon-ignore-placement": true,
      "text-field": ["to-string", ["get", "point_count"]], "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 7, 13.5, 12, 15],
      "text-offset": ["step", ["zoom"], ["literal", [0, 0]], 11, ["literal", [.65, 0]]], "text-allow-overlap": true, "text-ignore-placement": true
    },
    paint: { "text-color": "#fff", "icon-opacity": ["step", ["zoom"], 0, 11, 1] }
  },
  {
    id: "food-single", type: "symbol", source: "restaurants", filter: ["!", ["has", "point_count"]],
    layout: {
      "icon-image": ["case", ["get", "closed"], "restaurant-closed-pin", ["get", "approximate"], "restaurant-approximate-pin", "restaurant-pin"],
      "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true,
      "icon-size": ["interpolate", ["linear"], ["zoom"], 7, .83, 9, .93, 14, 1, 17, 1.08]
    }
  },
  {
    id: "origin-halo", type: "circle", source: "origin",
    paint: {
      "circle-radius": 19, "circle-color": "#006e64", "circle-opacity": .24,
      "circle-stroke-color": "#006e64", "circle-stroke-opacity": .82, "circle-stroke-width": 1.4
    }
  }
];

export function mapStyle(clusterRadius = 32) {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      streets: { type: "vector", url: "https://tiles.openfreemap.org/planet/latest" },
      metro: { type: "geojson", data: featureCollection(), attribution: '地铁 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' },
      restaurants: { type: "geojson", data: featureCollection(), promoteId: "id", cluster: true, clusterMaxZoom: 16, clusterRadius },
      origin: { type: "geojson", data: featureCollection() }
    },
    layers: [...osmLayers, ...metroLayers.slice(0, 3), metroLayers[3], roadLabels, placeLabels, ...overlayLayers]
  };
}
