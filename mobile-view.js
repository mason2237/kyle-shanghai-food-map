const explorer = document.querySelector(".explorer");
const mobile = window.matchMedia("(max-width: 760px)");
const sheet = document.getElementById("nearby-sheet");
const sheetToggle = document.getElementById("sheet-toggle");
const viewButtons = [...document.querySelectorAll("[data-mobile-target]")];

function showView(view) {
  explorer.dataset.mobileView = view;
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.mobileTarget === view));
  }
}

for (const button of viewButtons) {
  button.addEventListener("click", () => showView(button.dataset.mobileTarget));
}

document.addEventListener("map-origin-selected", (event) => {
  if (!mobile.matches) return;
  document.getElementById("origin-search").blur();
  showView(event.detail.mapAvailable ? "map" : "directory");
});

document.addEventListener("map-restaurant-selected", () => {
  if (!mobile.matches || explorer.dataset.mobileView !== "directory") return;
  showView("map");
  viewButtons[0].focus({ preventScroll: true });
});

function setSheetExpanded(expanded) {
  sheet.classList.toggle("expanded", expanded);
  sheetToggle.setAttribute("aria-expanded", String(expanded));
}

sheetToggle.addEventListener("click", () => setSheetExpanded(!sheet.classList.contains("expanded")));
document.getElementById("sheet-directory").addEventListener("click", () => showView("directory"));
document.addEventListener("map-directory-requested", () => {
  if (mobile.matches) showView("directory");
});
document.addEventListener("map-origin-selected", (event) => {
  setSheetExpanded(Boolean(event.detail.fromRail && window.matchMedia("(min-height: 740px)").matches));
});

let swipeStart;
sheet.addEventListener("touchstart", (event) => {
  const touch = event.touches[0];
  swipeStart = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
}, { passive: true });

sheet.addEventListener("touchend", (event) => {
  if (!swipeStart) return;
  const touch = event.changedTouches[0];
  const dy = touch.clientY - swipeStart.y;
  const dx = touch.clientX - swipeStart.x;
  swipeStart = null;
  if (Math.abs(dy) < 35 || Math.abs(dy) <= Math.abs(dx)) return;
  if (dy < 0 && sheet.classList.contains("expanded")) showView("directory");
  else setSheetExpanded(dy < 0);
}, { passive: true });
sheet.addEventListener("touchcancel", () => { swipeStart = null; });
