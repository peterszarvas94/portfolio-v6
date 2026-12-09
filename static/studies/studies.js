const studies = [
  {slug:'gravity', name:'Gravity Well', type:'Particle dynamics', color:'#ffa463', description:'A ribbon of stardust caught in the pull of an invisible mass.', action:['Invert field','Restore field'], modes:['Attraction','Repulsion']},
  {slug:'relay', name:'Atlas Relay', type:'Orbital telemetry', color:'#66e1d8', description:'A holographic world stitched together by signals that never sleep.', action:['Scan poles','Scan equator'], modes:['Equatorial','Polar']},
  {slug:'echo', name:'Echo Array', type:'Signal processing', color:'#c29bff', description:'A distant transmission takes shape, one frequency at a time.', action:['Retune signal','Reset signal'], modes:['Band 01','Band 02']},
  {slug:'lunar', name:'Lunar Survey', type:'Surface mapping', color:'#d4e5ac', description:'Raking light traces the contours of an uncharted crater.', action:['Raise terrain','Lower terrain'], modes:['Surface','Relief']},
  {slug:'transit', name:'Slipstream', type:'Deep space transit', color:'#7bbaff', description:'A navigation corridor bends the star field around a single vanishing point.', action:['Engage drive','Idle drive'], modes:['Cruise','Warp']}
];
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
  const accent=studies[index].color;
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
  if(index===0 || index===1){
    for(let i=0;i<grains.length;i+=mini?3:1){
      const [a,b,grain,light]=grains[i];
      let x,y,z;
      if(index===0){
        const radius=1+.22*Math.cos(3*a+time*.28)+(.23+.09*Math.sin(2*a))*Math.cos(b);
        const angle=a+time*.07;
        x=radius*Math.cos(angle);
        z=radius*Math.sin(angle);
        y=.48*Math.sin(2*a+time*.3)+(alternate?.46:.27)*Math.sin(b);
      }else{
        const lat=Math.asin(2*grain-1);
        const coast=Math.sin(3*a+lat*4)+.55*Math.cos(6*lat-2*a)+.3*Math.sin(11*a+4*lat);
        if(coast<.05 && i%5!==0) continue;
        x=Math.cos(lat)*Math.cos(a+time*.16);
        z=Math.cos(lat)*Math.sin(a+time*.16);
        y=Math.sin(lat);
      }
      const v=y*.91+z*(index===0?.45:.31);
      const tilt=index===0?-.44:alternate?.72:-.2;
      const px=x*Math.cos(tilt)-v*Math.sin(tilt), py=x*Math.sin(tilt)+v*Math.cos(tilt);
      ctx.globalAlpha=Math.max(.12,.51+z*.3+light*.23);
      ctx.fillStyle=light>.9?'#fff2dc':index===0?(grain>.41?accent:'#d75e2b'):accent;
      const dot=(.004+light*.008)*(mini?1.7:1);
      ctx.fillRect(px,py,dot,dot);
    }
    ctx.globalAlpha=1;
    for(let i=0;i<2;i++){
      ctx.beginPath();
      ctx.ellipse(0,0,1.66-i*.08,index===1?.4+i*.06:.81+i*.14,-.38+i*.1,0,tau);
      ctx.lineWidth=.004;ctx.strokeStyle=accent+'75';ctx.stroke();
    }
  }else if(index===2 || index===3){
    for(let row=0;row<49;row++){
      const depth=row/48;
      const points=[];
      for(let j=0;j<=140;j++){
        const x=(j/70-1)*1.45;
        let lift;
        if(index===2){
          const frequency=alternate?15:8;
          lift=Math.exp(-2.2*x*x)*(.45+.44*Math.sin(x*frequency+depth*7+time))*Math.sin(depth*Math.PI);
        }else{
          const r=Math.hypot(x*.88,(depth-.5)*2.1);
          lift=(.53*Math.exp(-65*(r-.48)**2)-.22*Math.exp(-9*r*r)+.05*Math.sin(13*x+depth*19+time*.35))*(alternate?1.8:1);
        }
        points.push([x*(.79+depth*.32),depth*1.52-.58-lift+x*(index===2?-.23:.14)]);
      }
      ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points)ctx.lineTo(...p);
      ctx.lineTo(points.at(-1)[0],2);ctx.lineTo(points[0][0],2);ctx.fillStyle='#0c1316';ctx.fill();
      line(ctx,points,accent+ (row%5===0?'fc':'98'),.006);
    }
  }else{
    for(const [a,b,r] of grains.slice(0,mini?350:1000)){
      const depth=(r+time*(alternate?.39:.085))%1;
      const radius=.07+depth**2*1.95, angle=a+depth*1.5;
      const x=Math.cos(angle)*radius, y=Math.sin(angle)*radius*.82;
      line(ctx,[[x,y],[x*(1+depth*.12*(alternate?4:1)),y*(1+depth*.12*(alternate?4:1))]],b>4?'#d9eaff':accent+'97',.001+depth*.008);
    }
  }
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
  $('#motion').textContent=paused?'▷ Play motion':'Ⅱ Pause motion';
  if(!paused&&!document.hidden)frame=requestAnimationFrame(animate);
}
function select(){
  index=Math.max(0,studies.findIndex(s=>location.hash==='#'+s.slug));
  const study=studies[index];alternate=false;time=0;
  document.documentElement.style.setProperty('--accent',study.color);
  $('#type').textContent=`STUDY ${number(index)} / ${study.type.toUpperCase()}`;
  $('#title').textContent=study.name==='Slipstream'?'Slipstream':study.name.replace(' ','\n');
  $('#description').textContent=study.description;
  $('#figure').textContent=number(index);
  $('#system').textContent=study.slug.toUpperCase();
  cards.forEach((card,i)=>{if(i===index)card.setAttribute('aria-current','true');else card.removeAttribute('aria-current')});
  controls();
}
function controls(){
  $('#action').textContent=studies[index].action[Number(alternate)]+'　↗';
  $('#mode').textContent='MODE / '+studies[index].modes[Number(alternate)].toUpperCase();
  render();
}
$('#action').onclick=()=>{alternate=!alternate;controls()};
$('#motion').onclick=()=>{paused=!paused;motion()};
preference.onchange=()=>{paused=preference.matches;motion()};
addEventListener('hashchange',()=>{
  select();
  if(matchMedia('(max-width:700px)').matches) $('.stage').scrollIntoView({block:'start'});
});
document.addEventListener('visibilitychange',motion);
new ResizeObserver(()=>{render();cards.forEach((card,i)=>draw(card.querySelector('canvas'),i,0,false,true))}).observe(document.body);
select();motion();
