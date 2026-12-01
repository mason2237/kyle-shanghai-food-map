const explorer = document.querySelector(".explorer");
const mobile = window.matchMedia("(max-width: 760px)");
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
