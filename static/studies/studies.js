import { globe, chipCenter } from "./forms.js";
import { createRenderer } from "./webgl.js";
import { palette, satellites, lens, circuit } from "./scene-settings.js";
import { setupFullscreen } from "./fullscreen.js";
import { accentDots } from "./accents.js";

const versionSelect = document.querySelector("#portfolio-version");
versionSelect.addEventListener("change", () => {
  const destination = versionSelect.value;
  versionSelect.selectedIndex = 0;
  location.assign(destination);
});

for (const link of document.links) {
  if (
    (link.protocol === "https:" || link.protocol === "http:") &&
    (link.origin !== location.origin || link.pathname === "/resume.pdf")
  ) {
    link.target = "_blank";
    link.relList.add("noopener");
  }
}

const studies = [
  {
    slug: "event-horizon",
    name: "About",
    type: "Schwarzschild lens",
    pitch: -0.12,
    color: "#c7b9a2",
    action: ["Pull", "Orbit"],
    modes: ["Orbiting", "Feeding"],
  },
  {
    slug: "gravity",
    name: "Projects",
    type: "Gravity well",
    color: "#ffa463",
    action: ["Loosen", "Gather"],
    modes: ["Gathered", "Loose"],
  },
  {
    slug: "relay",
    name: "Open Source",
    type: "Orbital atlas",
    color: palette.ocean,
    action: ["Launch", "Recall"],
    modes: ["Atlas", "Satellites"],
  },
  {
    slug: "echo",
    name: "Experience",
    type: "Wave field",
    color: "#c29bff",
    action: ["Harmonize", "Release"],
    modes: ["Free waves", "Harmonic"],
  },
  {
    slug: "chip",
    name: "Lab",
    type: "Exploded chip",
    color: "#b6e89a",
    action: ["Assemble", "Separate"],
    modes: ["Exploded", "Assembled"],
  },
  {
    slug: "library",
    name: "Library",
    type: "Solar nebula",
    color: palette.atlasIce,
    pitch: -0.65,
    action: ["Form", "Disperse"],
    modes: ["Nebula", "Solar system"],
  },
];
let angle = 0,
  pitch = 0,
  drag = null;
let zoom = 1;
const $ = (selector) => document.querySelector(selector);
const tau = Math.PI * 2;
let seed = 41;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const grains = Array.from({ length: 6800 }, () => [
  random() * tau,
  random() * tau,
  random(),
  random(),
]);
const launchSites = [];
for (let start = 0; start < grains.length; start += satellites.stride) {
  const end = Math.min(start + satellites.stride, grains.length);
  for (let i = start; i < end; i++) {
    // Choose a land point visible at base detail.
    if (i % 8 < 4 && globe(grains[i], i)[3] > 0) {
      launchSites.push(i);
      break;
    }
  }
}
let gpu = null;
const number = (i) => String(i + 1).padStart(2, "0");
let morphing = false,
  morphStart = 0,
  morphDuration = 0.8,
  painted = false;
let blendFrom = 0,
  blendStart = 0;
// Radial travel stops when weakened. The orbital clock keeps running.
let inflow = 0;
let satelliteTime = 0;
let sunTime = 0;
let chipCycle = 0;

function actionBlend() {
  const target = Number(alternate);
  if (paused) return target;
  const duration = studies[index].slug === "relay" ? 1.6 : 0.8;
  const progress = Math.min(1, (time - blendStart) / duration);
  return (
    blendFrom + (target - blendFrom) * progress * progress * (3 - 2 * progress)
  );
}

