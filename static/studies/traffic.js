import {globePoint} from './forms.js';

const cities={
  london:[0,51], frankfurt:[9,50], lagos:[3,6], capeTown:[18,-34],
  newYork:[-74,41], sanFrancisco:[-122,38], saoPaulo:[-47,-24],
  dubai:[55,25], singapore:[104,1], tokyo:[140,36], sydney:[151,-34]
};
const hubs=Object.fromEntries(Object.entries(cities).map(([name,[lon,lat]])=>
  [name,globePoint(lon*Math.PI/180,lat*Math.PI/180)]));
const links=[
  ['newYork','london'],['london','frankfurt'],['frankfurt','dubai'],
  ['london','lagos'],['lagos','capeTown'],['saoPaulo','lagos'],
  ['newYork','saoPaulo'],['sanFrancisco','newYork'],['sanFrancisco','tokyo'],
  ['tokyo','singapore'],['singapore','sydney'],['dubai','singapore'],['capeTown','singapore']
];
const routes=links.map(([from,to])=>{
  const a=hubs[from],b=hubs[to];
  const distance=Math.hypot(...a.map((v,i)=>v-b[i]));
  return Array.from({length:65},(_,j)=>{
    const t=j/64, p=a.map((v,i)=>v+(b[i]-v)*t);
    const radius=1+.22*distance*Math.sin(Math.PI*t);
    const scale=radius/Math.hypot(...p);
    return p.map(v=>v*scale);
  });
});

export function drawTraffic(ctx,time,cy,sy,cp,sp){
  function project([x,y,z]){
    const depth=z*cy-x*sy;
    const px=x*cy+z*sy, py=y*cp-depth*sp;
    if(depth*cp+y*sp<0 && px*px+py*py<1)return null;
    return [px,py];
  }
  function dot(point,size,color){
    if(!point)return;
    ctx.beginPath();ctx.arc(...point,size,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();
  }
  routes.forEach((route,i)=>{
    ctx.beginPath();
    let connected=false;
    for(const point of route){
      const xy=project(point);
      if(xy){
        if(connected)ctx.lineTo(...xy);else ctx.moveTo(...xy);
      }
      connected=Boolean(xy);
    }
    ctx.lineWidth=.008;ctx.strokeStyle='#89e8ff99';ctx.stroke();
    const step=((time/(4+i%4)+i*.381)%1)*64, j=Math.floor(step);
    const packet=route[j].map((v,k)=>v+(route[j+1][k]-v)*(step-j));
    const xy=project(packet);
    dot(xy,.032,'#92eeff40');dot(xy,.014,'#ecffff');
  });
  for(const hub of Object.values(hubs)){
    const xy=project(hub);
    dot(xy,.042,'#74e6ff35');dot(xy,.018,'#d7ffff');
  }
}
