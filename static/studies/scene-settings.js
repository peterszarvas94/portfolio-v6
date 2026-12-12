export const solarCoreFraction = 0.66;
export const starCount = 200;

// Canvas uses the hex colors directly. WebGPU converts them once at startup.
export const palette = {
  atlasIce: "#daeaff",
  diskHot: "#fffbea",
  diskWarm: "#ffce81",
  diskCool: "#d67a41",
  diskEdge: "#815044",
  waveCrest: "#f4fbff",
  waveFoam: "#80ffed",
  wavePearl: "#ecaaff",
  waveMiddle: "#5ea4fb",
  waveTrough: "#776ed6",
  chipBoard: "#648c75",
  chipPin: "#c2c8bc",
  chipPackage: "#465055",
  chipTrace: "#c09a5e",
  chipCurrent: "#c1ffdb",
  ocean: "#66e1d8",
  city: "#ffbd68",
  corona: "#ff8445",
  sun: "#ffce75",
  satellite: "#effffb",
  highlight: "#fffae9",
};
export const satellites = { stride: 397 };
export const lens = {
  radius: 0.14,
  strengthGain: 0.2,
  feedingPeriod: 6,
  crossingWidth: 0.32,
};
// One cycle runs from the board edge through the pins, then out across the die.
export const circuit = {
  speed: 0.6,
  pins: 0.42,
  die: 0.58,
  pulseWidth: 0.16,
};

export function rgbChannels(hex) {
  return hex
    .slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16) / 255);
}
