// The URL also works as an expanded page when native fullscreen needs a user gesture.
export function setupFullscreen(stage,onChange){
  const button=stage.querySelector('#expand');
  const field=stage.querySelector('.field');
  const toolbar=stage.querySelector('.coordinates');
  const background=document.querySelectorAll('body > header, body > footer, main > :not(.stage)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let animations=[];
  let nativeFullscreen=false;

  function sync(animate=true){
    const expanded=new URL(location.href).searchParams.has('fullscreen');
    if(expanded===stage.hasAttribute('data-full'))return;
    const moving=[field,toolbar];
    const before=moving.map(el=>el.getBoundingClientRect());
    for(const animation of animations)animation.cancel();
    animations=[];
    stage.toggleAttribute('data-full',expanded);
    onChange();
    for(const el of background)el.inert=expanded;
    button.title=expanded?'Exit fullscreen':'Fullscreen';
    button.setAttribute('aria-label',button.title);
    if(!expanded && document.fullscreenElement){
      nativeFullscreen=false;
      document.exitFullscreen().catch(()=>{});
    }
    if(!animate || reduced.matches)return;

    const timing={duration:480,easing:'cubic-bezier(.22,.8,.25,1)'};
    moving.forEach((el,i)=>{
      const from=before[i],to=el.getBoundingClientRect();
      const scale=el===field?`scale(${from.width/to.width},${from.height/to.height})`:'';
      animations.push(el.animate([
        {transformOrigin:'0 0',transform:`translate(${from.x-to.x}px,${from.y-to.y}px) ${scale}`},
        {transformOrigin:'0 0',transform:'none'}
      ],timing));
    });
    if(!expanded)for(const el of stage.querySelectorAll('article,.status')){
      animations.push(el.animate([{opacity:0},{opacity:1}],timing));
    }
  }

  function leave(){
    if(!stage.hasAttribute('data-full'))return;
    if(history.state?.sceneFullscreen){history.back();return}
    const url=new URL(location.href);
    url.searchParams.delete('fullscreen');
    history.replaceState(history.state,'',url);
    sync();
  }

  button.addEventListener('click',()=>{
    if(stage.hasAttribute('data-full')){leave();return}
    const url=new URL(location.href);
    url.searchParams.set('fullscreen','1');
    history.pushState({sceneFullscreen:true},'',url);
    sync();
    document.documentElement.requestFullscreen?.().catch(()=>{});
  });
  addEventListener('popstate',()=>sync());
  document.addEventListener('fullscreenchange',()=>{
    if(nativeFullscreen && !document.fullscreenElement)leave();
    nativeFullscreen=Boolean(document.fullscreenElement);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !document.fullscreenElement)leave();
  });
  sync(false);
}
