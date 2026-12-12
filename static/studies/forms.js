import {
  palette,
  lens,
  circuit,
  solarCoreFraction,
  rgbChannels,
} from "./scene-settings.js";

const tau = 2 * Math.PI;
const solarBodies = [
  { orbit: 0, size: 0.3, phase: 0, speed: 0.11 },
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
export function library(grain, i, t, progress, view) {
  const { cloud, body } = solarSeed(grain);
  const angle =
    body[3] - t * cloud[3] + cloud[2] + (body[2] - cloud[2]) * progress;
  const radius = cloud[0] + (body[0] - cloud[0]) * progress;
  const y = cloud[1] + (body[1] - cloud[1]) * progress;
  if (grain[3] < solarCoreFraction) {
    const cell = Math.sin(13 * body[2] + t + 3 * Math.sin(38 * y - 0.7 * t));
    const scale = 1 + 0.031 * cell;
    return [
      scale * radius * Math.cos(angle),
      scale * y,
      scale * radius * Math.sin(angle),
      0.42 + 0.5 * cell,
      cell > 0.5 ? palette.diskHot : cell > -0.5 ? palette.sun : palette.corona,
    ];
  }
  const belt = grain[1] > 5.3;
  const ring = grain[3] >= 0.73 && grain[3] < 0.92 && grain[1] < 2.1;
  let sunward = 0,
    visible = 1;
  if (progress && !belt && !ring) {
    // Hide the far hemisphere so the star-facing crescent reads in projection.
    const latitude = 2 * grain[2] - 1;
    const reach = Math.sqrt(1 - latitude * latitude);
    const facing =
      reach * Math.sin(grain[0] + body[3] - t * cloud[3] - view.yaw) * view.cp +
      latitude * view.sp;
    visible -= progress * Math.max(0, Math.min(1, -facing * 6));
    sunward = -Math.cos(grain[0]) * reach * progress;
  }
  return [
    radius * Math.cos(angle),
    y,
    radius * Math.sin(angle),
    grain[3] * 0.35 + sunward,
    sunward > 0.45 ? palette.diskHot : palette.atlasIce,
    false,
    belt
      ? 0.36
      : (0.65 + 0.35 * progress) *
        visible *
        Math.max(0.09, Math.min(1, 1 + 3 * sunward)),
  ];
}
// Quantize only the Canvas sprites so the color cache stays bounded.
function ramp(...colors) {
  const stops = colors.map(rgbChannels);
  const shades = Array.from({ length: 64 }, (_, i) => {
    const p = (i / 63) * (stops.length - 1);
    const j = Math.min(stops.length - 2, Math.floor(p));
    return `rgb(${stops[j].map((c, k) => Math.round(255 * (c + (stops[j + 1][k] - c) * (p - j)))).join(",")})`;
  });
  return (t) => shades[Math.round(Math.max(0, Math.min(1, t)) * 63)];
}
export const diskColor = ramp(
  palette.diskEdge,
  palette.diskCool,
  palette.diskWarm,
  palette.diskHot,
);
const waveColor = ramp(
  palette.waveTrough,
  palette.waveMiddle,
  palette.waveCrest,
);

export function horizon([a, b, r, light], i, t, strength, { inflow }) {
  const start = 3 * lens.radius + 1.18 * r ** 1.6;
  const rim = 1.6 + 0.04 * light;
  const span = rim - lens.radius;
  const initialAge = Math.sqrt((rim - start) / span);
  // One trip accelerates from the rim to the horizon. Leave a dark interval
  // after capture before reusing the grain for an arrival at another azimuth.
  // Switch each grain between the feeding disk and its original orbit while
  // it is faded out. Neither trajectory ever has to run backward.
  const handoff = strength - (0.12 + (0.76 * b) / tau);
  const travel = handoff > 0 ? inflow : 0;
  const clock = initialAge + travel * (0.65 + 0.95 * light);
  const trip = Math.floor(clock / 1.07);
  const age = Math.min(1, clock - trip * 1.07);
  const advance = (age - initialAge) * (age + initialAge);
  const radius = trip ? rim - span * age ** 2 : start - span * advance;
  const band = trip
    ? Math.max(0, 1 - age ** 2)
    : Math.max(0, r - (span * advance) / 1.18);
  const phase = trip
    ? (Math.floor((a / tau) * 3) * tau) / 3 +
      0.65 * Math.sin(b) +
      trip * 2.4 +
      t * 0.18 +
      7 * age ** 2
    : a + (t * 0.12) / start ** 1.5 + 7 * advance;
  const ripple = Math.sin(phase * 3 - 13 * radius - t * 0.09);
  const lane = Math.sin(38 * radius + phase * 2 + 0.6 * ripple);
  const diskRadius =
    radius + band * (0.037 * lane + 0.035 * ripple + 0.009 * Math.sin(b));
  const orbit =
    diskRadius + strength * lens.radius * lens.strengthGain * (1 - band);
  const height = 0.014 * Math.sin(b) + 0.01 * ripple;
  const heat = 1 - band + 0.13 * ripple;
  return [
    orbit * Math.cos(phase),
    height,
    orbit * Math.sin(phase),
    heat * 0.55 + light * 0.12,
    heat,
    false,
    Math.min(1, Math.abs(handoff) / 0.12, (1 - age) * 16, trip ? age * 20 : 1),
  ];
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
const chipPlates = [
  { width: 1, height: 0.34 },
  { width: 0.46, height: -0.44 },
];
const chipContactHeight = 0.17;
function chipPosition(x, z, height) {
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
// Endpoints of the same 28 vertical contacts sampled by chipPoint.
export const contacts = Array.from({ length: 28 }, (_, pin) => {
  const [x, z] = tracePoint(pin, 1);
  return [chipPlates[0].height, chipPlates[1].height, chipContactHeight].map(
    (h) => chipPosition(x, z, h),
  );
});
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
    phase = contact ? 4 : 4 * r;
    if (contact) {
      height +=
        ((assembled ? chipContactHeight : chipPlates[1].height) - height) * r;
      phase += circuit.transfer * r;
    }
  } else if (upper && feature < 14) {
    const pin = Math.floor((16 * a) / tau),
      turn = (Math.floor(pin / 4) * tau) / 4;
    const [u, v] = dieTraces[pin % 4](r);
    x = u * Math.cos(turn) - v * Math.sin(turn);
    z = u * Math.sin(turn) + v * Math.cos(turn);
    phase = 4 + circuit.transfer + r;
  } else if (upper && feature !== 18) {
    phase = -3;
  } else if (feature === 9 || feature === 18) {
    const edge = Math.floor((b / tau) * 4);
    if (edge < 2) x = (edge === 0 ? -1 : 1) * plate.width;
    else z = (edge === 2 ? -1 : 1) * plate.width;
  }
  return (layout[i] = [...chipPosition(x, z, height), phase]);
}
export function chip(grain, i, t, state) {
  const open = chipPoint(grain, i, false),
    closed = chipPoint(grain, i, true);
  const phase = state === 1 ? closed[3] : open[3];
  const cycle = t * circuit.speed - phase;
  const pulse =
    phase < 0
      ? 0
      : Math.max(0, 1 - (cycle - Math.floor(cycle)) / circuit.pulseWidth);
  const arrival = t * circuit.speed - circuit.transfer;
  const glow =
    phase === -3 ? Math.max(0, 1 - (arrival - Math.floor(arrival)) / 0.32) : 0;
  const tint =
    phase === -3
      ? glow > 0.42
        ? palette.chipCurrent
        : palette.chipPackage
      : phase === -2
        ? palette.chipPin
        : phase < 0
          ? palette.chipBoard
          : pulse > 0.12
            ? palette.chipCurrent
            : palette.chipTrace;
  return [
    open[0] + (closed[0] - open[0]) * state,
    open[1] + (closed[1] - open[1]) * state,
    open[2] + (closed[2] - open[2]) * state,
    phase < 0 ? grain[3] * 0.4 + glow : -0.15 + 1.6 * pulse,
    tint,
  ];
}

export function waveform(
  [a, b, r, light],
  i,
  t,
  harmonized,
  { detail, cy, sy, interference },
) {
  // Give each dot a cell so it can settle into order without crossing the field.
  const column = i % 85,
    row = Math.floor(i / 85);
  const x =
    ((column + ((1 - harmonized) * a) / tau + harmonized * 0.5) / 85 - 0.5) *
    2.8;
  const z =
    ((row + ((1 - harmonized) * b) / tau + harmonized * 0.5) / 80 - 0.5) * 2.35;
  let height = 0.24 * Math.sin(6 * x - t) + 0.22 * Math.sin(6 * z - t);
  if (harmonized < 1) {
    const drift =
      Math.sin(2.1 * z + 0.87 * x - 0.29 * t) +
      0.55 * Math.cos(2.8 * x - 1.4 * z + 0.18 * t);
    const swell = Math.sin(3.8 * x + 1.7 * z - 0.86 * t + 1.35 * drift);
    const cross = Math.sin(3.1 * z - 1.6 * x - 0.61 * t - 0.79 * drift);
    const ripple = Math.cos(6.7 * z + 3.6 * x + 0.72 * t + 1.6 * cross);
    const freeHeight =
      (0.22 + 0.055 * drift) * swell + 0.16 * cross + 0.07 * ripple;
    height = freeHeight + (height - freeHeight) * harmonized;
  }
  const slope = Math.cos(6 * x - t) * cy + Math.cos(6 * z - t) * sy;
  height +=
    0.065 *
    interference *
    Math.sin(9 * x + 1.6 * t) *
    Math.sin(9 * z - 1.6 * t);
  const spray = light > 0.94 - 0.05 * detail && height > 0.18;
  if (spray) height += (height - 0.18) * r * (1 - Math.cos(4 * t + a));
  const depth = 0.97 * z - 0.24 * x;
  const crest = height + 0.5;
  const tint = spray
    ? palette.waveCrest
    : height > 0 && Math.abs(slope) > 0.85
      ? slope > 0
        ? palette.waveFoam
        : palette.wavePearl
      : waveColor(0.42 + height * 1.8);
  return [
    0.97 * x + 0.24 * z,
    0.34 * depth - 0.94 * height,
    0.94 * depth + 0.34 * height,
    -0.38 + 1.45 * crest,
    tint,
  ];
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
export function satellitePoint(grain, site, corner, time, lift) {
  const [x, y, z] = satelliteCenter(grain, site, time, lift);
  const spin = 0.55 + grain[2] + time * 0.22;
  const half = 0.034 * lift;
  const dx = corner & 1 ? half : -half;
  const dy = corner & 2 ? half : -half;
  const dz = corner & 4 ? half : -half;
  const side = dx * Math.cos(spin) + dz * Math.sin(spin);
  const depth = dz * Math.cos(spin) - dx * Math.sin(spin);
  return [
    x + side,
    y + dy * 0.91 - depth * 0.41,
    z + depth * 0.91 + dy * 0.41,
    1.4,
    palette.satellite,
    true,
  ];
}