function draw(canvas, index, time, alternate, mini = false) {
  if (!gpu) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const vortex = studies[index].slug === "event-horizon";
  const ratio = devicePixelRatio;
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const study = studies[index];
  const unit =
    Math.min(w / 3.5, h / (vortex ? 3.5 : mini ? 2.45 : 2.9)) *
    (mini ? 1 : zoom);
  const progress =
    mini || !morphing ? 1 : Math.min(1, (time - morphStart) / morphDuration);
  const mix = progress * progress * (3 - 2 * progress);
  const yaw = mini ? 0 : angle;
  const tilt = mini ? (study.pitch ?? 0) : pitch;
  const state =
    mini || study.slug === "gravity" ? Number(alternate) : actionBlend();
  const center = study.slug === "chip" ? chipCenter(yaw, tilt, state) : [0, 0];
  // Negative phase keeps every trace dark until both plates make contact.
  const clock =
    study.slug === "chip"
      ? alternate && state === 1
        ? chipCycle
        : -1
      : study.slug === "relay"
        ? satelliteTime
        : time;
  const particleSize = mini ? 1 : 1.9;
  const detail = mini ? 0 : Math.max(0, (zoom - 1) / (maxZoom - 1));
  const rs = lens.radius * (1 + lens.strengthGain * state);
  const fade = Math.max(0, (mix - 0.72) / 0.28);
  const view = {
    yaw,
    cy: Math.cos(yaw),
    sy: Math.sin(yaw),
    cp: Math.cos(tilt),
    sp: Math.sin(tilt),
    detail,
    unit,
    center,
    rs,
    time,
    state,
    fade: fade * fade * (3 - 2 * fade),
    inflow: mini ? 0 : inflow,
    sunTime: mini ? 0 : sunTime,
    satelliteTime,
  };
  gpu.draw(canvas, {
    accentCount:
      mini || !fade ? 0 : accentDots(study.slug, view, launchSites, grains),
    paused,
    w,
    h,
    unit,
    particleSize,
    detail,
    index,
    time: clock,
    state,
    view,
    mini,
    mix,
    center,
  });
  if (!mini) {
    painted = true;
    if (progress === 1) morphing = false;
  }
}

let index = 0,
  alternate = false,
  time = 0,
  frame = 0,
  last = 0;
