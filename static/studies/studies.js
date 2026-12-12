import {
  horizon,
  diskColor,
  library,
  gravity,
  globe,
  satellitePoint,
  waveform,
  chip,
  chipCenter,
} from "./forms.js";
import {
  palette,
  satellites,
  lens,
  starCount,
  circuit,
} from "./scene-settings.js";
import { imageRadius } from "./schwarzschild.js";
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
    form: horizon,
    color: "#c7b9a2",
    action: ["Pull", "Orbit"],
    modes: ["Orbiting", "Feeding"],
  },
  {
    slug: "gravity",
    name: "Projects",
    type: "Gravity well",
    form: gravity,
    color: "#ffa463",
    action: ["Loosen", "Gather"],
    modes: ["Gathered", "Loose"],
  },
  {
    slug: "relay",
    name: "Open Source",
    type: "Orbital atlas",
    form: globe,
    color: palette.ocean,
    action: ["Launch", "Recall"],
    modes: ["Atlas", "Satellites"],
  },
  {
    slug: "echo",
    name: "Experience",
    type: "Wave field",
    form: waveform,
    color: "#c29bff",
    action: ["Harmonize", "Release"],
    modes: ["Free waves", "Harmonic"],
  },
  {
    slug: "chip",
    name: "Lab",
    type: "Exploded chip",
    form: chip,
    color: "#b6e89a",
    action: ["Assemble", "Separate"],
    modes: ["Exploded", "Assembled"],
  },
  {
    slug: "library",
    name: "Library",
    type: "Solar nebula",
    form: library,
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
    // Choose a land point visible at base detail in both renderers.
    if (i % 8 < 4 && globe(grains[i], i)[3] > 0) {
      launchSites.push(i);
      break;
    }
  }
}
const satelliteDots = launchSites.length * 8;
let gpu = null;
const stars = grains.slice(0, starCount);
const number = (i) => String(i + 1).padStart(2, "0");
const positions = new Float32Array((grains.length + satelliteDots) * 3);
let origin = null,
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
  const duration = studies[index].form === globe ? 1.6 : 0.8;
  const progress = Math.min(1, (time - blendStart) / duration);
  return (
    blendFrom + (target - blendFrom) * progress * progress * (3 - 2 * progress)
  );
}

// Keep all 128 gradient shades and the solid scene colors on one texture.
const atlas = document.createElement("canvas");
atlas.width = 16 * 160;
atlas.height = 16;
const sphereSprites = new Map();
function sphereSprite(color) {
  if (sphereSprites.has(color)) return sphereSprites.get(color);
  const sprite = sphereSprites.size * 16;
  const ctx = atlas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, sprite, 0);
  const light = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  light.addColorStop(0, "#fff");
  light.addColorStop(0.5, color);
  light.addColorStop(0.68, color);
  light.addColorStop(1, "transparent");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(8, 8, 8, 0, tau);
  ctx.fill();
  sphereSprites.set(color, sprite);
  return sprite;
}

