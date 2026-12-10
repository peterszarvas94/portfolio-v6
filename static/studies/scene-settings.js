export const atlasFocus = [0.62, -0.21, 0.38];
export const atlasZoom = 12;
export const planets = [
  { radius: 0.017, orbit: 0.54, speed: 0.82, phase: 0.22 },
  { radius: 0.0675, orbit: 1.02, speed: 0.32, phase: 2.85, ringed: true },
  { radius: 0.05, orbit: 1.52, speed: 0.12, phase: 5.42 },
];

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
