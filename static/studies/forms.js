// Sample an illustrated lateral cortex. Closely spaced strands describe the
// folds; the cerebellum and tapering stem sit below the rear of the cortex.
const cortex = [
  'M36 101 Q23 91 33 75 Q29 61 46 54 Q46 39 63 36 Q71 20 90 23 Q105 11 124 17 Q142 9 156 17 Q175 13 185 23 Q208 22 216 39 Q235 44 235 59 Q251 71 244 87 Q252 100 238 111 Q230 126 210 123 Q196 133 177 124 Q168 118 155 122 Q145 138 127 136 Q109 145 94 130 Q78 130 74 116 Q48 124 36 101',
  'M40 89 Q43 72 56 70 Q71 67 65 54 Q61 44 75 37',
  'M37 99 Q52 108 60 93 Q66 80 78 82 Q92 85 91 71 Q87 61 96 53',
  'M53 111 Q72 111 75 98 Q80 87 95 92 Q108 96 116 84',
  'M76 64 Q86 60 81 49 Q75 37 89 32 Q101 28 103 20',
  'M96 82 Q106 71 102 62 Q98 53 109 46 Q119 40 112 26',
  'M114 74 Q125 69 119 58 Q117 52 128 43 Q136 36 130 23',
  'M126 85 Q137 76 132 64 Q129 57 143 47 Q155 39 147 22',
  'M76 113 Q87 101 101 102 Q115 102 125 93 Q141 85 148 76 Q153 65 166 62',
  'M90 119 Q99 108 113 111 Q129 114 140 99 Q149 90 162 89',
  'M105 128 Q115 120 127 122 Q141 119 150 107 Q161 97 177 100',
  'M160 22 Q174 34 162 46 Q151 57 152 65',
  'M182 29 Q193 41 179 50 Q162 54 171 70 Q177 79 161 82',
  'M200 37 Q211 50 196 58 Q180 65 186 78 Q194 86 177 91',
  'M218 47 Q226 60 211 67 Q196 73 202 86 Q208 96 191 103',
  'M235 71 Q238 81 223 87 Q214 92 217 100 Q222 108 209 114',
  'M157 116 Q170 105 183 111 Q193 118 203 112'
];
function samplePath(d) {
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',d);
  const length = path.getTotalLength();
  return Array.from({length:Math.ceil(length*2)},(_,i)=>path.getPointAtLength(i/2));
}
const folds = cortex.flatMap(samplePath);
const tau = 2*Math.PI;

export function brain([angle,cross,r,light],i,t,alternate) {
  let x,y,z;
  if(i%10<8){
    const p=folds[Math.floor(r*folds.length)];
    x=(p.x-139+3.4*Math.cos(angle)*light)/83;
    y=(p.y-84+3.4*Math.sin(angle)*light)/83;
    z=.48*Math.sqrt(Math.max(0,1-(x/1.4)**2-(y/.95)**2))+.022*Math.sin(cross);
  }else if(i%10===8){
    const lat=Math.asin(2*r-1);
    x=.52+.39*Math.cos(lat)*Math.cos(angle);
    y=.53+.27*Math.sin(lat);
    z=.29*Math.cos(lat)*Math.sin(angle);
    y=Math.round(y*42)/42;
  }else{
    x=.17+.17*r+.095*(1-.5*r)*Math.cos(angle);
    y=.46+.64*r;
    z=.07*Math.sin(angle);
  }
  const yaw=.18*Math.sin(t*.38)+(alternate?.52:.16);
  const pulse=Math.max(0,Math.cos(x*3-t*1.6))**18;
  return [x*Math.cos(yaw)+z*Math.sin(yaw),y-.08*x,z+.35*pulse];
}

export function gravity([a,b,r],i,t,alternate) {
  const radius=1+.22*Math.cos(3*a+t*.28)+(.23+.09*Math.sin(2*a))*Math.cos(b);
  const orbit=a+t*.12;
  const x=radius*Math.cos(orbit), z=radius*Math.sin(orbit);
  const height=.48*Math.sin(2*a+t*.3)+(alternate?.46:.27)*Math.sin(b);
  const v=height*.91+z*.45;
  return [x*.905+v*.426,v*.905-x*.426,z*.7+r*.17];
}