function draw(canvas, index, time, alternate, mini = false) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const vortex = studies[index].form === horizon;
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
    mini || !origin ? 1 : Math.min(1, (time - morphStart) / morphDuration);
  const mix = progress * progress * (3 - 2 * progress);
  const yaw = mini ? 0 : angle;
  const tilt = mini ? (study.pitch ?? (vortex ? -0.12 : 0)) : pitch;
  const state =
    !mini &&
    (vortex ||
      study.form === globe ||
      study.form === waveform ||
      study.form === chip ||
      study.form === library)
      ? actionBlend()
      : Number(alternate);
  const center = study.form === chip ? chipCenter(yaw, tilt, state) : [0, 0];
  // Negative phase keeps every trace dark until both plates make contact.
  const clock =
    study.form === chip
      ? alternate && state === 1
        ? chipCycle
        : -1
      : study.form === globe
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
    interference:
      study.form === waveform ? Math.max(0, Math.cos(0.42 * time)) ** 6 : 0,
  };
  const accents = (paint) =>
    mini || !fade
      ? 0
      : accentDots(paint, study.slug, view, launchSites, grains);
  if (gpu) {
    gpu.draw(canvas, {
      accentCount: accents(null),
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
      if (progress === 1) origin = null;
    }
    return;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const accent = study.color;
  const rim = 2.598 * rs;
  for (const [a, b, size] of stars) {
    ctx.globalAlpha = size > 0.9 ? 0.6 : 0.32;
    let x = (a / tau) * w,
      y = (b / tau) * h;
    if (vortex) {
      const dx = x - w / 2,
        dy = y - h / 2,
        r2 = Math.max(1, dx * dx + dy * dy);
      const warp =
        0.5 * (Math.sqrt(1 + (4 * (rim * unit) ** 2) / r2) - 1) * mix;
      x += dx * warp;
      y += dy * warp;
    }
    ctx.drawImage(atlas, sphereSprite("#96ada6"), 0, 0, 16, 16, x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  const diameter = particleSize / unit;
  ctx.translate(w / 2, h / 2);
  ctx.scale(unit, unit);
  const haze = ctx.createRadialGradient(0, 0, 0.03, 0, 0, 1.7);
  haze.addColorStop(0, accent + "18");
  haze.addColorStop(1, accent + "00");
  ctx.fillStyle = haze;
  ctx.fillRect(-2, -2, 4, 4);
  function paint(x, y, color, opacity, scale) {
    const size = diameter * scale;
    ctx.globalAlpha = opacity;
    ctx.drawImage(
      atlas,
      sphereSprite(color),
      0,
      16,
      16,
      x - size / 2,
      y - size / 2,
      size,
      size,
    );
  }
  accents(paint);
  const { cy, sy, cp, sp } = view;
  const count = grains.length + (mini ? 0 : satelliteDots);
  let priorOrbit;
  for (let i = 0; i < count; i++) {
    const satellite = i >= grains.length;
    const seedIndex = satellite
      ? launchSites[Math.floor((i - grains.length) / 8)]
      : i;
    // Keep complete groups of four so the secondary lens images and chip edges survive.
    let visibility = satellite
      ? Number(study.form === globe) * Math.min(1, state * 12)
      : i % 8 < 4
        ? 1
        : Math.min(1, Math.max(0, detail * 2 - grains[i - (i % 4)][1] / tau));
    const offset = i * 3;
    if (!visibility && !(mix < 1 && origin[offset + 2])) {
      if (!mini) positions[offset + 2] = 0;
      continue;
    }
    if (mini && grains[i][3] < 0.5) continue;
    const grain = grains[seedIndex],
      light = grain[3];
    const secondary = !satellite && vortex && i % 4 === 3;
    const point =
      secondary && !mini
        ? priorOrbit
        : satellite
          ? satellitePoint(
              grain,
              globe(grain, seedIndex),
              i % 8,
              satelliteTime,
              state,
            )
          : study.form(
              secondary ? grains[i - 1] : grain,
              i,
              clock,
              state,
              view,
            );
    if (vortex && !satellite) priorOrbit = point;
    const [px, py, pz, shade, tint, airborne, alpha = 1] = point;
    const depth = pz * cy - px * sy;
    let x = px * cy + pz * sy - center[0];
    let y = py * cp - depth * sp - center[1];
    const cameraDepth = depth * cp + py * sp;
    let z = shade + 0.55 * cameraDepth;
    let color = tint;
    if (study.form === globe && !satellite) {
      const sun = -0.82 * x - 0.38 * y + 0.3 * cameraDepth;
      const day = Math.max(0, Math.min(1, (sun + 0.22) / 0.38));
      const city = shade > 0 && light > 0.75 - 0.18 * detail;
      visibility *=
        (city ? 1 : 0.13 + 0.87 * day) *
        Math.max(0, Math.min(1, (cameraDepth + 0.18) / 0.24));
      if (city) {
        if (day < 0.5) color = palette.city;
        z += 1 - day;
      }
    }
    if (vortex) {
      // Project the orbital tangent onto the viewing direction.
      const shift = (x * cp) / Math.sqrt(px * px + pz * pz);
      color = diskColor(tint + 0.19 * shift);
      z += 0.44 * shift;
      const separation = Math.sqrt(x * x + y * y);
      const sourceAngle = Math.atan2(separation, cameraDepth);
      // An aligned, strongly bent image sweeps around the rim faster than
      // a single point can resolve. Feather that crossing during infall.
      if (state && (secondary || cameraDepth < 0)) {
        const alignment = Math.min(
          1,
          Math.sin(sourceAngle) / lens.crossingWidth,
        );
        visibility *= 1 - state * (1 - alignment * alignment) ** 2;
      }
      const sweep = secondary ? tau - sourceAngle : sourceAngle;
      const impact = imageRadius(
        Math.sqrt(separation * separation + cameraDepth * cameraDepth),
        sweep,
        rs,
      );
      const scale = (secondary ? -impact : impact) / Math.max(separation, 1e-8);
      x *= scale;
      y *= scale;
      if (secondary) z -= 0.75;
      const screenX = x * 0.988 + y * 0.155;
      y = y * 0.988 - x * 0.155;
      x = screenX;
    }
    let opacity =
      airborne && cameraDepth < 0 && x * x + y * y < 1
        ? 0
        : Math.min(1, Math.max(0.09, 0.43 + 0.45 * z + 0.23 * light)) *
          visibility *
          alpha;
    if (mix < 1) {
      const startX = origin[offset] / unit;
      const startY = origin[offset + 1] / unit;
      const dx = x - startX,
        dy = y - startY;
      const bend = (0.48 + 0.65 * grain[2]) * mix * (1 - mix);
      x = startX + dx * mix - dy * bend;
      y = startY + dy * mix + dx * bend;
      opacity = origin[offset + 2] + (opacity - origin[offset + 2]) * mix;
    }
    if (!mini) {
      positions[offset] = x * unit;
      positions[offset + 1] = y * unit;
      positions[offset + 2] = opacity;
    }
    if (!opacity) continue;
    paint(
      x,
      y,
      color ?? (light > 0.91 ? palette.highlight : accent),
      opacity,
      mini ? 1 : 1.08 + 0.22 * cameraDepth + 0.12 * light,
    );
  }
  ctx.globalAlpha = 1;
  if (!mini) {
    painted = true;
    if (progress === 1) origin = null;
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
  if (gpu || now - last >= 33) {
    if (last) {
      const elapsed = Math.min(now - last, 100) / 1000;
      if (studies[index].form === globe && alternate && actionBlend() === 1)
        satelliteTime += elapsed;
      if (studies[index].form === chip && alternate && actionBlend() === 1)
        chipCycle = (chipCycle + elapsed * circuit.speed) % 1;
      if (studies[index].form === horizon && alternate)
        inflow += (elapsed * actionBlend()) / lens.feedingPeriod;
      time += elapsed;
      // Dragging holds the stellar surface and its flares, not the orbits.
      if (!drag || studies[index].form !== library) sunTime += elapsed;
      if (!drag) angle = (angle + elapsed * (index === 0 ? 0.065 : 0.15)) % tau;
    }
    last = now;
    render();
  }
  frame = requestAnimationFrame(animate);
}
function motion() {
  cancelAnimationFrame(frame);
  last = 0;
  if (paused) {
    origin = null;
    blendFrom = Number(alternate);
    render();
  }
  const motionButton = $("#motion");
  motionButton.title = paused ? "Play" : "Pause";
  motionButton.setAttribute("aria-label", motionButton.title);
  motionButton.classList.toggle("paused", paused);
  if (!paused && !document.hidden) frame = requestAnimationFrame(animate);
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
  pitch = study.pitch ?? (study.form === horizon ? -0.12 : 0);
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
  origin = null;
  if (painted && !paused) {
    if (gpu) {
      gpu.snapshot();
      origin = true;
    } else origin = positions.slice();
  }
  morphStart = time;
  morphDuration = duration;
}
if (navigator.gpu) {
  try {
    const { createRenderer } = await import("./gpu.js");
    gpu = await createRenderer(grains, launchSites, studies, fallback);
  } catch (error) {
    console.warn("WebGPU initialization failed:", error);
  }
}
function toggleAction() {
  if (
    studies[index].form === globe ||
    studies[index].form === horizon ||
    studies[index].form === library ||
    studies[index].form === waveform ||
    studies[index].form === chip
  ) {
    blendFrom = actionBlend();
    if (studies[index].form === chip) chipCycle = 0;
    if (studies[index].form === globe && blendFrom === 0) satelliteTime = 0;
    if (studies[index].form === horizon && blendFrom === 0) inflow = 0;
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
  origin = null;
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
  render();
  cards.forEach((card, i) =>
    draw(card.querySelector("canvas"), i, 0, false, true),
  );
}
function fallback(reason) {
  console.warn("Using Canvas 2D:", reason);
  gpu = null;
  origin = null;
  painted = false;
  for (const canvas of document.querySelectorAll("canvas"))
    canvas.replaceWith(canvas.cloneNode(false));
  redraw();
}
new ResizeObserver(redraw).observe(document.body);
new ResizeObserver(render).observe($(".field"));
setupFullscreen($(".stage"), (duration) => {
  pointers.clear();
  pinch = null;
  drag = null;
  if (duration && studies[index].form === horizon && alternate) origin = null;
  else if (duration) beginMorph(duration / 1000);
  setZoom(1, !duration);
});
select();
motion();
