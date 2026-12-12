// Backward null rays from a distant observer, in Schwarzschild-radius units.
// u = Rs/r, b = impact parameter / Rs. The null orbit equation is
// u'' = -u + 3u²/2, with u(0)=0 and u'(0)=1/b at infinity.
const angleSteps = 512,
  impactSteps = 2048,
  maxImpact = 16;
const step = (2 * Math.PI) / angleSteps,
  radiusSteps = 512,
  stride = radiusSteps + 1;
export const rayGrid = { angleSteps, radiusSteps, maxImpact };
const acceleration = (u) => u * (1.5 * u - 1);

// Each successive ray reaches larger radii at a given angle. Fill the
// inverse map as we integrate, retaining just the previous ray per angle.
export const paths = new Float32Array((angleSteps + 1) * stride);
const previous = new Float64Array(angleSteps + 1).fill(1);
const next = new Uint16Array(angleSteps + 1).fill(radiusSteps / maxImpact + 1);
for (let column = 0; column <= impactSteps; column++) {
  const b = Math.max(0.00001, (column * maxImpact) / impactSteps);
  let u = 0,
    speed = 1 / b,
    ended = false;
  for (let row = 1; row <= angleSteps; row++) {
    if (!ended) {
      // Leapfrog the ray until it enters the horizon or escapes to infinity.
      speed += 0.5 * step * acceleration(u);
      u += step * speed;
      speed += 0.5 * step * acceleration(u);
      if (u >= 1 || u <= 0) {
        u = Math.min(1, Math.max(0, u));
        ended = true;
      }
    }
    const left = previous[row];
    while (
      next[row] <= radiusSteps &&
      u * next[row] * maxImpact <= radiusSteps
    ) {
      const sample = next[row]++;
      const target = radiusSteps / (sample * maxImpact);
      const fraction = (left - target) / Math.max(left - u, 1e-8);
      paths[row * stride + sample] =
        ((column - 1 + fraction) * maxImpact) / impactSteps;
    }
    previous[row] = u;
  }
}
for (let row = 1; row <= angleSteps; row++) {
  paths.fill(maxImpact, row * stride + next[row], (row + 1) * stride);
}

// Bilinear lookup in angle and emitter radius (in Schwarzschild units).
export function imageRadius(radius, angle, rs) {
  if (angle < step) return radius * Math.sin(angle);
  const row = Math.min(angleSteps - 1, Math.floor(angle / step));
  const sample = Math.min(
    radiusSteps,
    (radius * radiusSteps) / (rs * maxImpact),
  );
  const column = Math.min(radiusSteps - 1, Math.floor(sample));
  const i = row * stride + column,
    j = i + stride;
  const t = sample - column;
  const a = paths[i] + t * (paths[i + 1] - paths[i]);
  const b = paths[j] + t * (paths[j + 1] - paths[j]);
  return rs * (a + (angle / step - row) * (b - a));
}
