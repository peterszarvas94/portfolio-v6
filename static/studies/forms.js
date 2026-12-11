import {
  palette,
  flight,
  lens,
  circuit,
  solarCoreFraction,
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
  const body = [
    Math.hypot(orbit + x, z),
    ringed ? 0.38 * x - 0.15 * z : size * latitude,
    Math.atan2(z, orbit + x),
    phase,
  ];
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
            speed,
          ],
    body,
  };
  solarSeeds.set(grain, seed);
  return seed;
}
export function archive(grain, i, t, progress) {
  const { cloud, body } = solarSeed(grain);
  const angle =
    body[3] - t * cloud[3] + cloud[2] + (body[2] - cloud[2]) * progress;
  const radius = cloud[0] + (body[0] - cloud[0]) * progress;
  const y = cloud[1] + (body[1] - cloud[1]) * progress;
  return [
    radius * Math.cos(angle),
    y,
    radius * Math.sin(angle),
    grain[3] * 0.35,
    palette.atlasIce,
    false,
    grain[3] < solarCoreFraction ? 1 : 0.65 + 0.35 * progress,
  ];
}
export function horizon([a, b, r, light], i, t, strength, inflow = 0) {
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
  const tint =
    heat > 0.86
      ? palette.diskHot
      : heat > 0.58
        ? palette.diskWarm
        : heat > 0.28
          ? palette.diskCool
          : palette.diskEdge;
  return [
    orbit * Math.cos(phase),
    height,
    orbit * Math.sin(phase),
    heat * 0.55 + light * 0.12,
    tint,
    false,
    Math.min(1, Math.abs(handoff) / 0.12, (1 - age) * 16, trip ? age * 20 : 1),
  ];
}

export function gravity([a, b, r, light], i, t, loose) {
  const drift = loose
    ? 0.22 * r * (0.8 + 0.2 * Math.sin(t * 0.24 + light * tau))
    : 0;
  const radius =
    1 +
    0.22 * Math.cos(3 * a + t * 0.28) +
    (0.23 + 0.09 * Math.sin(2 * a) + drift) * Math.cos(b);
  const orbit = a;
  const x = radius * Math.cos(orbit),
    z = radius * Math.sin(orbit);
  const height =
    0.48 * Math.sin(2 * a + t * 0.3) + (0.27 + drift) * Math.sin(b);
  const v = height * 0.91 + z * 0.45;
  return [
    x * 0.905 + v * 0.426,
    v * 0.905 - x * 0.426,
    z * 0.91 - height * 0.45,
    r * 0.17,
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
    const pin = Math.floor((28 * a) / tau),
      turn = (Math.floor(pin / 7) * tau) / 4;
    const contact = feature === 10;
    const [u, v] = lowerTraces[pin % 7](contact ? 1 : r);
    x = u * Math.cos(turn) - v * Math.sin(turn);
    z = u * Math.sin(turn) + v * Math.cos(turn);
    phase = contact ? 4 : 4 * r;
    if (contact && assembled) {
      height += (chipContactHeight - height) * r;
      phase += 0.15 * r;
    }
  } else if (upper && feature < 14) {
    const pin = Math.floor((16 * a) / tau),
      turn = (Math.floor(pin / 4) * tau) / 4;
    const [u, v] = dieTraces[pin % 4](r);
    x = u * Math.cos(turn) - v * Math.sin(turn);
    z = u * Math.sin(turn) + v * Math.cos(turn);
    phase = assembled ? 4.15 + r : -3;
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
  const tint =
    phase === -3
      ? palette.chipPackage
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
    phase < 0 ? grain[3] * 0.4 : -0.15 + 1.6 * pulse,
    tint,
  ];
}