const preference = matchMedia("(prefers-reduced-motion: reduce)");
let paused = preference.matches;
const pageNames = {
  "event-horizon": "",
  gravity: "projects",
  relay: "opensource",
  echo: "experience",
  chip: "lab",
  library: "library",
};
const compactNames = [
  "About",
  "Projects",
  "Open Source",
  "Work",
  "Lab",
  "Library",
];
const cards = studies.map((study, i) => {
  const card = document.createElement("a");
  card.href = "/" + pageNames[study.slug];
  card.style.setProperty("--accent", study.color);
  card.innerHTML = `<div class="thumb"><canvas aria-hidden="true"></canvas><span>${number(i)}</span></div><div class="card-caption"><span class="full-name">${study.name}</span><span class="compact-name">${compactNames[i]}</span></div>`;
  $("nav").append(card);
  return card;
});
function render() {
  draw($("#scene"), index, time, alternate);
}
function animate(now) {
  if (last) {
    const { slug } = studies[index];
    const elapsed = Math.min(now - last, 100) / 1000;
    if (slug === "relay" && alternate && actionBlend() === 1)
      satelliteTime += elapsed;
    if (slug === "chip" && alternate && actionBlend() === 1)
      chipCycle = (chipCycle + elapsed * circuit.speed) % 1;
    if (slug === "event-horizon" && alternate)
      inflow += (elapsed * actionBlend()) / lens.feedingPeriod;
    time += elapsed;
    // Dragging holds the stellar surface and its flares, not the orbits.
    if (!drag || slug !== "library") sunTime += elapsed;
    if (!drag) angle = (angle + elapsed * (index === 0 ? 0.065 : 0.15)) % tau;
  }
  last = now;
  render();
  frame = requestAnimationFrame(animate);
}
function motion() {
  cancelAnimationFrame(frame);
  last = 0;
  if (paused) {
    morphing = false;
    blendFrom = Number(alternate);
    render();
  }
  const motionButton = $("#motion");
  motionButton.title = paused ? "Play" : "Pause";
  motionButton.setAttribute("aria-label", motionButton.title);
  motionButton.classList.toggle("paused", paused);
  if (gpu && !paused && !document.hidden)
    frame = requestAnimationFrame(animate);
}
function select() {
  beginMorph();
  const url = new URL(location.href);
  let page = url.pathname.replace(/^\/|\/$/g, "");
  if (!Object.values(pageNames).includes(page) || !page) {
    const hash = url.hash === "#archive" ? "#library" : url.hash;
    const legacy = studies.find((s) => hash === "#" + s.slug);
    page = url.searchParams.get("page") ?? pageNames[legacy?.slug] ?? "";
    if (page === "archive") page = "library";
    if (!Object.values(pageNames).includes(page)) page = "";
    url.searchParams.delete("page");
    if (legacy) url.hash = "";
  }
  url.pathname = "/" + page;
  if (url.href !== location.href) history.replaceState(history.state, "", url);
  index = Math.max(
    0,
    studies.findIndex((s) => pageNames[s.slug] === page),
  );
  const study = studies[index];
  alternate = false;
  inflow = 0;
  for (const section of document.querySelectorAll("[data-page]"))
    section.hidden = section.dataset.page !== study.slug;
  document.title = `${study.name} — Peter Szarvas`;
  const canonical = document.querySelector('link[rel="canonical"]');
  canonical.href = new URL(url.pathname, canonical.href).href;
  blendFrom = 0;
  pitch = study.pitch ?? 0;
  drag = null;
  document.documentElement.style.setProperty("--accent", study.color);
  $("#type").textContent =
    `STUDY ${number(index)} / ${study.type.toUpperCase()}`;
  $("#title").textContent = study.name;
  $("#figure").textContent = number(index);
  $("#system").textContent = study.slug.toUpperCase();
  cards.forEach((card, i) => {
    if (i === index) card.setAttribute("aria-current", "true");
    else card.removeAttribute("aria-current");
  });
  controls();
}
function controls() {
  const study = studies[index];
  document.querySelectorAll("#scene-mode input").forEach((input, i) => {
    input.nextElementSibling.textContent = study.action[i];
    input.checked = (input.value === "alternate") === alternate;
  });
  $("#mode").textContent =
    "MODE / " + study.modes[Number(alternate)].toUpperCase();
  render();
}
function beginMorph(duration = 0.8) {
  morphing = painted && !paused;
  if (morphing) gpu.snapshot();
  morphStart = time;
  morphDuration = duration;
}
function toggleAction() {
  const { slug } = studies[index];
  if (slug !== "gravity") {
    blendFrom = actionBlend();
    if (slug === "chip") chipCycle = 0;
    if (slug === "relay" && blendFrom === 0) satelliteTime = 0;
    if (slug === "event-horizon" && blendFrom === 0) inflow = 0;
    blendStart = time;
  } else beginMorph();
  alternate = !alternate;
  if (paused) blendFrom = Number(alternate);
  controls();
}
$("#scene-mode").onchange = toggleAction;
const scene = $(".field");
const zoomInput = $("#zoom");
const pointers = new Map();
let pinch = null;
let zoomFrame = 0;
let lastZoomTime = 0;
let targetZoom = 1;
const zoomReading = $("#zoom-reading");
const minZoom = Number(zoomInput.min),
  maxZoom = Number(zoomInput.max);