// Simplified coastlines in longitude/latitude; ocean points form parallels.
const continents=[
  [[-168,68],[-132,71],[-106,74],[-76,82],[-60,62],[-80,50],[-56,49],[-81,25],[-98,18],[-79,9],[-91,14],[-111,22],[-126,49],[-148,61]],
  [[-81,10],[-65,12],[-49,2],[-35,-6],[-44,-23],[-53,-35],[-70,-55],[-76,-41],[-72,-18],[-81,-5]],
  [[-53,59],[-67,77],[-42,84],[-18,76],[-31,66]],
  [[-17,15],[-11,31],[10,37],[33,31],[44,12],[51,11],[41,-8],[32,-30],[20,-35],[12,-18],[9,2],[-6,4]],
  [[-10,36],[-9,44],[2,50],[8,55],[5,62],[26,71],[41,62],[62,69],[100,77],[144,71],[178,64],[160,52],[139,46],[126,39],[121,24],[107,16],[104,2],[96,18],[80,8],[70,23],[58,26],[51,16],[42,13],[33,30],[25,40],[19,37],[12,44],[4,43]],
  [[112,-22],[128,-13],[141,-12],[153,-26],[147,-39],[132,-32],[115,-35]],
];
function contains(points,x,y){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[i], [bx,by]=points[j];
    if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
  }
  return inside;
}
const atlas=[];
export function chip([a,b,r,light],i,t,alternate){
  const layer=i%3, edge=i%4;
  const width=[1,.72,.52][layer];
  let x=(r*2-1)*width, z=(a/tau*2-1)*width;
  if(i%7<3){
    if(edge<2)x=(edge===0?-1:1)*width;
    else z=(edge===2?-1:1)*width;
  }else if(layer!==2){
    // Parallel traces bend outward and end in staggered pads.
    z=Math.round(z*12)/12+Math.max(0,Math.abs(x)-.35)*Math.sign(z)*.32;
    if(edge<2)[x,z]=[z,x];
  }else{
    x=Math.round(x*35)/35;
    z=Math.round(z*35)/35;
  }
  const spacing=(alternate?.16:.53)+.07*Math.sin(t*.8);
  const yaw=.68+.12*Math.sin(t*.45);
  const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
  return [x*Math.cos(yaw)+z*Math.sin(yaw),depth*.47+(.85-layer)*spacing+.024*(b/tau),light*.48+depth*.33];
}

export function waveform([a,b,r],i,t,alternate){
  const x=(a/tau-.5)*3.1;
  const strand=(Math.floor(r*33)-16)/16;
  const phase=x*(alternate?6.6:4.7)-t*1.35+strand*.75;
  const envelope=Math.exp(-.65*x*x);
  const y=Math.sin(phase)*envelope*(.69+.14*strand)+strand*.15;
  const pulse=Math.cos(x*3-t*2)**8;
  return [x,y-x*.10+.009*Math.sin(b),strand*.4+pulse*.45];
}

export function globe([a,b,r],i,t,alternate){
  if(!atlas[i]){
    const lon=a-Math.PI;
    let lat=Math.asin(2*r-1);
    const land=continents.some(poly=>contains(poly,lon*360/tau,lat*360/tau));
    if(!land) lat=Math.round(lat*9)/9;
    atlas[i]=[lon,Math.sin(lat),Math.cos(lat),land];
  }
  const [lon,height,radius,land]=atlas[i];
  const angle=lon+t*.13+.28;
  const x=radius*Math.sin(angle),z=radius*Math.cos(angle);
  const y=-height*.98+z*.18;
  const tilt=alternate?.65:-.15;
  return [x*Math.cos(tilt)-y*Math.sin(tilt),y*Math.cos(tilt)+x*Math.sin(tilt),z*.7+(land?.25:-.68)];
}