export function waveform([a, b], i, t, harmonized) {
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
  const depth = 0.97 * z - 0.24 * x;
  const crest = height + 0.5;
  const tint =
    height > 0.18
      ? palette.waveCrest
      : height > -0.08
        ? palette.waveMiddle
        : palette.waveTrough;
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

const easeFlight = (value) => {
  const u = Math.max(0, Math.min(1, value));
  return u * u * (3 - 2 * u);
};

const crew = [];
const slots = [];
let destinations;
const distanceSquared = (a, b) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function prepareSatellites(grains) {
  grains.forEach((grain, i) => globe(grain, i, 0, false));
  // Choose only land dots drawn by both renderers, so every launch leaves a real vacancy.
  const land = grains
    .map((_, i) => i)
    .filter((i) => atlas[i][3] > 0 && i % 8 < 4);
  for (let seed = 0; seed < grains.length && land.length >= 8; seed += 397) {
    land.sort(
      (a, b) =>
        distanceSquared(atlas[a], atlas[seed]) -
        distanceSquared(atlas[b], atlas[seed]),
    );
    const site = land[0];
    land.sort(
      (a, b) =>
        distanceSquared(atlas[a], atlas[site]) -
        distanceSquared(atlas[b], atlas[site]),
    );
    const members = land.splice(0, 8);
    members.forEach((i, corner) => {
      crew[i] = {
        site,
        corner,
        route: 8 * slots.length + corner,
        delay: grains[site][2],
        brightness: grains[site][3],
      };
    });
    slots.push(members);
  }
  destinations = new Uint32Array(slots.flat());
  return crew;
}

export function planLandings(grains, time) {
  const departed = slots.filter(
    ([site]) => time > flight.stagger * crew[site].delay,
  );
  const candidates = [];
  destinations.set(slots.flat());
  for (const satellite of departed) {
    const center = [0, 0, 0];
    for (const i of satellite) {
      const position = globe(grains[i], i, time, true);
      for (let axis = 0; axis < 3; axis++)
        center[axis] += position[axis] / satellite.length;
    }
    for (const slot of departed)
      candidates.push({
        satellite,
        slot,
        distance: distanceSquared(center, atlas[slot[0]]),
      });
  }
  // Award the shortest approaches first. Each satellite and each vacancy can be used once.
  candidates.sort((a, b) => a.distance - b.distance);
  const assigned = new Set(),
    occupied = new Set();
  for (const { satellite, slot } of candidates) {
    if (assigned.has(satellite) || occupied.has(slot)) continue;
    destinations.set(slot, crew[satellite[0]].route);
    assigned.add(satellite);
    occupied.add(slot);
  }
  return destinations;
}

export function globe([a, b, r], i, t, launched, recallAt = null) {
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
  if (!launched || !crew[i]) return atlas[i];
  const { site, corner, delay, brightness } = crew[i];
  const [x, y, z] = atlas[site];
  const [homeX, homeY, homeZ, shade] = atlas[i];
  const orbitTime = recallAt ?? t;
  const age = Math.max(0, orbitTime - flight.stagger * delay);
  const lift = easeFlight(age / flight.climb);
  const descent =
    recallAt === null ? 0 : easeFlight((t - recallAt) / flight.recall);
  if (!lift) return atlas[i];
  const radius = 1 + (0.22 + 0.12 * brightness) * lift;
  const angle = age * (0.19 + 0.08 * delay) * lift;
  const east = Math.hypot(x, z) || 1;
  const along = Math.sin(angle) * Math.hypot(x, y, z);
  const forward = Math.cos(angle);
  // Eight surface dots fold into the corners of a slowly tumbling cube.
  const half = 0.034 * lift,
    spin = 0.55 + delay + orbitTime * 0.22;
  const dx = corner & 1 ? half : -half,
    dy = corner & 2 ? half : -half,
    dz = corner & 4 ? half : -half;
  const side = dx * Math.cos(spin) + dz * Math.sin(spin);
  const depth = dz * Math.cos(spin) - dx * Math.sin(spin);
  const point = [
    radius * (x * forward + (z / east) * along) +
      (homeX - x) * (1 - lift) +
      side,
    radius * y * forward + (homeY - y) * (1 - lift) + dy * 0.91 - depth * 0.41,
    radius * (z * forward - (x / east) * along) +
      (homeZ - z) * (1 - lift) +
      depth * 0.91 +
      dy * 0.41,
    shade + (1.4 - shade) * lift,
    lift < 1 || descent > 0 ? palette.launching : palette.satellite,
    true,
  ];
  if (descent > 0) {
    const end = atlas[destinations[crew[i].route]];
    if (descent === 1) return end;
    const startRadius = Math.hypot(point[0], point[1], point[2]);
    const endRadius = Math.hypot(end[0], end[1], end[2]);
    // Interpolate direction and altitude separately to stay above the surface.
    for (let k = 0; k < 3; k++)
      point[k] =
        (point[k] / startRadius) * (1 - descent) +
        (end[k] / endRadius) * descent;
    const scale =
      (startRadius + (endRadius - startRadius) * descent) /
      Math.max(1e-8, Math.hypot(point[0], point[1], point[2]));
    for (let k = 0; k < 3; k++) point[k] *= scale;
    point[3] += (end[3] - point[3]) * descent;
  }
  return point;
}
