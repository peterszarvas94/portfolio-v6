// Canvas uses the hex colors directly. WebGPU converts them once at startup.
export const palette={
  diskHot:'#fff5ce', diskWarm:'#e5bf83', diskCool:'#b38959', diskEdge:'#88725b',
  waveCrest:'#f4fbff', waveMiddle:'#5ea4fb', waveTrough:'#776ed6',
  chipBoard:'#648c75', chipPin:'#c2c8bc', chipPackage:'#465055', chipTrace:'#c09a5e', chipCurrent:'#c1ffdb',
  ocean:'#66e1d8', satellite:'#effffb', launching:'#baf2ed', highlight:'#fffae9'
};
export const flight={stagger:.6, climb:1.25, recall:1.6};
export const lens={radius:.14, strengthGain:.2, diskContraction:.25};
export const circuit={speed:.6, pulseWidth:.22};

export function rgbChannels(hex){
  return hex.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255);
}
