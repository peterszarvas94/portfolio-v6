// Expand inside the page so links, history, and browser controls stay available.
export function setupFullscreen(stage, onChange) {
  const button = stage.querySelector("#expand");
  const field = stage.querySelector(".field");
  const toolbar = stage.querySelector(".coordinates");
  const background = document.querySelectorAll(
    "body > header, body > footer, main > :not(.stage)",
  );
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let animations = [];

  function sync(animate = true) {
    const expanded = new URL(location.href).searchParams.has("fullscreen");
    if (expanded === stage.hasAttribute("data-full")) return;
    const from = field.getBoundingClientRect();
    const grid = getComputedStyle(field);
    const gridX = parseFloat(grid.backgroundPositionX);
    const gridY = parseFloat(grid.backgroundPositionY);
    for (const animation of animations) animation.cancel();
    animations = [];
    stage.removeAttribute("data-resizing");
    stage.toggleAttribute("data-full", expanded);
    const duration = animate && !reduced.matches ? 900 : 0;
    onChange(duration);
    for (const el of background) el.inert = expanded;
    button.title = expanded ? "Exit fullscreen" : "Fullscreen";
    button.setAttribute("aria-label", button.title);
    if (!duration) return;

    const to = field.getBoundingClientRect();
    const dx = from.x - to.x,
      dy = from.y - to.y;
    const frame = field.parentElement;
    const step = parseFloat(
      getComputedStyle(frame).getPropertyValue("--grid-step"),
    );
    // Keep the original lattice in screen coordinates while its visible bounds change.
    const phase = (value) => ((value % step) + step) % step;
    frame.style.setProperty("--grid-x", `${phase(gridX + dx)}px`);
    frame.style.setProperty("--grid-y", `${phase(gridY + dy)}px`);
    const timing = { duration, easing: "ease-in-out" };
    stage.setAttribute("data-resizing", "");
    const reveal = field.animate(
      [
        {
          width: `${from.width}px`,
          height: `${from.height}px`,
          transform: `translate(${dx}px,${dy}px)`,
          backgroundPosition: `${gridX}px ${gridY}px`,
        },
        {
          width: `${to.width}px`,
          height: `${to.height}px`,
          transform: "none",
          backgroundPosition: `${gridX + dx}px ${gridY + dy}px`,
        },
      ],
      timing,
    );
    reveal.onfinish = () => stage.removeAttribute("data-resizing");
    animations.push(reveal);
    for (const el of [
      toolbar,
      frame.querySelector(".registration"),
      stage.querySelector(".zoom-hud"),
    ]) {
      animations.push(
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 320,
          delay: 260,
          fill: "backwards",
        }),
      );
    }
    if (!expanded)
      for (const el of stage.querySelectorAll("article,.status")) {
        animations.push(el.animate([{ opacity: 0 }, { opacity: 1 }], timing));
      }
  }

  function leave() {
    if (!stage.hasAttribute("data-full")) return;
    if (history.state?.sceneFullscreen) {
      history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete("fullscreen");
    history.replaceState(history.state, "", url);
    sync();
  }

  button.addEventListener("click", () => {
    if (stage.hasAttribute("data-full")) {
      leave();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set("fullscreen", "1");
    history.pushState({ sceneFullscreen: true }, "", url);
    sync();
  });
  addEventListener("popstate", () => sync());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") leave();
  });
  sync(false);
}
