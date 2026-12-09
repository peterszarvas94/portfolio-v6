import {palette,flight,lens} from './scene-settings.js';

const tau = 2*Math.PI;
export const schwarzschildRadius=strength=>lens.radius*(1+lens.strengthGain*strength);

export function horizon([a,b,r,light],i,t,strong){
  const radius=3*lens.radius+1.18*r**1.6;
  const phase=a+t*.12/radius**1.5;
  // Differential rotation draws ripples in the gas into spiral filaments.
  const ripple=Math.sin(phase*3-13*radius-t*.09);
  // Concentrate stars in winding lanes that become visible from either pole.
  const lane=Math.sin(38*radius+phase*2+.6*ripple);
  const orbit=(radius+r*(.037*lane+.035*ripple+.009*Math.sin(b)))*(1-lens.diskContraction*strong);
  const height=.014*Math.sin(b)+.01*ripple;
  const heat=1-r+.13*ripple;
  const tint=heat>.86?palette.diskHot:heat>.58?palette.diskWarm:heat>.28?palette.diskCool:palette.diskEdge;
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

export function waveform([a,b],i,t,harmonized){
  // Give each dot a cell so it can settle into order without crossing the field.
  const column=i%85, row=Math.floor(i/85);
  const x=((column+(1-harmonized)*a/tau+harmonized*.5)/85-.5)*2.8;
  const z=((row+(1-harmonized)*b/tau+harmonized*.5)/80-.5)*2.35;
  let height=.24*Math.sin(6*x-t)+.22*Math.sin(6*z-t);
  if(harmonized<1){
    const drift=Math.sin(2.1*z+.87*x-.29*t)+.55*Math.cos(2.8*x-1.4*z+.18*t);
    const swell=Math.sin(3.8*x+1.7*z-.86*t+1.35*drift);
    const cross=Math.sin(3.1*z-1.6*x-.61*t-.79*drift);
    const ripple=Math.cos(6.7*z+3.6*x+.72*t+1.6*cross);
    const freeHeight=(.22+.055*drift)*swell+.16*cross+.07*ripple;
    height=freeHeight+(height-freeHeight)*harmonized;
  }
  const depth=.97*z-.24*x;
  const crest=height+.5;
  const tint=height>.18?palette.waveCrest:height>-.08?palette.waveMiddle:palette.waveTrough;
  return [.97*x+.24*z,.34*depth-.94*height,.94*depth+.34*height,
    -.38+1.45*crest,tint];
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

const crew=[];

export function prepareSatellites(grains){
  grains.forEach((grain,i)=>globe(grain,i,0,false));
  for(let site=0;site<grains.length;site+=397){
    const [x,y,z]=atlas[site];
    const distance=i=>(atlas[i][0]-x)**2+(atlas[i][1]-y)**2+(atlas[i][2]-z)**2;
    const nearby=grains.map((_,i)=>i).filter(i=>!crew[i] && i%397!==0);
    nearby.sort((a,b)=>distance(a)-distance(b));
    [site,...nearby.slice(0,7)].forEach((i,corner)=>{
      crew[i]={site,corner,delay:grains[site][2],brightness:grains[site][3]};
    });
  }
  return crew;
}

export function globe([a,b,r],i,t,launched,recallAt=null){
  if(!atlas[i]){
    const lon=a-Math.PI;
    let lat=Math.asin(2*r-1);
    const land=continents.some(poly=>contains(poly,lon*360/tau,lat*360/tau));
    if(!land) lat=Math.round(lat*9)/9;
    atlas[i]=[...globePoint(lon,lat),land?.25:-.68,land?palette.satellite:palette.ocean];
  }
  if(!launched || !crew[i])return atlas[i];
  const {site,corner,delay,brightness}=crew[i];
  const [x,y,z]=atlas[site];
  const [homeX,homeY,homeZ,shade]=atlas[i];
  const age=Math.max(0,(recallAt??t)-flight.stagger*delay);
  const climb=easeFlight(age/flight.climb);
  const descent=recallAt===null?0:easeFlight((t-recallAt)/flight.recall);
  const lift=climb*(1-descent);
  if(!lift)return atlas[i];
  const radius=1+(.22+.12*brightness)*lift;
  let angle=age*(.19+.08*delay)*climb;
  // Take the short way home along the orbital plane, never through the globe.
  angle=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-descent);
  const east=Math.hypot(x,z)||1;
  const along=Math.sin(angle)*Math.hypot(x,y,z);
  const forward=Math.cos(angle);
  // Eight surface dots fold into the corners of a slowly tumbling cube.
  const half=.034*lift, spin=.55+delay+t*.22;
  const dx=corner&1?half:-half, dy=corner&2?half:-half, dz=corner&4?half:-half;
  const side=dx*Math.cos(spin)+dz*Math.sin(spin);
  const depth=dz*Math.cos(spin)-dx*Math.sin(spin);
  return [radius*(x*forward+z/east*along)+(homeX-x)*(1-lift)+side,
    radius*y*forward+(homeY-y)*(1-lift)+dy*.91-depth*.41,
    radius*(z*forward-x/east*along)+(homeZ-z)*(1-lift)+depth*.91+dy*.41,
    shade+(1.4-shade)*lift,climb<1 || descent>0?palette.launching:palette.satellite,true];
}