function updateZoom(now) {
  // Follow the latest input continuously, independent of gesture or display frame rate.
  const elapsed = Math.max(0, now - lastZoomTime);
  lastZoomTime = now;
  zoom = targetZoom + (zoom - targetZoom) * Math.exp(-elapsed / 100);
  if (preference.matches || Math.abs(targetZoom - zoom) < 0.001)
    zoom = targetZoom;
  zoomReading.textContent = zoom.toFixed(2) + "×";
  zoomInput.parentElement.style.setProperty(
    "--zoom-position",
    (zoom - minZoom) / (maxZoom - minZoom),
  );
  if (paused || zoom === targetZoom) render();
  zoomFrame = zoom === targetZoom ? 0 : requestAnimationFrame(updateZoom);
}
function setZoom(value, immediate = false) {
  targetZoom = Math.min(maxZoom, Math.max(minZoom, value));
  zoomInput.value = targetZoom;
  zoomInput.setAttribute("aria-valuetext", targetZoom.toFixed(2) + "×");
  if (immediate || preference.matches) {
    cancelAnimationFrame(zoomFrame);
    zoom = targetZoom;
    updateZoom(performance.now());
  } else if (!zoomFrame && zoom !== targetZoom) {
    lastZoomTime = performance.now();
    zoomFrame = requestAnimationFrame(updateZoom);
  }
}
zoomInput.oninput = () => setZoom(zoomInput.valueAsNumber);
$("#zoom-reset").onclick = () => setZoom(1);
scene.addEventListener(
  "wheel",
  (event) => {
    if (!scene.closest("[data-full]") || event.ctrlKey || event.metaKey) return;
    const mode = event.deltaMode;
    if (!event.deltaY) return;
    let delta = event.deltaY;
    if (mode === WheelEvent.DOM_DELTA_LINE) delta *= 16;
    if (mode === WheelEvent.DOM_DELTA_PAGE) delta *= scene.clientHeight;
    event.preventDefault();
    setZoom(targetZoom * Math.exp(-delta * 0.002));
  },
  { passive: false },
);
function separation() {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
}
function startDrag(id, point) {
  drag = { id, x: point.x, y: point.y, angle, pitch };
}
scene.onpointerdown = (e) => {
  if (e.button !== 0 || pointers.size >= 2) return;
  if (
    pointers.size &&
    (!scene.closest("[data-full]") || e.pointerType !== "touch")
  )
    return;
  const point = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, point);
  scene.setPointerCapture(e.pointerId);
  if (pointers.size === 2) pinch = { distance: separation(), zoom: targetZoom };
  else startDrag(e.pointerId, point);
};
scene.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    setZoom((pinch.zoom * separation()) / pinch.distance);
    return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  morphing = false;
  angle = drag.angle + (e.clientX - drag.x) * 0.009;
  pitch = Math.max(
    -Math.PI / 2,
    Math.min(Math.PI / 2, drag.pitch - (e.clientY - drag.y) * 0.009),
  );
  render();
};
scene.onlostpointercapture = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  pinch = null;
  drag = null;
  for (const [id, point] of pointers) startDrag(id, point);
};
$("#motion").onclick = () => {
  paused = !paused;
  motion();
};
preference.onchange = () => {
  paused = preference.matches;
  motion();
};
history.scrollRestoration = "manual";
const scenePaths = new Set(Object.values(pageNames).map((page) => "/" + page));
document.addEventListener("click", (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const link = event.target.closest("a[href]");
  if (
    !link ||
    link.hasAttribute("download") ||
    (link.target && link.target !== "_self")
  )
    return;
  const url = new URL(link.href);
  if (
    url.origin !== location.origin ||
    !scenePaths.has(url.pathname.replace(/\/$/, "") || "/") ||
    url.hash
  )
    return;
  if (
    [...url.searchParams.keys()].some((key) => key !== "page") ||
    !Object.values(pageNames).includes(url.searchParams.get("page") || "")
  )
    return;
  event.preventDefault();
  if (url.href !== location.href) {
    history.pushState(null, "", url);
    select();
  }
});
addEventListener("popstate", () => {
  const url = new URL(location.href);
  if (
    url.hash ||
    url.pathname !== "/" + pageNames[studies[index].slug] ||
    url.searchParams.has("page")
  )
    select();
});
document.addEventListener("visibilitychange", motion);
function redraw() {
  cards.forEach((card, i) =>
    draw(card.querySelector("canvas"), i, 0, false, true),
  );
  render();
}
const canvas = $("#scene");
function unavailable() {
  cancelAnimationFrame(frame);
  gpu?.remove();
  gpu = null;
  painted = morphing = false;
  $(".stage").classList.add("unavailable");
}
function initialize() {
  try {
    gpu = createRenderer(canvas, grains, launchSites, studies);
    $(".stage").classList.remove("unavailable");
  } catch (error) {
    console.warn("WebGL2 initialization failed:", error);
    unavailable();
  }
}
canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  unavailable();
});
canvas.addEventListener("webglcontextrestored", () => {
  initialize();
  redraw();
  motion();
});
initialize();
new ResizeObserver(redraw).observe(document.body);
new ResizeObserver(render).observe($(".field"));
setupFullscreen($(".stage"), (duration) => {
  pointers.clear();
  pinch = null;
  drag = null;
  if (duration && studies[index].slug === "event-horizon" && alternate)
    morphing = false;
  else if (duration) beginMorph(duration / 1000);
  setZoom(1, !duration);
});
select();
motion();
