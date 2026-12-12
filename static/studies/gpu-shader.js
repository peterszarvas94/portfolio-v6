import {
  palette,
  lens,
  circuit,
  solarCoreFraction,
  starCount,
  rgbChannels,
} from "./scene-settings.js";
import { rayGrid } from "./schwarzschild.js";
import { projection } from "./projection.js";

function color(hex) {
  return `vec3f(${rgbChannels(hex).join(",")})`;
}

// Coordinates match Canvas 2D: positive Y points down, positive depth faces the viewer.
export const shader = `
const tau=6.28318530718;
struct View {
  size:vec2f, unit:f32, diameter:f32,
  time:f32, state:f32, cy:f32, sy:f32,
  scene:u32, mini:u32, satelliteDots:u32, morph:f32,
  accent:vec3f, sunTime:f32,
  center:vec2f, detail:f32, baseCount:u32,
  inflow:f32, cp:f32, sp:f32, accentCount:u32,
  clock:f32, density:f32, pointer:vec2f,
  origin:vec2f, triggered:f32, held:f32,
  plot:u32, plotCenter:vec2f,
}
struct Seed { grain:vec4f, home:vec4f, exploded:vec4f, assembled:vec4f, cloud:vec4f, body:vec4f }
struct Dot { pos:vec4f, color:vec4f }
@group(0) @binding(0) var<uniform> v:View;
@group(0) @binding(1) var<storage,read> seeds:array<Seed>;
@group(0) @binding(2) var<storage,read> rays:array<f32>;
@group(0) @binding(3) var<storage,read> origins:array<Dot>;
@group(0) @binding(4) var<storage,read_write> dots:array<Dot>;
@group(0) @binding(7) var<storage,read_write> bins:array<atomic<u32>>;


fn lens(radius:f32, sweep:f32, rs:f32)->f32 {
  let step=tau/${rayGrid.angleSteps}.0;
  if sweep<step {return radius*sin(sweep);}
  let row=min(u32(sweep/step),${rayGrid.angleSteps - 1}u);
  let stride=${rayGrid.radiusSteps + 1}u;
  let sample=min(${rayGrid.radiusSteps}.0,radius/rs*${rayGrid.radiusSteps / rayGrid.maxImpact}.0);
  let col=min(u32(sample),stride-2u);
  let i=row*stride+col;
  let j=i+stride;
  let t=sample-f32(col);
  return rs*mix(mix(rays[i],rays[i+1u],t),mix(rays[j],rays[j+1u],t),sweep/step-f32(row));
}

fn horizon(g:vec4f)->Dot {
  let start=3.*${lens.radius}+1.18*pow(g.z,1.6);
  let rim=1.6+.04*g.w;
  let span=rim-${lens.radius};
  let initialAge=sqrt((rim-start)/span);
  let handoff=v.state-(.12+.76*g.y/tau);
  let travel=select(0.,v.inflow,handoff>0.);
  let clock=initialAge+travel*(.65+.95*g.w);
  let trip=floor(clock/1.07);
  let age=min(1.,clock-trip*1.07);
  let advance=(age-initialAge)*(age+initialAge);
  let radius=select(start-span*advance,rim-span*age*age,trip>0.);
  let band=max(0.,select(g.z-span*advance/1.18,1.-age*age,trip>0.));
  let phase=select(g.x+v.time*.12/pow(start,1.5)+7.*advance,
    floor(g.x/tau*3.)*tau/3.+.65*sin(g.y)+trip*2.4+v.time*.18+7.*age*age,trip>0.);
  let ripple=sin(phase*3.-13.*radius-v.time*.09);
  let lane=sin(38.*radius+phase*2.+.6*ripple);
  let diskRadius=radius+band*(.037*lane+.035*ripple+.009*sin(g.y));
  let orbit=diskRadius+v.state*${lens.radius}*${lens.strengthGain}*(1.-band);
  let heat=1.-band+.13*ripple;
  let shift=(cos(phase)*v.cy+sin(phase)*v.sy)*v.cp;
  let t=3.*(heat+.19*shift);
  var color=mix(${color(palette.diskEdge)},${color(palette.diskCool)},saturate(t));
  color=mix(color,${color(palette.diskWarm)},saturate(t-1.));
  color=mix(color,${color(palette.diskHot)},saturate(t-2.));
  let alpha=min(min(1.,abs(handoff)/.12),min((1.-age)*16.,select(1.,age*20.,trip>0.)));
  return Dot(vec4f(orbit*cos(phase),.014*sin(g.y)+.01*ripple,orbit*sin(phase),heat*.55+g.w*.12+.44*shift),vec4f(color,alpha));
}

fn gravity(g:vec4f)->vec4f {
  let front=pow(max(0.,cos(2.*g.x-.85*v.time)),8.);
  let pinch=1.-.55*front;
  let b=g.y+front*.31*sin(3.*g.y);
  let drift=v.state*.22*g.z*(.8+.2*sin(v.time*.24+g.w*tau));
  let radius=1.+.22*cos(3.*g.x+v.time*.28)+pinch*(.23+.09*sin(2.*g.x)+drift)*cos(b);
  let x=radius*cos(g.x);
  let z=radius*sin(g.x);
  let height=.48*sin(2.*g.x+v.time*.3)+pinch*(.27+drift)*sin(b);
  let y=height*.91+z*.45;
  return vec4f(x*.905+y*.426,y*.905-x*.426,z*.91-height*.45,g.z*.17+.68*front);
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
  let interference=pow(max(0.,cos(.42*t)),6.);
  let slope=cos(6.*x-t)*v.cy+cos(6.*z-t)*v.sy;
  h+=.065*interference*sin(9.*x+1.6*t)*sin(9.*z-1.6*t);
  let spray=g.w>.94-.05*v.detail && h>.18;
  if spray {h+=(h-.18)*g.z*(1.-cos(4.*t+g.x));}
  let d=.97*z-.24*x;
  let level=.84+3.6*h;
  var color=mix(${color(palette.waveTrough)},${color(palette.waveMiddle)},saturate(level));
  color=mix(color,${color(palette.waveCrest)},saturate(level-1.));
  let sheen=select(${color(palette.wavePearl)},${color(palette.waveFoam)},slope>0.);
  color=mix(color,sheen,smoothstep(.55,1.,abs(slope))*smoothstep(-.1,.16,h));
  if spray {color=${color(palette.waveCrest)};}
  return Dot(vec4f(.97*x+.24*z,.34*d-.94*h,.94*d+.34*h,-.38+1.45*(h+.5)),vec4f(color,1));
}

fn satellite(s:Seed, corner:u32)->Dot {
  let site=s.home.xyz;
  let radius=1.+(.22+.12*s.grain.w)*v.state;
  let angle=v.time*(.19+.08*s.grain.z);
  let east=vec3f(site.z,0,-site.x)/max(length(site.xz),1e-6);
  let orbit=site*cos(angle)+east*sin(angle)*length(site);
  let sides=.034*v.state*vec3f(select(-1.,1.,(corner&1u)!=0u),select(-1.,1.,(corner&2u)!=0u),select(-1.,1.,(corner&4u)!=0u));
  let spin=.55+s.grain.z+v.time*.22;
  let d=sides.z*cos(spin)-sides.x*sin(spin);
  let cube=vec3f(sides.x*cos(spin)+sides.z*sin(spin),sides.y*.91-d*.41,d*.91+sides.y*.41);
  return Dot(vec4f(radius*orbit+cube,1.4),vec4f(${color(palette.satellite)},-1));
}

@compute @workgroup_size(64) fn simulate(@builtin(global_invocation_id) id:vec3u) {
  let n=id.x;
  if n>=arrayLength(&dots) {return;}
  // Keep three groups of four per sixteen seeds; thumbnails keep every other group.
  var i=select(n/12u*16u+n%12u,n/4u*8u+n%4u,v.mini!=0u);
  var visibility=1.;
  // Dedicated satellite slots sit between the base and zoom-detail dots.
  let isSatellite=n>=v.baseCount && n<v.baseCount+v.satelliteDots;
  if isSatellite {
    i=arrayLength(&seeds)-v.satelliteDots/8u+(n-v.baseCount)/8u;
    visibility=select(0.,min(1.,v.state*12.),v.scene==2u);
  } else if n>=v.baseCount+v.satelliteDots {
    let extra=n-v.baseCount-v.satelliteDots;
    i=extra/4u*16u+12u+extra%4u;
    visibility=clamp(v.detail*2.-seeds[i-i%4u].grain.y/tau,0.,1.);
  }
  let s=seeds[i];
  let g=s.grain;
  if (visibility==0. && v.morph>=1.) || (v.mini!=0u && g.w<.5) {
    dots[n]=Dot(vec4f(0),vec4f(0));
    return;
  }
  let secondary=v.scene==0u && i%4u==3u;
  let rs=${lens.radius}*(1.+${lens.strengthGain}*v.state);
  var dot=Dot(vec4f(0),vec4f(select(v.accent.rgb,${color(palette.highlight)},g.w>.91),1));
  switch v.scene {
    case 0u: { dot=horizon(seeds[i-u32(secondary)].grain); }
    case 1u: {
      dot.pos=gravity(g);
      dot.color=vec4f(mix(dot.color.rgb,${color(palette.diskHot)},saturate((dot.pos.w-g.z*.17)*1.5)),1);
    }
    case 2u: {
      if isSatellite {dot=satellite(s,(n-v.baseCount)%8u);}
      else {dot=Dot(s.home,vec4f(select(v.accent.rgb,${color(palette.satellite)},s.home.w>0.),1));}
    }
    case 3u: { dot=wave(g,i); }
    case 5u: {
      let local=mix(s.cloud.xyz,s.body.xyz,v.state);
      let t=select(v.time,v.sunTime,g.w<${solarCoreFraction});
      let angle=s.body.w-t*s.cloud.w+local.z;
      let pos=vec3f(local.x*cos(angle),local.y,local.x*sin(angle));
      if g.w<${solarCoreFraction} {
        let cell=sin(13.*s.body.z+t+3.*sin(38.*local.y-.7*t));
        let sun=mix(${color(palette.corona)},${color(palette.sun)},saturate(cell+1.));
        dot=Dot(vec4f(pos*(1.+.031*cell),.42+.5*cell),vec4f(mix(sun,${color(palette.diskHot)},max(0.,cell)),1));
      } else {
        let belt=g.y>5.3;
        let ring=g.w>=.73 && g.w<.92 && g.y<2.1;
        var sunward=0.;
        if v.state>0. && !belt && !ring {
          let latitude=2.*g.z-1.;
          let reach=sqrt(1.-latitude*latitude);
          let azimuth=g.x+s.body.w-v.time*s.cloud.w;
          let facing=reach*(sin(azimuth)*v.cy-cos(azimuth)*v.sy)*v.cp+latitude*v.sp;
          visibility*=1.-v.state*saturate(-facing*6.);
          sunward=-cos(g.x)*reach*v.state;
        }
        visibility*=select((.65+.35*v.state)*clamp(1.+3.*sunward,.09,1.),.36,belt);
        dot=Dot(vec4f(pos,g.w*.35+sunward),vec4f(mix(${color(palette.atlasIce)},${color(palette.diskHot)},max(0.,sunward)),1));
      }
    }
    default: {
      let point=s.exploded;
      dot.pos=vec4f(mix(s.exploded.xyz,s.assembled.xyz,v.state),g.w*.4);
      dot.color=vec4f(${color(palette.chipBoard)},1);
      if point.w== -2. {dot.color=vec4f(${color(palette.chipPin)},1);}
      if point.w== -3. {
        let glow=select(0.,max(0.,1.-(v.time-${circuit.die})/.32),v.time>=${circuit.die});
        dot.color=vec4f(mix(${color(palette.chipPackage)},${color(palette.chipCurrent)},glow),1);
        dot.pos.w+=glow;
      }
      if point.w>=0. {
        let pulse=select(0.,max(0.,1.-(v.time-point.w)/${circuit.pulseWidth}),v.time>=point.w);
        dot.pos.w=-.15+1.6*pulse;
        dot.color=vec4f(select(${color(palette.chipTrace)},${color(palette.chipCurrent)},pulse>.12),1);
      }
    }
  }
  let p=dot.pos;
  let depth=p.z*v.cy-p.x*v.sy;
  var xy=vec2f(p.x*v.cy+p.z*v.sy,p.y*v.cp-depth*v.sp)-v.center;
  let camera=depth*v.cp+p.y*v.sp;
  var shade=p.w+.55*camera;
  if v.scene==2u && !isSatellite {
    let sun=-.82*xy.x-.38*xy.y+.3*camera;
    let day=smoothstep(-.22,.16,sun);
    let city=s.home.w>0. && g.w>.75-.18*v.detail;
    let night=select(.13,1.,city);
    visibility*=mix(night,1.,day)*smoothstep(-.18,.06,camera);
    if city {
      dot.color=vec4f(mix(${color(palette.city)},dot.color.rgb,day),1);
      shade+=1.-day;
    }
  }
  if v.scene==0u {
    let dist=length(xy);
    let angle=atan2(dist,camera);
    if v.state>0. && (secondary || camera<0.) {
      let alignment=min(1.,sin(angle)/${lens.crossingWidth});
      let fade=1.-alignment*alignment;
      visibility*=1.-v.state*fade*fade;
    }
    let sweep=select(angle,tau-angle,secondary);
    let impact=lens(length(vec2f(dist,camera)),sweep,rs);
    xy*=select(impact,-impact,secondary)/max(dist,1e-8);
    xy=vec2f(xy.x*.988+xy.y*.155,xy.y*.988-xy.x*.155);
    shade-=select(0.,.75,secondary);
  }
  var alpha=visibility;
  if v.scene==0u {alpha*=dot.color.a;}
  if dot.color.a<0. && camera<0. && length(xy)<1. {alpha=0.;}
  dot.pos=vec4f(xy*v.unit,shade,select(1.08+.22*camera+.12*g.w,1.,v.mini!=0u));
  dot.color.a=alpha*clamp(.43+.45*dot.pos.z+.23*g.w,.09,1.);
  if v.morph<1. {
    let delta=dot.pos.xy-origins[n].pos.xy;
    let bend=(.48+.65*g.z)*v.morph*(1.-v.morph);
    dot.pos=mix(origins[n].pos,dot.pos,v.morph)+vec4f(-delta.y,delta.x,0,0)*bend;
    dot.color=mix(origins[n].color,dot.color,v.morph);
  }
  dots[n]=dot;
  // Two orthogonal density profiles. Skip the padded tail of the workgroup.
  if v.mini==0u && v.plot!=0u && dot.color.a>0. && (n<v.baseCount+v.satelliteDots || v.detail>0.) {
    let bin=vec2i(floor(32.+dot.pos.xy*64./v.size.y));
    let weight=u32(dot.color.a*256.);
    if bin.x>=0 && bin.x<64 {atomicAdd(&bins[bin.x],weight);}
    if bin.y>=0 && bin.y<64 {atomicAdd(&bins[bin.y+64],weight);}
  }
}

// The same output buffer is bound as a read-only vertex-stage resource.
@group(0) @binding(5) var<storage,read> particles:array<Dot>;
@group(0) @binding(6) var<storage,read> accents:array<Dot>;
@group(0) @binding(8) var<storage,read> profile:array<u32>;
struct Vertex { @builtin(position) pos:vec4f, @location(0) uv:vec2f, @location(1) color:vec4f }
${projection}

@vertex fn sprite(@builtin(vertex_index) vertex:u32,@builtin(instance_index) i:u32)->Vertex {
  let corners=array<vec2f,4>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(1,1));
  let uv=corners[vertex];
  // Drift the star seeds before lensing so they never cross the shadow.
  if i<${starCount}u {
    let star=seeds[i].grain;
    var xy=(star.xy/tau-.5)*v.size;
    if v.mini==0u {
      xy.y=fract(xy.y/v.size.y+.5-v.clock*(.008+.017*star.z))*v.size.y-v.size.y*.5;
    }
    if v.scene==0u {
      let r=max(1.,length(xy));
      let ring=2.598*${lens.radius}*(1.+${lens.strengthGain}*v.state)*v.unit;
      let axis=xy/r;
      xy+=axis*(.5*sqrt(r*r+4.*ring*ring)-.5*r)*v.morph;
    }
    let size=select(select(4.,8.,star.z>.9),1.8,v.mini!=0u);
    let pos=(xy*2.+uv*size)/v.size*vec2f(1,-1);
    return Vertex(vec4f(pos,0,1),uv,vec4f(.35,.8,1,select(.32,.68,star.z>.9)));
  }
  let index=i-${starCount}u;
  var p:Dot;
  if index<v.accentCount {
    p=accents[index];
  } else {
    p=particles[index-v.accentCount];
  }
  var size=v.diameter*p.pos.w;
  var xy=p.pos.xy;
  var tint=p.color.rgb;
  var intensity=p.color.a;
  if v.mini==0u {
    let delta=xy-v.pointer;
    let near=1.-smoothstep(0.,scope()*.38,length(delta));
    let hit=shock(xy);
    let scan=beam(xy.y);
    let charge=near+hit+scan;
    xy+=delta*near*(.42+.5*v.held)+normalize(xy-v.origin+vec2f(.001))*hit*scope()*.034;
    tint=mix(tint,vec3f(.33,1.,1.),saturate(charge*.8));
    size*=clamp(scope()/220.,.59,1.52)*(1.+charge*.31);
    intensity*=.84+.7*charge+.16*sin(xy.y*1.8-v.clock*2.);
    // Break the signal into horizontal cyan and violet strips during morphs.
    let transition=4.*v.morph*(1.-v.morph);
    let row=sin(floor(xy.y*.5)*77.);
    xy.x+=row*(3.*scan+transition*scope()*.05);
    tint=mix(tint,select(ice,vec3f(.68,.4,1.),row<0.),transition*.65);
  } else {intensity*=clamp(v.size.x/250.,.3,.7);}
  let pixel=v.size*.5+xy+uv*size*3.5;
  return Vertex(vec4f((pixel/v.size*2.-1.)*vec2f(1,-1),0,1),uv,vec4f(tint,intensity));
}
@fragment fn paint(in:Vertex)->@location(0) vec4f {
  let r=dot(in.uv,in.uv);
  let core=exp2(-62.*r);
  let glow=.1*exp2(-5.*r);
  let rgb=in.color.rgb;
  let light=rgb*rgb*glow+rgb*core+vec3f(.21*core*core);
  return vec4f(light,.79*core+.5*glow)*saturate(in.color.a);
}

@vertex fn backdrop(@builtin(vertex_index) i:u32)->Vertex {
  let points=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  let p=points[i];
  return Vertex(vec4f(p,0,1),(p*vec2f(1,-1)+1.)*.5,vec4f(0));
}
@fragment fn sky(in:Vertex)->@location(0) vec4f {
  let xy=(in.uv-.5)*v.size;
  if v.mini!=0u {
    return vec4f(vec3f(.02,.04,.055)+v.accent*.08*saturate(1.-length(xy)/v.unit*.6),1.);
  }
  return vec4f(projector(xy),1.);
}
`;
