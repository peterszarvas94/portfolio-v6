import {parallax,galaxy,probe,starRelay,gravity,globe,waveform,chip} from './forms.js';

const studies = [
  {slug:'probe', name:'Who am I?', type:'Survey probe', form:probe, color:'#a9cfff', description:'I like computers. I build web applications and tinker with the machines that run them.', action:['Turn probe','Front view'], modes:['Survey','Side view']},
  {slug:'gravity', name:'Independent projects', type:'Gravity well', form:gravity, color:'#ffa463', description:'From Bandcash to a wedding invitation. Web apps and sites I build end to end.', action:['Invert field','Restore field'], modes:['Attraction','Repulsion']},
  {slug:'relay', name:'Open source', type:'Orbital atlas', form:globe, color:'#66e1d8', description:'Templucide, Vanilia, Tint. Small tools built to be used in other people’s projects.', action:['Tilt globe','Level globe'], modes:['Equatorial','Polar']},
  {slug:'echo', name:'Experience', type:'Oscilloscope', form:waveform, color:'#c29bff', description:'From Windows Server and Azure at IBM / Kyndryl to full-stack development at Eviden / Atos.', action:['Retune signal','Reset signal'], modes:['Band 01','Band 02']},
  {slug:'chip', name:'The Lab', type:'Exploded chip', form:chip, color:'#b6e89a', description:'My homelab is where I try things: Linux, self-hosting, and running language models locally.', action:['Assemble chip','Separate layers'], modes:['Exploded','Assembled']}
];
const networkIntro={...studies[0],slug:'star-relay',type:'Star relay',form:starRelay,color:'#ffcd86',action:['Boost signal','Normal speed'],modes:['Cruise','Fast relay']};
const galaxyIntro={...studies[0],slug:'galaxy',type:'Spiral galaxy',form:galaxy,color:'#b9b1ff',action:['Tilt galaxy','Disc view'],modes:['Disc','Edge-on']};
const parallaxIntro={...studies[0],slug:'parallax',type:'Parallax',form:parallax,color:'#b9d1c4',action:['Align clouds','Turn apart'],modes:['Offset','Aligned']};
const intros=[parallaxIntro,galaxyIntro,studies[0],networkIntro];
let intro=parallaxIntro;
const restingAngle=.59;
let angle=restingAngle, drag=null;
function studyAt(index){return index===0?intro:studies[index]}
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
  const study=studyAt(index);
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
  const view=study===parallaxIntro?(mini?restingAngle:angle):alternate;
  for(let i=0;i<grains.length;i++){
    if(mini && grains[i][3]<.5) continue;
    const grain=grains[i], light=grain[3], offset=i*3;
    let [x,y,z,tint]=study.form(grain,i,time,view);
    if(mix<1){
      x=origin[offset]+(x-origin[offset])*mix;
      y=origin[offset+1]+(y-origin[offset+1])*mix;
      z=origin[offset+2]+(z-origin[offset+2])*mix;
    }
    if(!mini){
      positions[offset]=x;positions[offset+1]=y;positions[offset+2]=z;
    }
    ctx.globalAlpha=Math.min(1,Math.max(.09,.43+.45*z+.23*light));
    ctx.fillStyle=tint??(light>.91?'#fffae9':accent);
    const size=(.005+.009*light)*(mini?1.8:1);
    ctx.fillRect(x,y,size,size);
  }
  ctx.globalAlpha=1;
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
    if(last)time+=Math.min(now-last,100)/1000;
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
  if(index===0)intro=intros.find(s=>location.hash==='#'+s.slug)??parallaxIntro;
  const study=studyAt(index);alternate=false;
  angle=restingAngle;drag=null;
  $('#scene').classList.toggle('turnable',study===parallaxIntro);
  const compare=$('#compare');
  compare.hidden=index!==0;
  const next=intros[(intros.indexOf(intro)+1)%intros.length];
  compare.href='#'+next.slug;
  compare.textContent='Try '+next.type.toLowerCase();
  cards[0].href='#'+intro.slug;
  draw(cards[0].querySelector('canvas'),0,0,false,true);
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
  const study=studyAt(index);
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
  angle=alternate?0:restingAngle;
  controls();
};
const scene=$('#scene');
scene.onpointerdown=e=>{
  if(studyAt(index)!==parallaxIntro||!e.isPrimary||e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,angle};
  scene.setPointerCapture(e.pointerId);
};
scene.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  origin=null;
  angle=Math.max(-1.25,Math.min(1.25,drag.angle+(e.clientX-drag.x)*.009));
  if(Math.abs(angle)<.045)angle=0;
  alternate=angle===0;
  controls();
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
