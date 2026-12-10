import {
  palette,
  flight,
  lens,
  circuit,
  rgbChannels,
  planets,
  atlasFocus,
  atlasZoom,
} from "./scene-settings.js";
import { rayGrid } from "./schwarzschild.js";

function color(hex) {
  return `vec3f(${rgbChannels(hex).join(",")})`;
}

// Coordinates match Canvas 2D: positive Y points down, positive depth faces the viewer.
export const shader = `
const tau=6.28318530718;
struct View {
  size:vec2f, unit:f32, diameter:f32,
  time:f32, state:f32, yaw:f32, pitch:f32,
  scene:u32, mini:u32, recall:f32, morph:f32,
  accent:vec4f,
  center:vec2f, detail:f32, baseCount:u32,
}
struct Seed { grain:vec4f, home:vec4f, site:vec4f, crew:vec4f, exploded:vec4f, assembled:vec4f, atlasPoint:vec4f }
struct Dot { pos:vec4f, color:vec4f }
@group(0) @binding(0) var<uniform> v:View;
@group(0) @binding(1) var<storage,read> seeds:array<Seed>;
@group(0) @binding(2) var<storage,read> rays:array<f32>;
@group(0) @binding(3) var<storage,read> origins:array<Dot>;
@group(0) @binding(4) var<storage,read_write> dots:array<Dot>;
@group(0) @binding(6) var<storage,read> destinations:array<u32>;


fn lens(radius:f32, sweep:f32, rs:f32)->f32 {
  let step=tau/${rayGrid.angleSteps}.0;
  if sweep<step {return radius*sin(sweep);}
  let row=min(u32(sweep/step),${rayGrid.angleSteps - 1}u);
  let stride=${rayGrid.impactSteps + 1}u;
  let offset=row*stride;
  let weight=clamp(sweep/step-f32(row),0.,1.);
  var lo=0u;
  var hi=${rayGrid.impactSteps}u;
  let inverseRadius=rs/radius;
  while hi-lo>1u {
    let mid=(lo+hi)/2u;
    let sample=mix(rays[offset+mid],rays[offset+stride+mid],weight);
    if sample>inverseRadius {lo=mid;} else {hi=mid;}
  }
  let left=mix(rays[offset+lo],rays[offset+stride+lo],weight);
  let right=mix(rays[offset+hi],rays[offset+stride+hi],weight);
  let fraction=clamp((left-inverseRadius)/max(left-right,1e-8),0.,1.);
  return rs*${rayGrid.maxImpact}.0*(f32(lo)+fraction)/${rayGrid.impactSteps}.0;
}

fn horizon(g:vec4f)->Dot {
  let radius=3.*${lens.radius}+1.18*pow(g.z,1.6);
  let phase=g.x+v.time*.12/pow(radius,1.5);
  let ripple=sin(phase*3.-13.*radius-v.time*.09);
  let lane=sin(38.*radius+phase*2.+.6*ripple);
  let orbit=(radius+g.z*(.037*lane+.035*ripple+.009*sin(g.y)))*(1.-${lens.diskContraction}*v.state);
  let heat=1.-g.z+.13*ripple;
  var color=${color(palette.diskEdge)};
  if heat>.86 {color=${color(palette.diskHot)};}
  else if heat>.58 {color=${color(palette.diskWarm)};}
  else if heat>.28 {color=${color(palette.diskCool)};}
  return Dot(vec4f(orbit*cos(phase),.014*sin(g.y)+.01*ripple,orbit*sin(phase),heat*.55+g.w*.12),vec4f(color,1));
}

fn gravity(g:vec4f)->vec4f {
  let drift=v.state*.22*g.z*(.8+.2*sin(v.time*.24+g.w*tau));
  let radius=1.+.22*cos(3.*g.x+v.time*.28)+(.23+.09*sin(2.*g.x)+drift)*cos(g.y);
  let x=radius*cos(g.x);
  let z=radius*sin(g.x);
  let height=.48*sin(2.*g.x+v.time*.3)+(.27+drift)*sin(g.y);
  let y=height*.91+z*.45;
  return vec4f(x*.905+y*.426,y*.905-x*.426,z*.91-height*.45,g.z*.17);
}

fn wave(g:vec4f,i:u32)->Dot {
  let cell=vec2f(f32(i%85u),f32(i/85u))+mix(g.xy/tau,vec2f(.5),v.state);
  let x=(cell.x/85.-.5)*2.8;
  let z=(cell.y/80.-.5)*2.35;
  let t=v.time;
  var h=.24*sin(6.*x-t)+.22*sin(6.*z-t);
  if v.state<1. {
    let drift=sin(2.1*z+.87*x-.29*t)+.55*cos(2.8*x-1.4*z+.18*t);
    let swell=sin(3.8*x+1.7*z-.86*t+1.35*drift);
    let crossWave=sin(3.1*z-1.6*x-.61*t-.79*drift);
    let freeHeight=(.22+.055*drift)*swell+.16*crossWave+.07*cos(6.7*z+3.6*x+.72*t+1.6*crossWave);
    h=mix(freeHeight,h,v.state);
  }
  let d=.97*z-.24*x;
  var color=${color(palette.waveTrough)};
  if h>.18 {color=${color(palette.waveCrest)};} else if h>-.08 {color=${color(palette.waveMiddle)};}
  return Dot(vec4f(.97*x+.24*z,.34*d-.94*h,.94*d+.34*h,-.38+1.45*(h+.5)),vec4f(color,1));
}

fn atlas(s:Seed)->Dot {
  let white=${color(palette.satellite)};
  var dot=Dot(s.home,vec4f(select(v.accent.rgb,white,s.home.w>0.),1));
  if v.state==0. || s.crew.x<0. {return dot;}
  let delay=s.crew.y;
  let age=max(0.,select(v.recall,v.time,v.recall<0.)-${flight.stagger}*delay);
  let climb=smoothstep(0.,${flight.climb},age);
  let descent=select(smoothstep(0.,${flight.recall},v.time-v.recall),0.,v.recall<0.);
  let lift=climb;
  if lift<=0. {return dot;}
  let site=s.site.xyz;
  let radius=1.+(.22+.12*s.crew.z)*lift;
  let angle=age*(.19+.08*delay)*climb;
  let east=vec3f(site.z,0,-site.x)/max(length(site.xz),1e-6);
  let orbit=site*cos(angle)+east*sin(angle)*length(site);
  let corner=u32(s.crew.x);
  let sides=.034*lift*vec3f(select(-1.,1.,(corner&1u)!=0u),select(-1.,1.,(corner&2u)!=0u),select(-1.,1.,(corner&4u)!=0u));
  let spin=.55+delay+select(v.recall,v.time,v.recall<0.)*.22;
  let d=sides.z*cos(spin)-sides.x*sin(spin);
  let cube=vec3f(sides.x*cos(spin)+sides.z*sin(spin),sides.y*.91-d*.41,d*.91+sides.y*.41);
  dot.pos=vec4f(radius*orbit+(s.home.xyz-site)*(1.-lift)+cube,mix(s.home.w,1.4,lift));
  if descent>0. {
    let end=seeds[destinations[u32(s.crew.w)]].home;
    if descent>=1. {return Dot(end,vec4f(white,1));}
    let direction=mix(normalize(dot.pos.xyz),normalize(end.xyz),descent);
    let altitude=mix(length(dot.pos.xyz),length(end.xyz),descent);
    dot.pos=vec4f(direction/max(length(direction),1e-8)*altitude,mix(dot.pos.w,end.w,descent));
  }
  // The negative alpha flags satellites for far-side occlusion after projection.
  dot.color=vec4f(select(white,${color(palette.launching)},climb<1. || descent>0.),-1);
  return dot;
}

@compute @workgroup_size(64) fn simulate(@builtin(global_invocation_id) id:vec3u) {
  let n=id.x;
  if n>=arrayLength(&dots) {return;}
  // Keep three groups of four per sixteen seeds; thumbnails keep every other group.
  var i=select(n/12u*16u+n%12u,n/4u*8u+n%4u,v.mini!=0u);
  var visibility=1.;
  if n>=v.baseCount {
    let extra=n-v.baseCount;
    i=extra/4u*16u+12u+extra%4u;
    visibility=clamp(v.detail*2.-seeds[i-i%4u].grain.y/tau,0.,1.);
  }
  let s=seeds[i];
  let g=s.grain;
  let secondary=v.scene==0u && i%4u==3u;
  let rs=${lens.radius}*(1.+${lens.strengthGain}*v.state);
  var dot=Dot(vec4f(0),vec4f(select(v.accent.rgb,${color(palette.highlight)},g.w>.91),1));
  switch v.scene {
    case 0u: { dot=horizon(seeds[i-u32(secondary)].grain); }
    case 1u: { dot.pos=gravity(g); }
    case 2u: { dot=atlas(s); }
    case 3u: { dot=wave(g,i); }
    case 5u: {
      let magnification=pow(${atlasZoom}.,v.state);
      let pan=vec3f(${atlasFocus.join(",")})*(1.-v.state)*(1.-v.state);
      if g.y<2. {
        let pos=s.atlasPoint.xyz*magnification+pan;
        visibility*=max(0.,1.-v.state/.8);
        dot=Dot(vec4f(pos,g.w*.3),vec4f(${color(palette.atlasIce)},1));
        break;
      }
      var radius=.31;
      var orbit=0.; var phase=0.;
      var isRing=false;
      let latitude=2.*g.z-1.;
      let heat=sin(4.*g.x+8.*latitude+.3*v.time)+g.w;
      if g.y>=4. {
        let id=min(2u,u32((g.y-4.)/(tau-4.)*3.));
        let p=array<vec4f,3>(${planets.map((p) => `vec4f(${p.radius},${p.orbit},${p.speed},${p.phase})`).join(",")})[id];
        radius=p.x; orbit=p.y; phase=p.w+v.time*p.z;
        isRing=id==${planets.findIndex((p) => p.ringed)}u && i%3u==0u;
      }
      let ring=radius*select(sqrt(1.-latitude*latitude),1.55+.37*g.z,isRing);
      let longitude=g.x+v.time*.12;
      let x=ring*cos(longitude);
      let z=ring*sin(longitude);
      let end=vec3f(orbit*cos(phase)+x,select(radius*latitude,.28*x-.18*z,isRing),orbit*sin(phase)+z);
      let reveal=select(.12+v.state,(v.state-.18)*1.5,g.y>=4.);
      visibility*=clamp((reveal-g.w)*8.,0.,1.);
      dot=Dot(vec4f(end*(magnification/${atlasZoom}.)+pan,g.w*.55+select(.15*heat,0.,g.y>=4.)),vec4f(${color(palette.atlasIce)},1));
    }
    default: {
      let point=select(s.exploded,s.assembled,v.state>=1.);
      dot.pos=vec4f(mix(s.exploded.xyz,s.assembled.xyz,v.state),g.w*.4);
      dot.color=vec4f(${color(palette.chipBoard)},1);
      if point.w== -2. {dot.color=vec4f(${color(palette.chipPin)},1);}
      if point.w== -3. {dot.color=vec4f(${color(palette.chipPackage)},1);}
      if point.w>=0. {
        let pulse=max(0.,1.-fract(v.time*${circuit.speed}-point.w)/${circuit.pulseWidth});
        dot.pos.w=-.15+1.6*pulse;
        dot.color=vec4f(select(${color(palette.chipTrace)},${color(palette.chipCurrent)},pulse>.12),1);
      }
    }
  }
  let p=dot.pos;
  let depth=p.z*cos(v.yaw)-p.x*sin(v.yaw);
  var xy=vec2f(p.x*cos(v.yaw)+p.z*sin(v.yaw),p.y*cos(v.pitch)-depth*sin(v.pitch))-v.center;
  let camera=depth*cos(v.pitch)+p.y*sin(v.pitch);
  var shade=p.w+.55*camera;
  if v.scene==0u {
    let dist=length(xy);
    let angle=atan2(dist,camera);
    let sweep=select(angle,tau-angle,secondary);
    let impact=lens(length(vec2f(dist,camera)),sweep,rs);
    xy*=select(impact,-impact,secondary)/max(dist,1e-8);
    xy=vec2f(xy.x*.988+xy.y*.155,xy.y*.988-xy.x*.155);
    shade-=select(0.,.75,secondary);
  }
  var alpha=visibility;
  if (dot.color.a<0. && v.morph>=1. && camera<0. && length(xy)<1.) || (v.mini!=0u && g.w<.5) {alpha=0.;}
  dot.pos=vec4f(xy,shade,1);
  if v.morph<1. {dot.pos=mix(origins[n].pos,dot.pos,v.morph);}
  dot.color.a=alpha*clamp(.43+.45*dot.pos.z+.23*g.w,.09,1.);
  dots[n]=dot;
}

// The same output buffer is bound as a read-only vertex-stage resource.
@group(0) @binding(5) var<storage,read> particles:array<Dot>;
struct Vertex { @builtin(position) pos:vec4f, @location(0) uv:vec2f, @location(1) color:vec4f }
@vertex fn sprite(@builtin(vertex_index) vertex:u32,@builtin(instance_index) i:u32)->Vertex {
  let corners=array<vec2f,4>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(1,1));
  let uv=corners[vertex];
  let p=particles[i];
  let pixel=v.size*.5+p.pos.xy*v.unit+uv*v.diameter*.5;
  return Vertex(vec4f((pixel/v.size*2.-1.)*vec2f(1,-1),0,1),uv,p.color);
}
@fragment fn paint(in:Vertex)->@location(0) vec4f {
  let r=length(in.uv);
  let alpha=in.color.a*(1.-smoothstep(.72,1.,r));
  let light=.42*(1.-smoothstep(0.,.7,length(in.uv+vec2f(.3))));
  return vec4f(mix(in.color.rgb,vec3f(1),light)*alpha,alpha);
}

@vertex fn backdrop(@builtin(vertex_index) i:u32)->Vertex {
  let points=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  let p=points[i];
  return Vertex(vec4f(p,0,1),(p*vec2f(1,-1)+1.)*.5,vec4f(0));
}
@fragment fn sky(in:Vertex)->@location(0) vec4f {
  let xy=(in.uv-.5)*v.size/v.unit;
  let haze=.09*max(0.,1.-length(xy)/1.7);
  let grid=in.uv*vec2f(20,10);
  let cell=floor(grid);
  let noise=fract(sin(vec2f(dot(cell,vec2f(127.1,311.7)),dot(cell,vec2f(269.5,183.3))))*43758.5453);
  let star=length((fract(grid)-noise)*v.size/vec2f(20,10));
  var ink=.35*(1.-smoothstep(.2,.8,star));
  return vec4f(v.accent.rgb*haze*(1.-ink)+vec3f(.60,.66,.64)*ink,haze*(1.-ink)+ink);
}
`;
