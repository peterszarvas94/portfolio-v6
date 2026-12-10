const atlasClusters = [
  [-0.98, 0.34, -0.55],
  [-0.12, -0.15, 0.04],
  [0.38, 0.46, -0.96],
  [0.62, -0.21, 0.38],
  [-0.49, 0.18, 0.97],
  [-0.36, -0.55, -0.97],
  [1.18, 0.12, -0.46],
  [0.74, 0.38, 1.01],
  [-1.23, -0.19, 0.5],
];
export const atlasStars = Array.from({ length: 24 }, (_, i) => {
  const cluster = atlasClusters[i % atlasClusters.length];
  const center = cluster.map((center, axis) => {
    const hash = Math.sin(i * 78.233 + axis * 12.9898 + 1) * 43758.5453;
    const offset = 2 * (hash - Math.floor(hash)) - 1;
    if (i < 16) return center + 0.34 * offset;
    return offset * (axis === 1 ? 0.72 : 1.38);
  });
  const bias = 0.5 + 0.5 * Math.sin(center[0] * 18 + center[2] * 7);
  return { center, radius: bias < 0.25 ? 0 : 0.026 * bias ** 2 };
});
// Route indices refer only to the nine largest stars, ranked by radius.
export const atlasNodes = [...atlasStars]
  .sort((a, b) => b.radius - a.radius)
  .slice(0, 9)
  .map((star) => star.center);
export const atlasRoute = [1, 8, 0, 2, 3, 7, 4, 5, 6, 8, 4, 0, 3];

// Canvas uses the hex colors directly. WebGPU converts them once at startup.
export const palette = {
  atlasIce: "#daeaff",
  diskHot: "#fff5ce",
  diskWarm: "#e5bf83",
  diskCool: "#b38959",
  diskEdge: "#88725b",
  waveCrest: "#f4fbff",
  waveMiddle: "#5ea4fb",
  waveTrough: "#776ed6",
  chipBoard: "#648c75",
  chipPin: "#c2c8bc",
  chipPackage: "#465055",
  chipTrace: "#c09a5e",
  chipCurrent: "#c1ffdb",
  ocean: "#66e1d8",
  satellite: "#effffb",
  launching: "#baf2ed",
  highlight: "#fffae9",
};
export const flight = { stagger: 0.6, climb: 1.25, recall: 1.6 };
export const lens = { radius: 0.14, strengthGain: 0.2, diskContraction: 0.25 };
export const circuit = { speed: 0.6, pulseWidth: 0.22 };

export function rgbChannels(hex) {
  return hex
    .slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16) / 255);
}
