const tau = 2*Math.PI;

// Project a square perimeter onto a superellipse: long straight CRT edges
// with rounded corners, sampled without bunching up along the flat sides.
function bezel(angle,width,height){
  const u=Math.cos(angle), v=Math.sin(angle);
  const radius=(u**8+v**8)**(-1/8);
  return [u*radius*width,v*radius*height];
}

function terminalPoint([angle,b,r],i){
  const part=i%100, v=b/tau;
  if(part<41){
    const band=part<12?0:part<21?1:r;
    const [x,y]=bezel(angle,.84+.22*band,.59+.22*band);
    return [x,y-.16+.05*band,.73+.03*band,.12+.4*band];
  }
  if(part<58){
    // The top and right side taper toward the back of the tube.
    const depth=part<46?1:r;
    const width=1.06-depth*.28, height=.81-depth*.24;
    const [x,y]=bezel(angle*.5-Math.PI/2,width,height);
    const top=part%2===0;
    return [top?(2*v-1)*width:x,top?-height-.11:y-.11,.76-1.42*depth,-.35];
  }
  if(part<69){
    const row=Math.floor(v*11);
    const depth=.25+r*.59;
    return [1.06-depth*.28,-.45+row*.049,.76-depth*1.42,.5];
  }
  if(part<80){
    const y=(Math.floor(v*34)/33-.5)*1.03, x=(r-.5)*1.51;
    return [x,y-.16,.73+.07*(1-x*x-y*y),-.83];
  }
  if(part<88){
    // Phosphor prompt and block cursor sit on the curved glass.
    const x=part<85?-.52+.13*(1-Math.abs(2*r-1)):-.28+.13*v;
    const y=part<85?-.35+.2*r:-.20+.039*r;
    return [x,y,.80,1];
  }
  if(part<91)return [.61+.16*v,.51+.025*r,.78,.85];
  if(part<94)return [(.5-v)*.68,.69+.2*r,.08,-.15];
  const [x,z]=bezel(angle,.77,.53);
  return [x,.91+.11*v,z,.33];
}
const terminalPoints=[];
export function terminal(grain,i,t,alternate){
  const [x,y,z,shade]=terminalPoints[i]??=terminalPoint(grain,i);
  const yaw=(alternate?-.99:-.34)+.045*Math.sin(t*.58);
  const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
  const scan=(t*.24)%1;
  const phosphor=i%100>=69 && i%100<80;
  const glow=phosphor?1.35*Math.max(0,1-Math.abs(y+.68-scan)/.07):0;
  return [x*Math.cos(yaw)+z*Math.sin(yaw),y*.98+depth*.19,shade+glow];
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
