const tau = 2*Math.PI;
export const schwarzschildRadius=strength=>.14*(1+.2*strength);

export function horizon([a,b,r,light],i,t,strong){
  const rs=schwarzschildRadius(strong);
  const radius=3*rs+1.18*r**1.6;
  const phase=a+t*.12/radius**1.5;
  // Differential rotation draws ripples in the gas into spiral filaments.
  const ripple=Math.sin(phase*3-13*radius-t*.09);
  // Concentrate stars in winding lanes that become visible from either pole.
  const lane=Math.sin(38*radius+phase*2+.6*ripple);
  const orbit=radius+r*(.037*lane+.035*ripple+.009*Math.sin(b));
  const height=.014*Math.sin(b)+.01*ripple;
  const heat=1-r+.13*ripple;
  const tint=heat>.86?'#fff5ce':heat>.58?'#e5bf83':heat>.28?'#b38959':'#88725b';
  return [orbit*Math.cos(phase),height,orbit*Math.sin(phase),heat*.55+light*.12,tint];
}

export function gravity([a,b,r,light],i,t,loose) {
  const drift=loose?.22*r*(.8+.2*Math.sin(t*.24+light*tau)):0;
  const radius=1+.22*Math.cos(3*a+t*.28)+(.23+.09*Math.sin(2*a)+drift)*Math.cos(b);
  const orbit=a;
  const x=radius*Math.cos(orbit), z=radius*Math.sin(orbit);
  const height=.48*Math.sin(2*a+t*.3)+(.27+drift)*Math.sin(b);
  const v=height*.91+z*.45;
  return [x*.905+v*.426,v*.905-x*.426,z*.91-height*.45,r*.17];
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
  const yaw=.68;
  const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
  const height=(.85-layer)*spacing+.024*(b/tau);
  return [x*Math.cos(yaw)+z*Math.sin(yaw),depth*.47+height*.88,depth*.88-height*.47,light*.4];
}

export function waveform([a,b,r],i,t,alternate){
  const x=(a/tau-.5)*3.1;
  const strand=(Math.floor(r*33)-16)/16;
  const phase=x*(alternate?6.6:4.7)-t*1.35+strand*.75;
  const envelope=Math.exp(-.65*x*x);
  const y=Math.sin(phase)*envelope*(.69+.14*strand)+strand*.15;
  const pulse=Math.cos(x*3-t*2)**8;
  return [x,y-x*.10+.009*Math.sin(b),strand*.32,pulse*.45];
}

export function globePoint(lon,lat){
  const height=Math.sin(lat),radius=Math.cos(lat),angle=lon+.28;
  const x=radius*Math.sin(angle),z=radius*Math.cos(angle);
  const y=-height*.98+z*.18, tilt=-.15;
  return [x*Math.cos(tilt)-y*Math.sin(tilt),y*Math.cos(tilt)+x*Math.sin(tilt),z*.98+height*.18];
}

const easeFlight=value=>{
  const u=Math.max(0,Math.min(1,value));
  return u*u*(3-2*u);
};

export function globe([a,b,r,light],i,t,effect,recallAt=null){
  if(!atlas[i]){
    const lon=a-Math.PI;
    let lat=Math.asin(2*r-1);
    const land=continents.some(poly=>contains(poly,lon*360/tau,lat*360/tau));
    if(!land) lat=Math.round(lat*9)/9;
    atlas[i]=[...globePoint(lon,lat),land?.25:-.68];
  }
  if(!effect)return atlas[i];
  const [x,y,z,shade]=atlas[i];
  if(effect==='satellites' && i%397===0){
    const age=Math.max(0,(recallAt??t)-1.2*r);
    const climb=easeFlight(age/2.5);
    const descent=recallAt===null?0:easeFlight((t-recallAt)/3.2);
    const lift=climb*(1-descent);
    if(!lift)return atlas[i];
    const radius=1+(.22+.12*light)*lift;
    let angle=age*(.19+.08*r)*climb;
    // Take the short way home along the orbital plane, never through the globe.
    angle=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-descent);
    const east=Math.hypot(x,z)||1;
    const along=Math.sin(angle)*Math.hypot(x,y,z);
    const forward=Math.cos(angle);
    return [radius*(x*forward+z/east*along),radius*y*forward,
      radius*(z*forward-x/east*along),shade+(1.4-shade)*lift,
      climb<1 || descent>0?'#ffe5b6':'#dcfffb',1+2*lift,true];
  }
  if(effect==='aurora' && Math.abs(2*r-1)>.72){
    const wave=.5+.5*Math.sin(3*a+t*.65+2*light);
    const lift=1+.22*wave*light;
    return [x*lift,y*lift,z*lift,.45+wave,light>.64?'#b4a1f2':'#82f7bd',1.25,true];
  }
  if(effect==='meteors' && i%31===0){
    // Each group forms one brief, dotted streak, then settles onto the atlas.
    const group=Math.floor(i/31)%9, progress=(t-.18*group)/2;
    if(progress>0 && progress<1){
      const envelope=Math.sin(Math.PI*progress)**.55;
      const heading=group*2.4, along=1.5*(progress-.5)-.28*light;
      const mx=1.08*Math.cos(heading)-along*Math.sin(heading);
      const my=.85*Math.sin(heading)+along*Math.cos(heading);
      return [x+(mx-x)*envelope,y+(my-y)*envelope,z+(.62-z)*envelope,1,'#ffe5bd',2-light,true];
    }
  }
  if(effect!=='pulse')return atlas[i];
  // A crest travels through the existing dots once per revolution in longitude.
  const pulse=((1+Math.cos(a-Math.PI-t*.7))*.5)**14;
  return [x,y,z,shade+1.65*pulse,undefined,1+.9*pulse];
}
