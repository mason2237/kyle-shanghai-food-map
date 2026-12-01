import { bounds, center } from "./map-style.js";

const canonical = (value) => (value || "").normalize("NFKC").toLowerCase().replace(/[\s·.,，。()（）]/g, "");
const stationName = (value) => canonical(value).replace(/(?:地铁站|地铁|站)$/, "");

function candidates(catalog, text) {
  const input = canonical(text);
  const metroInput = stationName(text);
  if (!input) return [];
  return catalog.flatMap((item) => {
    const targets = item.type === "地铁站" && metroInput ? [input, metroInput] : [input];
    const keys = [item.name, ...(item.aliases || [])].map(canonical).filter(Boolean);
    const rank = Math.min(...keys.flatMap((key) => targets.map((target) =>
      key === target ? 0 : key.startsWith(target) ? 1 : key.includes(target) ? 2 : 3
    )));
    return rank < 3 ? [{ ...item, rank }] : [];
  }).sort((a, b) => a.rank - b.rank || a.name.length - b.name.length).slice(0, 8);
}

function withinBounds(coordinates) {
  if (coordinates?.length !== 2 || !coordinates.every(Number.isFinite)) return false;
  const [lng, lat] = coordinates;
  return lng >= bounds[0][0] && lng <= bounds[1][0] && lat >= bounds[0][1] && lat <= bounds[1][1];
}

async function geocode(query, signal) {
  const url = new URL("https://photon.komoot.io/api/");
  url.search = new URLSearchParams({
    q: query,
    bbox: bounds.flat().join(","),
    limit: "10",
    lon: center[0],
    lat: center[1],
    zoom: "11"
  });
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Photon returned HTTP ${response.status}`);
  const { features } = await response.json();
  return features.flatMap(({ geometry, properties }) => {
    const coordinates = geometry?.coordinates;
    if (geometry?.type !== "Point" || !withinBounds(coordinates) || (properties.countrycode && properties.countrycode.toLowerCase() !== "cn")) return [];
    const address = [properties.street, properties.housenumber].filter(Boolean).join(" ");
    const name = properties.name || address || properties.district || properties.city;
    if (!name) return [];
    const suburb = properties.district || properties.suburb;
    const context = [...new Set([address, suburb, properties.city || properties.state].filter((part) => part && part !== name))].join(" · ");
    return [{ name, coordinates, type: "地名", context }];
  });
}

function deduplicate(items) {
  return items.filter((item, index) => !items.slice(0, index).some((other) =>
    canonical(item.name) === canonical(other.name) &&
    Math.hypot(item.coordinates[0] - other.coordinates[0], item.coordinates[1] - other.coordinates[1]) < .002
  ));
}

export function locationSearch(onSelect) {
  const form = document.getElementById("origin-form");
  const input = document.getElementById("origin-search");
  const submit = document.getElementById("origin-submit");
  const results = document.getElementById("origin-results");
  const message = document.getElementById("search-message");
  const cache = new Map();
  let catalog = [];
  let options = [];
  let active = -1;
  let request;

  function setMessage(text) {
    message.textContent = text;
    message.hidden = !text;
    message.classList.toggle("with-results", options.length > 0);
  }

  function showOptions(matches) {
    options = matches;
    active = -1;
    input.removeAttribute("aria-activedescendant");
    results.hidden = !options.length;
    input.setAttribute("aria-expanded", String(!results.hidden));
    results.replaceChildren(...options.map((item, index) => {
      const option = document.createElement("div");
      option.id = `origin-option-${index}`;
      option.className = "origin-result";
      option.dataset.index = index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      const label = document.createElement("span");
      label.className = "result-type";
      label.textContent = item.type;
      const description = document.createElement("div");
      const name = document.createElement("strong");
      name.className = "result-name";
      name.textContent = item.name;
      description.append(name);
      if (item.context) {
        const details = document.createElement("small");
        details.className = "result-context";
        details.textContent = item.context;
        description.append(details);
      }
      option.append(label, description);
      return option;
    }));
  }

  function cancelRequest() {
    request?.abort();
    request = null;
    submit.disabled = false;
    submit.textContent = "搜索地名";
  }

  function clearSuggestions() {
    cancelRequest();
    showOptions([]);
    setMessage("");
  }

  function setValue(value) {
    clearSuggestions();
    input.value = value;
  }

  function choose(item) {
    setValue(item.name);
    onSelect(item);
  }

  function showLocal() {
    cancelRequest();
    setMessage("");
    showOptions(candidates(catalog, input.value));
  }

  input.addEventListener("input", (event) => {
    if (!event.isComposing) showLocal();
  });
  input.addEventListener("compositionend", showLocal);
  input.addEventListener("focus", () => {
    if (!options.length && !request) showLocal();
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      clearSuggestions();
      return;
    }
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(options[active]);
      return;
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      active = active < 0 ? (delta === 1 ? 0 : options.length - 1) : (active + delta + options.length) % options.length;
      for (const [index, option] of [...results.children].entries()) option.setAttribute("aria-selected", String(index === active));
      input.setAttribute("aria-activedescendant", results.children[active].id);
      results.children[active].scrollIntoView({ block: "nearest" });
    }
  });
  results.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") event.preventDefault();
  });
  results.addEventListener("click", (event) => {
    const option = event.target.closest("[data-index]");
    if (option) choose(options[Number(option.dataset.index)]);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".origin-search")) clearSuggestions();
  });
  form.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !event.relatedTarget.closest(".origin-search")) clearSuggestions();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = input.value.trim();
    clearSuggestions();
    if (!query) {
      setMessage("输入上海的地名、站名或街道门牌。");
      input.focus();
      return;
    }
    const local = candidates(catalog, query);
    const exact = local.filter((item) => item.rank === 0);
    if (exact.length === 1) return choose(exact[0]);
    if (exact.length > 1) {
      showOptions(exact);
      return;
    }
    const key = canonical(query);
    if (cache.has(key)) {
      const matches = deduplicate([...local, ...cache.get(key)]).slice(0, 10);
      showOptions(matches);
      if (!matches.length) setMessage("上海范围内没有找到这个地名。试试完整地名或地图选点。");
      return;
    }
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 8000);
    submit.disabled = true;
    submit.textContent = "搜索中…";
    try {
      const online = await geocode(query, controller.signal);
      if (request !== controller) return;
      if (cache.size >= 30) cache.delete(cache.keys().next().value);
      cache.set(key, online);
      const matches = deduplicate([...local, ...online]).slice(0, 10);
      showOptions(matches);
      if (!matches.length) setMessage("上海范围内没有找到这个地名。试试完整地名或地图选点。");
    } catch {
      if (request !== controller) return;
      showOptions(local);
      if (!local.length) setMessage("在线地名搜索暂时不可用。可以搜索地铁站，或在地图上选点。");
    } finally {
      clearTimeout(timeout);
      if (request === controller) cancelRequest();
    }
  });

  return {
    setCatalog(items) {
      catalog = items;
      if (document.activeElement === input && input.value && !request) showLocal();
    },
    setValue,
    clearSuggestions
  };
}
