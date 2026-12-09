import {horizon,gravity,globe,waveform,chip} from './forms.js';
import {blackHoleFrame} from './black-hole.js';

const studies = [
  {slug:'event-horizon', name:'Who am I?', type:'Accretion vortex', form:horizon, color:'#c7b9a2', description:'I like computers. I build web applications and tinker with the machines that run them.', action:['Warm disc','Cool disc'], modes:['Quiet','Warm']},
  {slug:'gravity', name:'Independent projects', type:'Gravity well', form:gravity, color:'#ffa463', description:'From Bandcash to a wedding invitation. Web apps and sites I build end to end.', action:['Invert field','Restore field'], modes:['Attraction','Repulsion']},
  {slug:'relay', name:'Open source', type:'Orbital atlas', form:globe, color:'#66e1d8', description:'Templucide, Vanilia, Tint. Small tools built to be used in other people’s projects.', action:['Tilt globe','Level globe'], modes:['Equatorial','Polar']},
  {slug:'echo', name:'Experience', type:'Oscilloscope', form:waveform, color:'#c29bff', description:'From Windows Server and Azure at IBM / Kyndryl to full-stack development at Eviden / Atos.', action:['Retune signal','Reset signal'], modes:['Band 01','Band 02']},
  {slug:'chip', name:'The Lab', type:'Exploded chip', form:chip, color:'#b6e89a', description:'My homelab is where I try things: Linux, self-hosting, and running language models locally.', action:['Assemble chip','Separate layers'], modes:['Exploded','Assembled']}
];
let angle=0, pitch=0, drag=null;
const $ = selector => document.querySelector(selector);
const tau = Math.PI * 2;
let seed = 41;
function random() {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const grains = Array.from({length:6800}, () => [random()*tau,random()*tau,random(),random()]);
const stars = grains.slice(0,200);
const number = i => String(i+1).padStart(2,'0');
const positions=new Float32Array(grains.length*3);
let origin=null, morphStart=0, painted=false;

function line(ctx, points, color, width=1) {
  ctx.beginPath();
  for (const [i,[x,y]] of points.entries()) {
    if (i===0) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  }
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke();
}

function draw(canvas,index,time,alternate,mini=false) {
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if (!w || !h) return;
  const ratio=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const study=studies[index];
  const accent=study.color;
  for(const [a,b,size] of stars){
    ctx.fillStyle=size>.9?'#b4c6bc99':'#96ada657';
    ctx.fillRect(a/tau*w,b/tau*h,size+.3,size+.3);
  }
  const unit=Math.min(w/3.5,h/(mini?2.45:2.9));
  ctx.translate(w*.51,h*.51);
  ctx.scale(unit,unit);
  const haze=ctx.createRadialGradient(0,0,.03,0,0,1.7);
  haze.addColorStop(0,accent+'18'); haze.addColorStop(1,accent+'00');
  ctx.fillStyle=haze; ctx.fillRect(-2,-2,4,4);
  const progress=mini||!origin?1:Math.min(1,(time-morphStart)/.8);
  const mix=progress*progress*(3-2*progress);
  const yaw=mini?0:angle;
  const vortex=study.form===horizon;
  const shader=vortex && blackHoleFrame(w,h,time,yaw,mini?0:pitch,alternate);
  const tilt=(mini?0:pitch)-(vortex?.16:0);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(tilt),sp=Math.sin(tilt);
  const coreRadius=vortex&&!shader?.49*mix:0;
  if(coreRadius>0){
    // A grazing light defines the curvature while the unlit limb stays black.
    const surface=ctx.createRadialGradient(-.36*coreRadius,-.4*coreRadius,0,0,0,coreRadius);
    surface.addColorStop(0,'#262128');
    surface.addColorStop(.55,'#15141c');
    surface.addColorStop(.93,'#06080b');
    surface.addColorStop(1,'#30231e');
    ctx.beginPath();ctx.arc(0,0,coreRadius,0,tau);
    ctx.fillStyle=surface;ctx.fill();
  }
  for(let i=0;i<grains.length;i++){
    if(mini && grains[i][3]<.5) continue;
    const grain=grains[i], light=grain[3], offset=i*3;
    const [px,py,pz,shade,tint]=study.form(grain,i,time,alternate);
    const depth=pz*cy-px*sy;
    let x=px*cy+pz*sy;
    let y=py*cp-depth*sp;
    const cameraDepth=depth*cp+py*sp;
    let z=shade+.55*cameraDepth;
    if(vortex){
      // The near disc crosses the frame; light from its far side bends
      // over the core, with a fainter secondary image passing underneath.
      const behind=Math.max(0,-(depth*cp+py*sp));
      const radius=Math.hypot(px,pz);
      const lift=behind/radius*(.52+.13*radius)*Math.abs(cp)**2;
      const secondary=i%6===0;
      y+=secondary?lift*.96:-lift;
      if(secondary && behind>0)z-=.75;
      const screenX=x*.988+y*.155;
      y=y*.988-x*.155;
      x=screenX;
    }
    if(mix<1){
      x=origin[offset]+(x-origin[offset])*mix;
      y=origin[offset+1]+(y-origin[offset+1])*mix;
      z=origin[offset+2]+(z-origin[offset+2])*mix;
    }
    if(!mini){
      positions[offset]=x;positions[offset+1]=y;positions[offset+2]=z;
    }
    if(shader && mix===1)continue;
    if(coreRadius>0){
      const surfaceDepthSquared=coreRadius*coreRadius-x*x-y*y;
      if(surfaceDepthSquared>0 && cameraDepth<Math.sqrt(surfaceDepthSquared))continue;
    }
    const opacity=Math.min(1,Math.max(.09,.43+.45*z+.23*light));
    ctx.fillStyle=tint??(light>.91?'#fffae9':accent);
    const size=(.005+.009*light)*(mini?1.8:1)*(vortex?.85:1);
    ctx.globalAlpha=shader?opacity*(1-mix):opacity;
    ctx.fillRect(x,y,size,size);
  }
  ctx.globalAlpha=1;
  if(shader){
    ctx.save();
    ctx.globalAlpha=mix;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.drawImage(shader,0,0,w,h);
    ctx.restore();
  }
  if(!mini){painted=true;if(progress===1)origin=null}
  if(!mini){
    const markerX=w*.32/unit;
    for(const side of [-1,1]){
      line(ctx,[[side*markerX,-.06],[side*markerX,.06]],'#9baaa678',.005);
      line(ctx,[[side*markerX-.06,0],[side*markerX+.06,0]],'#9baaa678',.005);
    }
  }
}

let index=0, alternate=false, time=0, frame=0, last=0;
const preference=matchMedia('(prefers-reduced-motion: reduce)');
let paused=preference.matches;
const cards=studies.map((study,i)=>{
  const card=document.createElement('a');
  card.href='#'+study.slug;
  card.innerHTML=`<div class="thumb"><canvas aria-hidden="true"></canvas><span>${number(i)}</span></div><div class="card-caption">${study.name}<small aria-hidden="true">↗</small></div>`;
  $('nav').append(card);return card;
});
function render(){draw($('#scene'),index,time,alternate)}
function animate(now){
  if(now-last>=33){
    if(last){
      const elapsed=Math.min(now-last,100)/1000;
      time+=elapsed;
      if(!drag)angle=(angle+elapsed*(index===0?.065:.15))%tau;
    }
    last=now;render();
  }
  frame=requestAnimationFrame(animate);
}
function motion(){
  cancelAnimationFrame(frame);last=0;
  if(paused && origin){origin=null;render()}
  $('#motion').textContent=paused?'▷ Play motion':'Ⅱ Pause motion';
  if(!paused&&!document.hidden)frame=requestAnimationFrame(animate);
}
function select(){
  beginMorph();
  index=Math.max(0,studies.findIndex(s=>location.hash==='#'+s.slug));
  const study=studies[index];alternate=false;
  angle=0;pitch=0;drag=null;
  document.documentElement.style.setProperty('--accent',study.color);
  $('#type').textContent=`STUDY ${number(index)} / ${study.type.toUpperCase()}`;
  $('#title').textContent=study.name==='Independent projects'?'Independent\nprojects':study.name;
  $('#description').textContent=study.description;
  $('#figure').textContent=number(index);
  $('#system').textContent=study.slug.toUpperCase();
  cards.forEach((card,i)=>{if(i===index)card.setAttribute('aria-current','true');else card.removeAttribute('aria-current')});
  controls();
}
function controls(){
  const study=studies[index];
  $('#action').textContent=study.action[Number(alternate)]+'　↗';
  $('#mode').textContent='MODE / '+study.modes[Number(alternate)].toUpperCase();
  render();
}
function beginMorph(){
  origin=painted&&!paused?positions.slice():null;
  morphStart=time;
}
$('#action').onclick=()=>{
  beginMorph();alternate=!alternate;
  controls();
};
const scene=$('#scene');
scene.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,pitch};
  scene.setPointerCapture(e.pointerId);
};
scene.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  origin=null;
  angle=drag.angle+(e.clientX-drag.x)*.009;
  pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,drag.pitch-(e.clientY-drag.y)*.009));
  render();
};
scene.onlostpointercapture=()=>{drag=null};
$('#motion').onclick=()=>{paused=!paused;motion()};
preference.onchange=()=>{paused=preference.matches;motion()};
addEventListener('hashchange',()=>{
  select();
  if(matchMedia('(max-width:700px)').matches) $('.stage').scrollIntoView({block:'start'});
});
document.addEventListener('visibilitychange',motion);
new ResizeObserver(()=>{render();cards.forEach((card,i)=>draw(card.querySelector('canvas'),i,0,false,true))}).observe(document.body);
select();motion();
