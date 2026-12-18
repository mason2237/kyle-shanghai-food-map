export const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const activeEffects = new Map();

// Keep at most one brief animation on a particular element, even on rapid taps.
export function animateElement(element, frames, options = {}) {
  const previous = activeEffects.get(element);
  if (previous) {
    previous.onfinish = null;
    previous.cancel();
  }
  if (!element?.animate || reduceMotion.matches) return null;
  const animation = element.animate(frames, {
    duration: 260, easing: "cubic-bezier(.2,.8,.2,1)", ...options
  });
  activeEffects.set(element, animation);
  const release = () => {
    if (activeEffects.get(element) === animation) activeEffects.delete(element);
  };
  animation.addEventListener("finish", release);
  animation.addEventListener("cancel", release);
  return animation;
}

reduceMotion.addEventListener("change", () => {
  if (reduceMotion.matches) {
    for (const animation of activeEffects.values()) animation.finish();
  }
});

export function revealTicket(panel) {
  const sideways = panel.clientHeight >= panel.parentElement.clientHeight - 4;
  const start = sideways ? "translateX(-32px)" : "translateY(36px)";
  animateElement(panel, [
    { transform: start, opacity: .45 },
    { transform: "none", opacity: 1 }
  ], { duration: 230 });
}

export function turnTicket(paper, opening, showSide) {
  const direction = opening ? -1 : 1;
  const edge = (sign) => "perspective(1050px) scale(.92) rotateY(" + sign * 84 + "deg)";
  const out = animateElement(paper, [
    { transform: "none", filter: "brightness(1)" },
    { transform: edge(direction), filter: "brightness(.84)" }
  ], { duration: 120, easing: "ease-in" });
  if (!out) return showSide();
  // Swap the real faces edge-on, so links and assistive technology see only one.
  out.onfinish = () => {
    if (!paper.isConnected) return;
    showSide();
    animateElement(paper, [
      { transform: edge(-direction), filter: "brightness(.84)" },
      { transform: "none", filter: "brightness(1)" }
    ], { duration: 195, easing: "cubic-bezier(.16,.72,.32,1)" });
  };
}
