import { animateElement, turnTicket } from "./motion.js?v=1";
import { playCue } from "./sounds.js?v=1";

export function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text != null) item.textContent = text;
  return item;
}

export function graphic(id, className = "icon") {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  const shape = document.createElementNS(ns, "use");
  shape.setAttribute("href", "#" + id);
  svg.append(shape);
  return svg;
}

const foodArt = [
  [/热狗/, "hotdog"], [/海胆饺子|水饺|包子|锅贴/, "dumpling"],
  [/烘焙|糕点|贝果|肉桂卷|面包/, "bread"], [/甜品|甜点|炒冰|松饼/, "sweet"],
  [/塔可|卷饼|沙威玛|烤肉卷/, "wrap"], [/菌菇锅|火锅|麻辣烫/, "pot"],
  [/披萨/, "pizza"], [/三明治/, "sandwich"], [/汉堡|炸鸡堡/, "burger"],
  [/面|米线|牛肉粉/, "noodles"], [/海鲜|寿司|手卷/, "fish"],
  [/烧烤|烤肉|炭烤|牛排|韩餐|手抓羊肉|烤羊肉/, "grill"]
];

export function cuisineArt(place) {
  const keywords = [place.cuisine, place.dishes?.split("、")[0]];
  const kind = keywords.map((value) => foodArt.find(([match]) => match.test(value))?.[1]).find(Boolean) || "rice";
  return graphic("art-" + kind, "cuisine-art art-" + kind);
}

export function link(label, href) {
  const item = node("a", "", label);
  item.href = href;
  item.target = "_blank";
  item.rel = "noopener";
  return item;
}

export function videoUrl(place, time) {
  const url = new URL(`https://www.bilibili.com/video/${place.video}/`);
  if (Number.isFinite(time)) url.searchParams.set("t", time);
  return url.href;
}

export function timecode(seconds) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export function navigation(place) {
  return place.mapUrl || `https://uri.amap.com/search?keyword=${encodeURIComponent(place.name + " " + place.address)}&city=%E4%B8%8A%E6%B5%B7`;
}

export function isCreatorPrice(item) {
  return item.source === "description" || item.source === "comment";
}

export function distanceLabel(distance) {
  if (distance < 10) return "约 10 米内";
  if (distance < 1000) return `${Math.round(distance / 10) * 10} 米`;
  return `${(distance / 1000).toFixed(1)} 公里`;
}

function primaryAmount(place) {
  return place.prices.find((item) => item.source === "video") || place.prices.find(isCreatorPrice) || place.prices[0];
}

function amountText(amount) {
  const value = String(amount.value).trim();
  return value.replace(/^(约|超过)?\s*(.*)$/, (_, qualifier, number) => (qualifier ? qualifier + " " : "") + "¥" + number);
}

function priceSource(amount) {
  switch (amount.source) {
    case "video": return "视频 " + timecode(amount.time);
    case "description": return "作者简介";
    case "comment": return "作者回复";
    default: return "外部参考";
  }
}

function amountLink(place, amount) {
  return link(priceSource(amount), amount.url || videoUrl(place, amount.time));
}

export function dishLine(place, showLink = true) {
  const amount = primaryAmount(place);
  const line = node("span", "dish-line");
  if (amount) {
    const dish = node("span", "priced-dish", amount.dish + " ");
    dish.append(node("strong", "", amountText(amount) + "/" + amount.unit));
    line.append(dish);
    if (showLink) line.append(amountLink(place, amount));
    if (amount.source !== "video") line.dataset.source = priceSource(amount);
  } else {
    line.append(node("span", "", place.dishes || place.cuisine), node("small", "", "价格待核对"));
  }
  return line;
}

function filmMoments(place) {
  const moments = new Map();
  function at(time, url) {
    const key = url || videoUrl(place, time);
    if (!moments.has(key)) moments.set(key, { time, url: key, prices: [] });
    return moments.get(key);
  }
  if (Number.isFinite(place.time) && place.where) at(place.time).where = place.where;
  for (const amount of place.prices) {
    if (amount.source === "video" && Number.isFinite(amount.time)) at(amount.time, amount.url).prices.push(amount);
  }
  return [...moments.values()].sort((a, b) => a.time - b.time);
}

function makeFilm(place) {
  const moments = filmMoments(place);
  if (!moments.length) return null;
  const film = node("section", "film-strip");
  film.setAttribute("aria-label", "探店分镜");
  const frame = node("div", "film-frame");
  frame.setAttribute("aria-live", "polite");
  const strip = node("div", "film-cuts");
  strip.setAttribute("role", "group");
  strip.setAttribute("aria-label", "选择原片时刻");
  const controls = moments.map((moment, index) => {
    const kind = moment.prices.length ? "菜价" : "探店线索";
    const button = node("button", "", timecode(moment.time) + "　" + kind);
    button.type = "button";
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      playCue("tick");
      show(index);
      animateElement(frame, [
        { transform: "translateY(-6px)", opacity: .68 },
        { transform: "none", opacity: 1 }
      ], { duration: 180 });
      film.closest(".selection-panel").scrollTop = 0;
    });
    return button;
  });
  function show(index) {
    const moment = moments[index];
    const tag = node("div", "film-heading");
    tag.append(node("small", "", "探店分镜"), node("time", "", timecode(moment.time)));
    const content = [tag];
    if (moment.where) content.push(node("p", moment.prices.length ? "film-caption" : "film-title", moment.where));
    for (const item of moment.prices) {
      content.push(node("p", "film-title", item.dish), node("p", "film-price", amountText(item) + "/" + item.unit));
    }
    content.push(link("从 " + timecode(moment.time) + " 看原片 ↗", moment.url));
    frame.replaceChildren(...content);
    for (const [i, button] of controls.entries()) button.setAttribute("aria-pressed", String(i === index));
  }
  film.append(frame);
  if (controls.length > 1) {
    strip.append(...controls);
    film.append(strip);
  }
  show(0);
  return film;
}

