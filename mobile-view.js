const explorer = document.querySelector(".explorer");
const mobile = window.matchMedia("(max-width: 760px), (max-width: 1000px) and (max-height: 540px) and (pointer: coarse)");
const viewButtons = [...document.querySelectorAll("[data-mobile-target]")];
const get = (id) => document.getElementById(id);
let opener;
let ticketReturn;

function activeTarget(view) {
  return view === "directory" ? "nearby" : view;
}

function showView(view, focusHeading = false) {
  explorer.dataset.mobileView = view;
  for (const button of viewButtons) {
    button.setAttribute("aria-expanded", String(button.dataset.mobileTarget === activeTarget(view)));
  }
  get("map").inert = mobile.matches && view !== "map";
  document.dispatchEvent(new CustomEvent("mobile-view-changed", { detail: view }));
  if (focusHeading) get(view === "directory" ? "directory-title" : view + "-title")?.focus({ preventScroll: true });
}

function dismissView() {
  showView("map");
  opener?.focus({ preventScroll: true });
}

for (const button of viewButtons) {
  button.addEventListener("click", () => {
    const target = button.dataset.mobileTarget;
    if (activeTarget(explorer.dataset.mobileView) === target) return dismissView();
    opener = button;
    const view = target === "nearby" && get("origin-panel").hidden ? "directory" : target;
    showView(view, true);
  });
}

for (const button of document.querySelectorAll("[data-dismiss-view]")) button.addEventListener("click", dismissView);
get("sheet-directory").addEventListener("click", () => showView("directory", true));

document.addEventListener("map-directory-requested", () => {
  if (mobile.matches) {
    opener = viewButtons[0];
    showView("directory", true);
  }
});
document.addEventListener("map-origin-selected", (event) => {
  if (!mobile.matches) return;
  get("origin-search").blur();
  if (event.detail.fromRail && explorer.dataset.mobileView === "rail" && event.detail.mapAvailable) return;
  showView(event.detail.mapAvailable ? "map" : "directory");
});
document.addEventListener("map-view-requested", () => {
  ticketReturn = null;
  if (mobile.matches) showView("map");
});
document.addEventListener("map-restaurant-selected", () => {
  if (!mobile.matches) return;
  const view = explorer.dataset.mobileView;
  ticketReturn = view === "nearby" || view === "directory" ? { view, trigger: document.activeElement } : null;
  showView("map");
});
document.addEventListener("map-ticket-closed", () => {
  if (!mobile.matches) return;
  if (ticketReturn) {
    const { view, trigger } = ticketReturn;
    const panel = get(view === "directory" ? "directory-panel" : "nearby-sheet");
    const returnToRow = panel.contains(trigger);
    showView(view, !returnToRow);
    if (returnToRow) trigger.focus({ preventScroll: true });
    ticketReturn = null;
  } else {
    viewButtons[0].focus({ preventScroll: true });
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !mobile.matches || explorer.dataset.mobileView === "map"
      || get("wish-dialog").open || document.activeElement === get("origin-search")) return;
  dismissView();
});

function syncViewport() {
  const extras = get("header-extras");
  (mobile.matches ? get("tools-extras") : document.querySelector(".header-actions")).append(extras);
  showView("map");
}
mobile.addEventListener("change", syncViewport);
syncViewport();
