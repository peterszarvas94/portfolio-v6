import { palette, circuit, solarCoreFraction } from "./scene-settings.js";

const tau = 2 * Math.PI;
export const sun = { orbit: 0, size: 0.3, phase: 0, speed: 0.11 };
export const solarBodies = [
  sun,
  { orbit: 0.55, size: 0.026, phase: 0.5, speed: 0.76 },
  { orbit: 1.04, size: 0.094, phase: -0.06, speed: 0.32 },
  { orbit: 1.5, size: 0.06, phase: 5.3, speed: 0.13 },
];
const solarSeeds = new WeakMap();
export function solarSeed(grain) {
  if (solarSeeds.has(grain)) return solarSeeds.get(grain);
  const [a, b, r, light] = grain;
  const id =
    light < solarCoreFraction ? 0 : light < 0.73 ? 1 : light < 0.92 ? 2 : 3;
  const { orbit, size, phase, speed } = solarBodies[id];
  // Dust trails its destination in orbital angle, so forming follows the arc.
  const lag = (a / tau) * (2.25 + 0.65 * r);
  const latitude = 2 * r - 1;
  const ringed = id === 2 && b < 2.1;
  const ring = ringed
    ? size * (1.55 + 0.45 * r)
    : size * Math.sqrt(1 - latitude * latitude);
  const x = ring * Math.cos(a),
    z = ring * Math.sin(a);
  const belt = id !== 0 && b > 5.3;
  const body = [
    Math.hypot(orbit + x, z),
    ringed ? 0.38 * x - 0.15 * z : size * latitude,
    Math.atan2(z, orbit + x),
    phase,
  ];
  // A sparse part of the outer cloud never condenses into a planet.
  if (belt) {
    body[0] = 0.77 + 0.09 * (r - 0.5);
    body[1] = 0.028 * Math.sin(3 * a);
    body[2] = a;
    body[3] = 0;
  }
  // Only the outer dust lifts off the Sun; most grains hold the bright limb.
  const haloScale = 1 + 0.32 * Math.max(0, 4 * (b / tau) - 3) ** 2;
  const seed = {
    cloud:
      id === 0
        ? [body[0] * haloScale, body[1] * haloScale, body[2], speed]
        : [
            orbit + 0.32 * (r - 0.5),
            (0.045 + 0.16 * r) * Math.sin(3 * b) + 0.04 * Math.sin(2 * lag),
            body[2] + lag,
            belt ? 0.49 : speed,
          ],
    body,
  };
  solarSeeds.set(grain, seed);
  return seed;
}
export function gravity([a, b, r, light], i, t, loose) {
  const front = Math.max(0, Math.cos(2 * a - 0.85 * t)) ** 8;
  const pinch = 1 - 0.55 * front;
  b += front * 0.31 * Math.sin(3 * b);
  const drift = loose
    ? 0.22 * r * (0.8 + 0.2 * Math.sin(t * 0.24 + light * tau))
    : 0;
  const radius =
    1 +
    0.22 * Math.cos(3 * a + t * 0.28) +
    pinch * (0.23 + 0.09 * Math.sin(2 * a) + drift) * Math.cos(b);
  const orbit = a;
  const x = radius * Math.cos(orbit),
    z = radius * Math.sin(orbit);
  const height =
    0.48 * Math.sin(2 * a + t * 0.3) + pinch * (0.27 + drift) * Math.sin(b);
  const v = height * 0.91 + z * 0.45;
  return [
    x * 0.905 + v * 0.426,
    v * 0.905 - x * 0.426,
    z * 0.91 - height * 0.45,
    r * 0.17 + 0.68 * front,
    front > 0.82 ? palette.diskHot : undefined,
  ];
}

