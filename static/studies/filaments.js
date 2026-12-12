import {
  contacts,
  globe,
  globePoint,
  gravity,
  satelliteCenter,
} from "./forms.js";
import { imageRadius } from "./schwarzschild.js";
import { circuit, palette, rgbChannels } from "./scene-settings.js";

// A small set of projected curves shared by Canvas and the GPU sprite pass.
// Each segment stores endpoints in scene units and a fading RGBA color.
export const segments = new Float32Array(512 * 8);
const tau = Math.PI * 2;
const colors = new Map(
  Object.values(palette).map((hex) => [hex, rgbChannels(hex)]),
);
const links = [
  [
    [-74, 41],
    [-1, 51],
  ],
  [
    [13, 52],
    [77, 29],
  ],
  [
    [103, 1],
    [151, -34],
  ],
  [
    [-46, -23],
    [18, -34],
  ],
  [
    [139, 36],
    [-122, 38],
  ],
  [
    [31, 30],
    [73, 19],
  ],
].map((pair) =>
  pair.map(([lon, lat]) => globePoint((lon * tau) / 360, (lat * tau) / 360)),
);

export function filaments(ctx, scene, view, sites, grains) {
  const {
    time,
    state,
    detail,
    cy,
    sy,
    cp,
    sp,
    unit,
    fade,
    rs,
    center,
    satelliteTime,
  } = view;
  let count = 0;
  function project([x, y, z]) {
    const depth = z * cy - x * sy;
    return [
      x * cy + z * sy - center[0],
      y * cp - depth * sp - center[1],
      depth * cp + y * sp,
    ];
  }
  function line(a, b, hex, alpha) {
    alpha *= fade;
    if (alpha < 0.008) return;
    if (ctx) {
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1 / unit;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    } else {
      const i = count++ * 8;
      segments[i] = a[0];
      segments[i + 1] = a[1];
      segments[i + 2] = b[0];
      segments[i + 3] = b[1];
      segments.set(colors.get(hex), i + 4);
      segments[i + 7] = alpha;
    }
  }
  function visible([x, y, z]) {
    return z >= 0 || x * x + y * y > 1;
  }
  switch (scene) {
    case "event-horizon":
      // Lensed arcs tighten and brighten towards the leading knot.
      for (let j = 0; j < 6; j++) {
        const flare = Math.max(0, Math.cos(time * 0.52 + j * 2.4)) ** 4;
        const strength = (0.25 + 0.74 * flare) * (j < 4 ? 1 : detail);
        if (!strength) continue;
        let last;
        for (let k = 0; k <= 32; k++) {
          const u = k / 32;
          const radius = rs * (3.25 + j * 0.64 + (1 - u) * (1.6 + state * 2));
          const phase =
            j * 2.4 + time * (0.78 - j * 0.067) - (1 - u) * (1.3 + state);
          const [x, y, z] = project([
            radius * Math.cos(phase),
            0.008 * Math.sin(3 * phase),
            radius * Math.sin(phase),
          ]);
          const d = Math.hypot(x, y);
          const scale =
            imageRadius(radius, Math.atan2(d, z), rs) / Math.max(d, 1e-8);
          const p = [
            (x * 0.988 + y * 0.155) * scale,
            (y * 0.988 - x * 0.155) * scale,
          ];
          if (last)
            line(
              last,
              p,
              k > 29 ? palette.diskHot : palette.diskWarm,
              strength * u * u,
            );
          if (k === 32 && flare > 0.1) {
            const size = (2.2 * flare) / unit;
            line(
              [p[0] - size, p[1]],
              [p[0] + size, p[1]],
              palette.diskHot,
              strength,
            );
            line(
              [p[0], p[1] - size],
              [p[0], p[1] + size],
              palette.diskHot,
              strength,
            );
          }
          last = p;
        }
      }
      break;
    case "gravity":
      for (let j = 0; j < 6; j++) {
        const alpha = j % 2 ? 0.29 * detail : 0.33;
        if (!alpha) continue;
        let last;
        for (let k = 0; k <= 80; k++) {
          const a = (k * tau) / 80;
          const p = project(
            gravity(
              [a, (j * tau) / 6 + time * 0.12, 0.72, 0.5],
              0,
              time,
              state,
            ),
          );
          if (last)
            line(
              last,
              p,
              palette.diskWarm,
              alpha * Math.max(0.2, 0.72 + 0.36 * p[2]),
            );
          last = p;
        }
      }
      break;
    case "relay":
      for (const i of sites) {
        if (!state) break;
        const grain = grains[i],
          site = globe(grain, i);
        let last;
        for (let k = 0; k <= 8; k++) {
          const p = project(
            satelliteCenter(
              grain,
              site,
              satelliteTime - (8 - k) * 0.14 * state,
              state,
            ),
          );
          if (last && visible(p) && visible(last))
            line(last, p, palette.satellite, 0.07 * k * state);
          last = p;
        }
      }
      for (const [j, [from, to]] of links.entries()) {
        const pulse = (time * 0.23 + j * 0.37) % 1.6;
        const strength = j < 4 ? 1 : detail;
        if (!strength || pulse > 1.3) continue;
        let last;
        for (let k = 0; k <= 36; k++) {
          const u = k / 36,
            lag = pulse - u;
          const q = from.map((x, i) => x + (to[i] - x) * u);
          const scale = (1 + 0.28 * Math.sin(Math.PI * u)) / Math.hypot(...q);
          const p = project(q.map((x) => x * scale));
          if (last && visible(p) && visible(last) && lag >= 0 && lag < 0.3)
            line(
              last,
              p,
              lag < 0.06 ? palette.diskHot : palette.ocean,
              strength * (1 - lag / 0.3),
            );
          last = p;
        }
      }
      break;
    case "chip": {
      const phase = (time * circuit.speed) % 1;
      for (const [i, [base, open, closed]] of contacts.entries()) {
        const strength = i % 2 ? detail : 1;
        if (!strength) continue;
        const a = project(base);
        const b = project(open.map((x, j) => x + (closed[j] - x) * state));
        line(a, b, palette.chipTrace, 0.28 * strength);
        if (phase < circuit.transfer + 0.08) {
          const point = (t) =>
            a.map(
              (x, j) =>
                x + (b[j] - x) * Math.min(1, Math.max(0, t / circuit.transfer)),
            );
          line(
            point(phase - 0.08),
            point(phase),
            palette.chipCurrent,
            0.8 * strength,
          );
        }
      }
      break;
    }
    case "library":
      for (let j = 0; j < 8; j++) {
        const flare = Math.max(0, Math.sin(0.65 * time + j * 2.4)) ** 3;
        if (flare < 0.025) continue;
        const angle = j * 2.4 + time * 0.09;
        for (let strand = 0; strand < 3; strand++) {
          if (strand === 2 && !detail) continue;
          let last;
          for (let k = 0; k <= 20; k++) {
            const u = (Math.PI * k) / 20;
            const a = angle + 0.21 * Math.cos(u) + 0.05 * Math.sin(2 * u);
            const r = 0.285 + (0.165 - 0.033 * strand) * flare * Math.sin(u);
            const p = [r * Math.cos(a), r * Math.sin(a)];
            if (last)
              line(
                last,
                p,
                strand === 1 ? palette.sun : palette.corona,
                0.82 * flare * (strand === 2 ? detail : 1),
              );
            last = p;
          }
        }
      }
  }
  return count;
}
