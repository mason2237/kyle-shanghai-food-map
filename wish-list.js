import { node, cuisineArt } from "./food-ticket.js?v=6";
import { animateElement } from "./motion.js?v=1";
import { playCue } from "./sounds.js?v=1";

export function createWishList(places, onSelect) {
  const prefix = "kyle-shanghai-food-map:wish:";
  const saved = new Set();
  const dialog = document.getElementById("wish-dialog");
  const list = document.getElementById("wish-items");
  const notice = document.getElementById("wish-storage");
  const opener = document.getElementById("wish-open");
  let storage;
  try {
    storage = window.localStorage;
    for (const id of places.keys()) {
      if (storage.getItem(prefix + id) === "1") saved.add(id);
    }
  } catch {
    storage = null;
  }

  function renderList() {
    const entries = [...places.values()].filter((place) => saved.has(place.id));
    const rows = entries.map((place) => {
      const row = node("li", "wish-row");
      const open = node("button", "wish-place");
      open.type = "button";
      const description = node("span");
      description.append(node("strong", "", place.name), node("small", "", [place.district, place.cuisine].filter(Boolean).join(" · ")));
      open.append(cuisineArt(place), description);
      open.addEventListener("click", () => {
        dialog.close();
        onSelect(place);
      });
      const remove = node("button", "text-button", "移出");
      remove.type = "button";
      remove.setAttribute("aria-label", "移出想吃：" + place.name);
      remove.addEventListener("click", () => {
        toggle(place.id);
        (list.querySelector(".wish-place") || document.getElementById("wish-close")).focus();
      });
      row.append(open, remove);
      return row;
    });
    list.replaceChildren(...(rows.length ? rows : [node("li", "wish-empty", "还没有想吃的店。打开一张饭票，点「收进想吃」就能在这里找到。")]));
  }

  function sync() {
    document.getElementById("wish-count").textContent = saved.size;
    opener.setAttribute("aria-label", "我的想吃，" + saved.size + " 家");
    notice.textContent = storage ? "收藏保存在当前浏览器。" : "此浏览器仅在本次打开时保留收藏。";
    for (const stamp of document.querySelectorAll("[data-wish-stamp]")) {
      stamp.hidden = !saved.has(stamp.dataset.wishStamp);
    }
    for (const button of document.querySelectorAll("[data-wish-button]")) {
      const active = saved.has(button.dataset.wishButton);
      button.textContent = active ? "已收进想吃" : "收进想吃";
      button.setAttribute("aria-pressed", String(active));
    }
    if (dialog.open) renderList();
  }

  function toggle(id) {
    if (!places.has(id)) return;
    const active = !saved.has(id);
    if (active) saved.add(id);
    else saved.delete(id);
    try {
      if (active) storage?.setItem(prefix + id, "1");
      else storage?.removeItem(prefix + id);
    } catch {
      storage = null;
    }
    sync();
    playCue(active ? "stamp" : "tick");
    animateElement(opener.querySelector(".icon"), [
      { transform: "scale(1)" }, { transform: "scale(1.35) rotate(-10deg)" }, { transform: "none" }
    ], { duration: 310 });
  }

  window.addEventListener("storage", (event) => {
    if (!storage || event.storageArea !== storage) return;
    if (event.key === null) saved.clear();
    else {
      if (!event.key.startsWith(prefix)) return;
      const id = event.key.slice(prefix.length);
      if (!places.has(id)) return;
      if (event.newValue === "1") saved.add(id);
      else saved.delete(id);
    }
    sync();
  });
  opener.addEventListener("click", () => {
    renderList();
    dialog.showModal();
  });
  document.getElementById("wish-close").addEventListener("click", () => dialog.close());
  sync();
  return { has: (id) => saved.has(id), toggle };
}
