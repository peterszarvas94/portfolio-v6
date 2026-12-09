const tau = 2*Math.PI;

export function parallax([a,b,r,light],i,t,angle){
  // Two depth bands share a projection: jitter along the sightline vanishes
  // when viewed head-on and spreads into two soft sheaves when turned.
  const layer=i%2?1:-1;
  const ring=Math.floor(r*6);
  const radius=.49+ring*.115+.012*Math.sin(b);
  const phase=a+.045*Math.sin(t*.25);
  const contour=1+.13*Math.cos(3*phase-.5);
  const x=radius*contour*Math.cos(phase);
  const y=radius*contour*Math.sin(phase);
  const depth=layer*(.42+.33*Math.sin(2*phase)+.3*Math.cos(b));
  const projected=x*Math.cos(angle)+depth*Math.sin(angle);
  return [projected*.96+y*.27,y*.96-projected*.27,.2*layer+.2*light,
    layer>0?'#d8dcce':'#83b4af'];
}

export function galaxy([a,b,r,light],i,t,alternate){
  const core=i%5===0;
  const radius=core?.37*r**1.5:1.55*r**.84;
  const arm=(i%3)*tau/3;
  const dust=(Math.sin(b)+Math.cos(a))*(.19+.23*r);
  const phase=core||i%7===0?a:arm+4.4*Math.log1p(radius*1.6)+dust;
  const orbit=phase+t*(.065+.045/(1+radius));
  const x=radius*Math.cos(orbit), depth=radius*Math.sin(orbit);
  const height=Math.sin(b)*(.03+.13*Math.exp(-radius*4));
  const y=depth*(alternate?.16:.68)+height;
  const tint=radius<.27?(light>.6?'#fff5cd':'#ffae65'):
    light>.83?'#eeeaff':i%3===1?'#91dcff':'#b4a1f2';
  return [x*.96+y*.28,y*.96-x*.28,.68-radius*.54,tint];
}

export function probe([a,b,r],i,t,alternate){
  const part=i%100, v=b/tau, side=i%2?1:-1;
  let x,y,z;
  if(part<46){
    // Solar cells: gridded wings with a narrow gap between each module.
    const column=Math.floor(r*7);
    x=side*(.49+.16*column+.146*v);
    y=(a/tau-.5)*.62;
    if(part%4===0)x=side*(.49+.16*column);
    if(part%4===1)y=(Math.round(a/tau*4)/4-.5)*.62;
    z=y*.52;
  }else if(part<65){
    x=(r-.5)*.7;y=(v-.5)*.63;z=(a/tau-.5)*.66;
    if(part%3===0)x=.35;
    else if(part%3===1)y=-.315;
    else z=.33;
  }else if(part<87){
    const radius=part%4===0?.45:Math.sqrt(r)*.45;
    const dishAngle=.42+.14*Math.sin(t*.72);
    const rim=radius*Math.cos(a), bowl=-radius*radius*.96;
    x=.12+rim*Math.cos(dishAngle)-bowl*Math.sin(dishAngle);
    y=-.45+rim*Math.sin(dishAngle)+bowl*Math.cos(dishAngle);
    z=radius*Math.sin(a);
  }else if(part<91){
    x=.12+.16*r;y=-.45-.43*r;z=0;
  }else if(part<96){
    x=side*(.3+.22*r);y=.02+.03*Math.sin(a);z=.03*Math.cos(a);
  }else{
    const phase=(t*.33+r*.13)%1;
    const radius=.07+phase*.28;
    x=.27+phase*.22+radius*Math.cos(a);
    y=-.89-phase*.37+radius*.2*Math.cos(a);
    z=radius*Math.sin(a);
  }
  const yaw=(alternate?.85:.19)+.13*Math.sin(t*.4);
  const horizontal=x*Math.cos(yaw)+z*Math.sin(yaw);
  const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
  const vertical=y+.35*depth+.18;
  return [horizontal*.97+vertical*.24,vertical*.97-horizontal*.24,part<46?-.33+v*.65:depth+.35];
}

// Coordinates and halo radii in the sky chart's projection.
const stations=[
  [-1.34,.42,.12],[-.83,-.44,.15],[-.13,.14,.23],
  [.32,-.79,.11],[1.29,-.31,.17],[.91,.73,.13]
];
const routes=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,2],[2,0]];
export function starRelay([a,b,r],i,t,alternate){
  const phase=(t*(alternate?.92:.43)+.4)%routes.length;
  const hop=Math.floor(phase);
  let x,y,shade;
  if(i%100<63){
    const [cx,cy,radius]=stations[i%stations.length];
    const halo=i%7<2;
    const spread=halo?radius*(1+r*.09):radius*r**2.5;
    x=cx+spread*Math.cos(a);
    y=cy+spread*Math.sin(a)*(halo?.61:1);
    shade=halo?-.35:1-r;
  }else{
    const packet=i%100>=92;
    const edge=packet?hop:i%routes.length;
    const [from,to]=routes[edge];
    const [ax,ay]=stations[from], [bx,by]=stations[to];
    const u=packet?Math.max(0,phase-hop-.12*r):r;
    const arc=.10*Math.sin(Math.PI*u);
    const width=packet?.022:.008;
    x=ax+(bx-ax)*u-(by-ay)*arc+width*Math.cos(b);
    y=ay+(by-ay)*u+(bx-ax)*arc+width*Math.sin(b);
    shade=packet?1.4:-.87;
  }
  return [x+.023*Math.sin(t*.31+y),y+.025*Math.cos(t*.32+x),shade];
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