// Simplified coastlines in longitude/latitude; ocean points form parallels.
const continents = [
  [
    [-168, 68],
    [-132, 71],
    [-106, 74],
    [-76, 82],
    [-60, 62],
    [-80, 50],
    [-56, 49],
    [-81, 25],
    [-98, 18],
    [-79, 9],
    [-91, 14],
    [-111, 22],
    [-126, 49],
    [-148, 61],
  ],
  [
    [-81, 10],
    [-65, 12],
    [-49, 2],
    [-35, -6],
    [-44, -23],
    [-53, -35],
    [-70, -55],
    [-76, -41],
    [-72, -18],
    [-81, -5],
  ],
  [
    [-53, 59],
    [-67, 77],
    [-42, 84],
    [-18, 76],
    [-31, 66],
  ],
  [
    [-17, 15],
    [-11, 31],
    [10, 37],
    [33, 31],
    [44, 12],
    [51, 11],
    [41, -8],
    [32, -30],
    [20, -35],
    [12, -18],
    [9, 2],
    [-6, 4],
  ],
  [
    [-10, 36],
    [-9, 44],
    [2, 50],
    [8, 55],
    [5, 62],
    [26, 71],
    [41, 62],
    [62, 69],
    [100, 77],
    [144, 71],
    [178, 64],
    [160, 52],
    [139, 46],
    [126, 39],
    [121, 24],
    [107, 16],
    [104, 2],
    [96, 18],
    [80, 8],
    [70, 23],
    [58, 26],
    [51, 16],
    [42, 13],
    [33, 30],
    [25, 40],
    [19, 37],
    [12, 44],
    [4, 43],
  ],
  [
    [112, -22],
    [128, -13],
    [141, -12],
    [153, -26],
    [147, -39],
    [132, -32],
    [115, -35],
  ],
];
function contains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i],
      [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      inside = !inside;
  }
  return inside;
}
const atlas = [];
// Sample by distance so particles stay evenly spaced through bends.
function traceRoute(points) {
  let length = 0;
  const segments = points.slice(1).map(([x, z], i) => {
    const [startX, startZ] = points[i];
    const dx = x - startX,
      dz = z - startZ,
      start = length;
    length += Math.hypot(dx, dz);
    return { startX, startZ, dx, dz, start, end: length };
  });
  return (fraction) => {
    const distance = fraction * length;
    const s = segments.find((segment) => segment.end >= distance);
    const weight = (distance - s.start) / (s.end - s.start);
    return [s.startX + s.dx * weight, s.startZ + s.dz * weight];
  };
}
// Parallel signal paths narrow towards the square of contacts under the die.
const lowerTraces = Array.from({ length: 7 }, (_, lane) => {
  const offset = lane - 3,
    outer = offset * 0.205,
    inner = offset * 0.057;
  const elbow = 0.58 + Math.abs(offset) * 0.065;
  return traceRoute([
    [0.96, outer],
    [elbow, outer],
    [elbow - Math.abs(outer - inner), inner],
    [0.24, inner],
  ]);
});
// Four identical branching buses spread outwards from the contact on the die.
const dieTraces = Array.from({ length: 4 }, (_, pin) => {
  const end = (pin - 1.5) * 0.084;
  return traceRoute([
    [0, 0],
    [0.12, 0],
    [0.18, Math.sign(end) * 0.06],
    [0.24, Math.sign(end) * 0.06],
    [0.24 + Math.abs(end - Math.sign(end) * 0.06), end],
    [0.39, end],
  ]);
});
export const chipPlates = [
  { width: 1, height: 0.34 },
  { width: 0.46, height: -0.44 },
];
export const chipContactHeight = 0.17;
export function chipPosition(x, z, height) {
  const yaw = 0.68,
    depth = z * Math.cos(yaw) - x * Math.sin(yaw);
  return [
    x * Math.cos(yaw) + z * Math.sin(yaw),
    depth * 0.47 + height * 0.88,
    depth * 0.88 - height * 0.47,
  ];
}
const chipLayouts = [[], []];
function tracePoint(pin, fraction) {
  const [u, v] = lowerTraces[pin % 7](fraction);
  const turn = (Math.floor(pin / 7) * tau) / 4;
  return [
    u * Math.cos(turn) - v * Math.sin(turn),
    u * Math.sin(turn) + v * Math.cos(turn),
  ];
}
// Center the silhouette of both plates, including when viewed edge-on.
export function chipCenter(yaw, pitch, state) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const [i, plate] of chipPlates.entries()) {
    const height =
      plate.height + (i === 1 ? (chipContactHeight - plate.height) * state : 0);
    for (const x of [-plate.width, plate.width])
      for (const z of [-plate.width, plate.width]) {
        const [px, py, pz] = chipPosition(x, z, height);
        const u = px * cy + pz * sy,
          v = py * cp - (pz * cy - px * sy) * sp;
        left = Math.min(left, u);
        right = Math.max(right, u);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
      }
  }
  return [(left + right) / 2, (top + bottom) / 2];
}
export function chipPoint([a, b, r], i, assembled) {
  const layout = chipLayouts[Number(assembled)];
  if (layout[i]) return layout[i];
  const feature = i % 19,
    upper = feature >= 11;
  const plate = chipPlates[Number(upper)];
  let height = upper && assembled ? chipContactHeight : plate.height;
  let x = (r * 2 - 1) * plate.width,
    z = (a / Math.PI - 1) * plate.width,
    phase = -1;
  if (feature < 5 || feature === 10) {
    const pin = Math.floor((28 * a) / tau);
    const contact = feature === 10;
    [x, z] = tracePoint(pin, contact ? 1 : r);
    phase = circuit.pins * r;
    if (contact) {
      if (assembled) height += (chipContactHeight - height) * r;
      phase = circuit.pins + (circuit.die - circuit.pins) * r;
    }
  } else if (upper && feature < 14) {
    const pin = Math.floor((16 * a) / tau),
      turn = (Math.floor(pin / 4) * tau) / 4;
    const [u, v] = dieTraces[pin % 4](r);
    x = u * Math.cos(turn) - v * Math.sin(turn);
    z = u * Math.sin(turn) + v * Math.cos(turn);
    phase = circuit.die + (1 - circuit.pulseWidth - circuit.die) * r;
  } else if (upper && feature !== 18) {
    phase = -3;
  } else if (feature === 9 || feature === 18) {
    const edge = Math.floor((b / tau) * 4);
    if (edge < 2) x = (edge === 0 ? -1 : 1) * plate.width;
    else z = (edge === 2 ? -1 : 1) * plate.width;
  }
  return (layout[i] = [...chipPosition(x, z, height), phase]);
}
export function globePoint(lon, lat) {
  const height = Math.sin(lat),
    radius = Math.cos(lat),
    angle = lon + 0.28;
  const x = radius * Math.sin(angle),
    z = radius * Math.cos(angle);
  const y = -height * 0.98 + z * 0.18,
    tilt = -0.15;
  return [
    x * Math.cos(tilt) - y * Math.sin(tilt),
    y * Math.cos(tilt) + x * Math.sin(tilt),
    z * 0.98 + height * 0.18,
  ];
}

export function globe([a, b, r], i) {
  if (!atlas[i]) {
    const lon = a - Math.PI;
    let lat = Math.asin(2 * r - 1);
    const land = continents.some((poly) =>
      contains(poly, (lon * 360) / tau, (lat * 360) / tau),
    );
    if (!land) lat = Math.round(lat * 9) / 9;
    atlas[i] = [
      ...globePoint(lon, lat),
      land ? 0.25 : -0.68,
      land ? palette.satellite : palette.ocean,
    ];
  }
  return atlas[i];
}

// A satellite has its own eight corner dots; no surface grain changes role.
export function satelliteCenter(grain, site, time, lift) {
  const [x, y, z] = site;
  const radius = 1 + (0.22 + 0.12 * grain[3]) * lift;
  const angle = time * (0.19 + 0.08 * grain[2]);
  const along =
    (Math.sin(angle) * Math.hypot(x, y, z)) / Math.max(1e-6, Math.hypot(x, z));
  const forward = Math.cos(angle);
  return [
    radius * (x * forward + z * along),
    radius * y * forward,
    radius * (z * forward - x * along),
  ];
}