function ticketSources(place) {
  const section = node("div", "ticket-sources");
  const otherPrices = place.prices.filter((amount) => amount.source !== "video");
  if (otherPrices.length) {
    section.append(node("h3", "", "其他价格出处"));
    const list = node("ul");
    for (const amount of otherPrices) {
      const row = node("li", "", amount.dish + " " + amountText(amount) + "/" + amount.unit + " · ");
      row.append(link(amount.label || priceSource(amount), amount.url || videoUrl(place)));
      list.append(row);
    }
    section.append(list);
  }
  if (place.note) section.append(node("p", "ticket-note", place.note));
  if (place.dishes) section.append(node("p", "ticket-note", "本期菜品 · " + place.dishes));
  if (place.sources?.length) {
    const details = node("details", "proof");
    const list = node("ul");
    for (const entry of place.sources) {
      const row = node("li");
      row.append(link(entry.label, entry.url));
      list.append(row);
    }
    details.append(node("summary", "", "查看核对出处（" + place.sources.length + "）"), list);
    section.append(details);
  }
  return section;
}

export function makeTicket({ place, distance, rank }, originName, wishes) {
  const ticket = node("article", "food-ticket");
  ticket.dataset.place = place.id;
  const paper = node("div", "ticket-paper");
  const top = node("header", "ticket-overline");
  const districtLabel = place.district ? " · " + place.district : "";
  const sideLabel = node("span", "ticket-label", "上海饭票" + districtLabel);
  top.append(graphic("i-ticket"), sideLabel);
  const stamp = node("span", "wish-stamp", "想吃");
  stamp.dataset.wishStamp = place.id;
  stamp.hidden = !wishes.has(place.id);
  top.append(stamp);

  const front = node("section", "ticket-face ticket-front");
  const name = node("h2", "ticket-name", place.name);
  const amount = primaryAmount(place);
  const title = node("div", "ticket-title");
  title.append(name, cuisineArt(place));
  front.append(title, node("p", "ticket-dish", amount?.dish || place.dishes || place.cuisine));
  if (amount) {
    const price = node("div", "ticket-amount");
    price.append(node("strong", "", amountText(amount)), node("span", "", "/" + amount.unit), amountLink(place, amount));
    front.append(price);
  } else {
    front.append(node("p", "ticket-unknown", "价格待核对"));
  }
  const address = node("div", "ticket-address");
  if (place.approximate || !place.coords || place.status) {
    const statuses = [place.status, place.approximate ? "大致位置" : !place.coords ? "点位待核对" : ""].filter(Boolean);
    address.append(node("small", "place-status", statuses.join(" · ")));
  }
  if (place.address) {
    address.append(graphic("i-pin"), node("span", "", place.address));
    if (place.status !== "旧址") address.append(link("高德地图 ↗", navigation(place)));
  }
  front.append(address);

  const back = node("section", "ticket-face ticket-back");
  back.hidden = true;
  const film = makeFilm(place);
  if (film) back.append(film);
  else back.append(node("h3", "ticket-back-title", "原片与出处"), link("看本期原片 ↗", videoUrl(place)));
  back.append(ticketSources(place));

  const stub = node("footer", "ticket-stub");
  const date = node("div");
  const published = node("time", "", place.date.replaceAll("-", "."));
  published.dateTime = place.date;
  date.append(node("small", "", "视频发布"), published);
  const location = node("div");
  if (Number.isFinite(distance)) {
    const hint = [originName, rank && "附近第 " + rank + " 家"].filter(Boolean).join(" · ");
    const meters = distanceLabel(distance);
    const qualifier = place.approximate && !meters.startsWith("约") ? "约 " : "";
    location.append(node("small", "", hint), node("strong", "", "直线 " + qualifier + meters));
  } else {
    location.append(node("small", "", "菜系"), node("strong", "", place.cuisine || "待核对"));
  }
  stub.append(date, location);
  paper.append(top, front, back, stub);

  const actions = node("div", "ticket-actions");
  const save = node("button", "ticket-save");
  save.type = "button";
  save.dataset.wishButton = place.id;
  save.setAttribute("aria-pressed", String(wishes.has(place.id)));
  save.textContent = wishes.has(place.id) ? "已收进想吃" : "收进想吃";
  save.addEventListener("click", () => wishes.toggle(place.id));
  const flip = node("button", "ticket-flip");
  const flipLabel = node("span", "", "翻看出处");
  flip.append(graphic("i-reset"), flipLabel);
  flip.type = "button";
  flip.setAttribute("aria-expanded", "false");
  flip.addEventListener("click", () => {
    const open = flip.getAttribute("aria-expanded") !== "true";
    playCue("turn");
    flipLabel.textContent = open ? "翻回票面" : "翻看出处";
    flip.setAttribute("aria-expanded", String(open));
    const panel = ticket.closest(".selection-panel");
    panel.scrollTop = 0;
    turnTicket(paper, open, () => {
      if (flip.getAttribute("aria-expanded") !== String(open)) return;
      back.hidden = !open;
      front.hidden = open;
      sideLabel.textContent = open ? "票背 · 原片出处" : "上海饭票" + districtLabel;
      panel.scrollTop = 0;
    });
  });
  actions.append(save, flip);
  ticket.append(paper, actions);
  return ticket;
}
