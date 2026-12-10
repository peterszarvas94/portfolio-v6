// Backward null rays from a distant observer, in Schwarzschild-radius units.
// u = Rs/r, b = impact parameter / Rs. The null orbit equation is
// u'' = -u + 3u²/2, with u(0)=0 and u'(0)=1/b at infinity.
const angleSteps = 512,
  impactSteps = 2048,
  maxImpact = 16;
const step = (2 * Math.PI) / angleSteps,
  stride = impactSteps + 1;
export const paths = new Float32Array((angleSteps + 1) * stride);
export const rayGrid = { angleSteps, impactSteps, maxImpact };
const acceleration = (u) => u * (1.5 * u - 1);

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
    paths[row * stride + column] = u;
  }
}

// At a given swept angle, invert the ray table to find the point on the
// observer's image plane whose ray passes through the emitting gas.
export function imageRadius(radius, angle, rs) {
  if (angle < step) return radius * Math.sin(angle);
  const row = Math.min(angleSteps - 1, Math.floor(angle / step));
  const weight = Math.min(1, angle / step - row),
    offset = row * stride;
  const target = rs / radius;
  function inverseRadius(column) {
    const first = paths[offset + column];
    return first + weight * (paths[offset + stride + column] - first);
  }
  let lo = 0,
    hi = impactSteps;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (inverseRadius(mid) > target) lo = mid;
    else hi = mid;
  }
  const left = inverseRadius(lo),
    right = inverseRadius(hi);
  const fraction = left === right ? 0 : (left - target) / (left - right);
  return (
    (rs * maxImpact * (lo + Math.min(1, Math.max(0, fraction)))) / impactSteps
  );
}
