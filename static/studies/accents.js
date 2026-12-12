import { globe, globePoint, gravity, satelliteCenter, sun } from "./forms.js";
import { imageRadius } from "./schwarzschild.js";
import { palette, rgbChannels } from "./scene-settings.js";

const tau = 2 * Math.PI;
const colors = new Map(
  Object.values(palette).map((hex) => [hex, rgbChannels(hex)]),
);
// Same position, size and color layout as the simulated GPU particles.
export const accents = new Float32Array(512 * 8);

function route(lon, lat, destLon, destLat) {
  const radians = tau / 360;
  return [
    globePoint(lon * radians, lat * radians),
    globePoint(destLon * radians, destLat * radians),
  ];
}
const links = [
  route(-74, 41, -1, 51),
  route(13, 52, 77, 29),
  route(103, 1, 151, -34),
  route(-46, -23, 18, -34),
  route(139, 36, -122, 38),
  route(31, 30, 73, 19),
];

export function accentDots(draw, scene, view, sites, grains) {
  const { time, state, detail, cy, sy, cp, sp, unit, fade, rs, satelliteTime } =
    view;
  let count = 0;
  function project([x, y, z]) {
    const depth = z * cy - x * sy;
    return [x * cy + z * sy, y * cp - depth * sp, depth * cp + y * sp];
  }
  function dot(x, y, hex, alpha, size = 1) {
    alpha *= fade;
    if (alpha < 0.02) return;
    if (draw) {
      draw(x, y, hex, alpha, size);
      return;
    }
    const i = count++ * 8;
    accents[i] = x * unit;
    accents[i + 1] = y * unit;
    accents[i + 3] = size;
    accents.set(colors.get(hex), i + 4);
    accents[i + 7] = alpha;
  }
  function relay(point, color, alpha, size) {
    const [x, y, z] = project(point);
    if (z >= 0 || x * x + y * y > 1) dot(x, y, color, alpha, size);
  }

  // Seed the limb with scattered grains rather than tracing its silhouette.
  if (scene === "event-horizon" || scene === "relay") {
    const disk = scene === "event-horizon";
    const radius = disk ? 2.598 * rs : 1;
    const limit = Math.min(256, (tau * radius * unit) / 4);
    for (let i = 0; i < limit; i++) {
      const [, b, r, light] = grains[i];
      const angle = i * 2.399963 + time * (disk ? 0.15 : 0.025);
      const distance =
        radius +
        (r - 0.5) * (0.012 + 0.048 * light) +
        0.004 * Math.sin(time + b);
      const x = Math.cos(angle),
        y = Math.sin(angle);
      const strength = disk ? 0.74 + 0.2 * x : 0.49 - 0.32 * x - 0.15 * y;
      dot(
        distance * x,
        distance * y,
        disk ? palette.diskWarm : palette.ocean,
        strength * (1 - 0.68 * light) * Math.min(1, limit - i),
        0.7 + 0.48 * r,
      );
    }
  }
  switch (scene) {
    case "event-horizon":
      for (let j = 0; j < 6; j++) {
        const flare = Math.max(0, Math.cos(time * 0.52 + j * 2.4)) ** 4;
        const strength = (0.32 + 0.68 * flare) * (j < 4 ? 1 : detail);
        if (!strength) continue;
        for (let k = 0; k < 16; k++) {
          const [, b, r] = grains[j * 16 + k];
          const lag = k / 16;
          const radius =
            rs * (3.25 + j * 0.64 + lag * (1.6 + state * 2 + 0.48 * r));
          const phase =
            j * 2.4 + time * (0.78 - j * 0.067) - lag * (1.3 + state);
          const [x, y, z] = project([
            radius * Math.cos(phase),
            0.018 * Math.sin(b + time),
            radius * Math.sin(phase),
          ]);
          const d = Math.hypot(x, y);
          const scale =
            imageRadius(radius, Math.atan2(d, z), rs) / Math.max(d, 1e-8);
          dot(
            (x * 0.988 + y * 0.155) * scale,
            (y * 0.988 - x * 0.155) * scale,
            k < 2 ? palette.diskHot : palette.diskWarm,
            strength * (1 - lag),
            k === 0 ? 1 + flare : 0.9,
          );
        }
      }
      break;
    case "gravity":
      for (let i = 0; i < 384; i++) {
        const [a, b, r, light] = grains[i];
        const band = i % 6;
        const strength = band % 2 ? detail : 1;
        if (!strength) continue;
        const p = project(
          gravity(
            [
              a + time * 0.12,
              (band * tau) / 6 + 0.13 * Math.sin(b + time),
              r,
              light,
            ],
            i,
            time,
            state,
          ),
        );
        dot(
          p[0],
          p[1],
          palette.diskWarm,
          strength * (0.55 + 0.24 * p[2]),
          0.8 + 0.35 * light,
        );
      }
      break;
    case "relay":
      if (state)
        for (const i of sites) {
          const grain = grains[i],
            site = globe(grain, i);
          for (let k = 1; k <= 5; k++) {
            const p = satelliteCenter(
              grain,
              site,
              satelliteTime - k * 0.23 * state,
              state,
            );
            relay(p, palette.satellite, (6 - k) * 0.15 * state, 1.1 - 0.1 * k);
          }
        }
      for (const [j, [from, to]] of links.entries()) {
        const pulse = (time * 0.23 + j * 0.37) % 1.6;
        for (let k = 0; k < 6; k++) {
          const u = pulse - k * 0.05;
          if (u < 0 || u > 1) continue;
          const q = from.map((x, i) => x + (to[i] - x) * u);
          const scale = (1 + 0.28 * Math.sin(Math.PI * u)) / Math.hypot(...q);
          relay(
            q.map((x) => x * scale),
            k ? palette.ocean : palette.diskHot,
            (j < 4 ? 1 : detail) * (1 - k / 6),
            k ? 0.9 : 1.5,
          );
        }
      }
      break;
    case "library": {
      const t = view.sunTime;
      for (let j = 0; j < 8; j++) {
        const flare = Math.max(0, Math.sin(0.65 * t + j * 2.4)) ** 2;
        if (flare < 0.025) continue;
        // Anchor both feet on the rotating surface, then apply the same
        // camera projection as the Sun, including drag yaw and pitch.
        const longitude = j * 2.4 + sun.phase - t * sun.speed;
        const latitude = Math.asin((j + 0.5) / 4 - 1);
        for (let k = 0; k < 48; k++) {
          const [a, b, r, light] = grains[j * 48 + k];
          const u = Math.PI * r;
          const angle = longitude + 0.21 * Math.cos(u) + 0.04 * Math.sin(b + t);
          const tilt = latitude + 0.14 * Math.cos(u) + 0.04 * Math.sin(2 * u);
          const distance =
            sun.size +
            (0.1 + 0.1 * light) * flare * Math.sin(u) +
            0.016 * Math.sin(a + t * 2);
          const radial = distance * Math.cos(tilt);
          const [x, y, z] = project([
            radial * Math.cos(angle),
            distance * Math.sin(tilt),
            radial * Math.sin(angle),
          ]);
          if (z < 0 && x * x + y * y < sun.size * sun.size) continue;
          dot(
            x,
            y,
            light > 0.5 ? palette.sun : palette.corona,
            flare * (k < 28 ? 1 : detail),
            0.7 + 0.56 * light,
          );
        }
      }
    }
  }
  return count;
}
