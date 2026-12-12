import {
  circuit,
  lens,
  palette,
  rgbChannels,
  solarCoreFraction,
} from "./scene-settings.js";
import { rayGrid } from "./schwarzschild.js";

const color = (hex) => `vec3(${rgbChannels(hex).join(",")})`;

// All passes use the same camera. Coordinates are CSS pixels from the center,
// with positive Y pointing down and positive depth facing the viewer.
export const view = `#version 300 es
precision highp float;
precision highp int;
layout(std140) uniform View {
  vec2 size; float unit; float diameter;
  float time; float state; float cy; float sy;
  int scene; bool mini; int satelliteDots; float morph;
  vec3 accent; float sunTime;
  vec2 center; float detail; int baseCount;
  float inflow; float cp; float sp; float clockTime;
  vec2 pointer; vec2 origin;
  float triggered; float held; float density; bool plot;
  vec2 plotCenter;
} v;
const float tau=6.28318530718;
float saturate(float t) {return clamp(t,0.,1.);}
float ringRadius() {return ${lens.radius}*(1.+${lens.strengthGain}*v.state);}
`;

// Shared between the points and their wireframe contours.
export const model = `
struct Dot {vec4 pos; vec4 color;};
uniform highp sampler2D rays;

vec3 project(vec3 p) {
  float depth=p.z*v.cy-p.x*v.sy;
  vec2 xy=vec2(p.x*v.cy+p.z*v.sy,p.y*v.cp-depth*v.sp)-v.center;
  return vec3(xy,depth*v.cp+p.y*v.sp);
}
// Explicit interpolation works without the optional float-linear extension.
float lens(float radius,float sweep) {
  float stepAngle=tau/${rayGrid.angleSteps}.0;
  if(sweep<stepAngle) return radius*sin(sweep);
  vec2 coord=vec2(radius/ringRadius()*${rayGrid.radiusSteps / rayGrid.maxImpact}.0,sweep/stepAngle);
  ivec2 limit=textureSize(rays,0)-1;
  coord=min(coord,vec2(limit));
  ivec2 p=min(ivec2(coord),limit-1);
  vec2 f=coord-vec2(p);
  float a=mix(texelFetch(rays,p,0).r,texelFetchOffset(rays,p,0,ivec2(1,0)).r,f.x);
  float b=mix(texelFetchOffset(rays,p,0,ivec2(0,1)).r,texelFetchOffset(rays,p,0,ivec2(1,1)).r,f.x);
  return ringRadius()*mix(a,b,f.y);
}
vec2 lensed(vec3 p,float angle,bool secondary) {
  float impact=lens(length(p),secondary?tau-angle:angle);
  vec2 xy=p.xy*((secondary?-impact:impact)/max(length(p.xy),1e-8));
  return mat2(.988,-.155,.155,.988)*xy;
}
vec4 gravity(vec4 g) {
  float front=pow(max(0.,cos(2.*g.x-.85*v.time)),8.);
  float pinch=1.-.55*front;
  float b=g.y+front*.31*sin(3.*g.y);
  float drift=v.state*.22*g.z*(.8+.2*sin(v.time*.24+g.w*tau));
  float radius=1.+.22*cos(3.*g.x+v.time*.28)+pinch*(.23+.09*sin(2.*g.x)+drift)*cos(b);
  float x=radius*cos(g.x), z=radius*sin(g.x);
  float height=.48*sin(2.*g.x+v.time*.3)+pinch*(.27+drift)*sin(b);
  float y=height*.91+z*.45;
  return vec4(x*.905+y*.426,y*.905-x*.426,z*.91-height*.45,g.z*.17+.68*front);
}
Dot wave(vec4 g,int i) {
  vec2 cell=vec2(i%85,i/85)+mix(g.xy/tau,vec2(.5),v.state);
  float x=(cell.x/85.-.5)*2.8, z=(cell.y/80.-.5)*2.35;
  float t=v.time;
  float h=.24*sin(6.*x-t)+.22*sin(6.*z-t);
  if(v.state<1.) {
    float drift=sin(2.1*z+.87*x-.29*t)+.55*cos(2.8*x-1.4*z+.18*t);
    float swell=sin(3.8*x+1.7*z-.86*t+1.35*drift);
    float crossWave=sin(3.1*z-1.6*x-.61*t-.79*drift);
    float freeHeight=(.22+.055*drift)*swell+.16*crossWave+.07*cos(6.7*z+3.6*x+.72*t+1.6*crossWave);
    h=mix(freeHeight,h,v.state);
  }
  float interference=pow(max(0.,cos(.42*t)),6.);
  float slope=cos(6.*x-t)*v.cy+cos(6.*z-t)*v.sy;
  h+=.065*interference*sin(9.*x+1.6*t)*sin(9.*z-1.6*t);
  bool spray=g.w>.94-.05*v.detail && h>.18;
  if(spray) h+=(h-.18)*g.z*(1.-cos(4.*t+g.x));
  float d=.97*z-.24*x;
  float level=.84+3.6*h;
  vec3 tint=mix(${color(palette.waveTrough)},${color(palette.waveMiddle)},saturate(level));
  tint=mix(tint,${color(palette.waveCrest)},saturate(level-1.));
  vec3 sheen=slope>0.?${color(palette.waveFoam)}:${color(palette.wavePearl)};
  tint=mix(tint,sheen,smoothstep(.55,1.,abs(slope))*smoothstep(-.1,.16,h));
  if(spray) tint=${color(palette.waveCrest)};
  return Dot(vec4(.97*x+.24*z,.34*d-.94*h,.94*d+.34*h,-.38+1.45*(h+.5)),vec4(tint,1));
}
`;

// Transform feedback captures projected positions, size, tint and opacity.
// The draw and density passes consume these directly, without CPU readback.
export const simulate =
  view +
  model +
  `
layout(location=0) in vec4 g;
layout(location=1) in vec4 home;
layout(location=2) in vec4 exploded;
layout(location=3) in vec4 assembled;
layout(location=4) in vec4 cloud;
layout(location=5) in vec4 body;
layout(location=6) in vec4 emitter;
layout(location=7) in vec2 seed;
layout(location=8) in vec4 fromPos;
layout(location=9) in vec4 fromColor;
out vec4 position;
out vec4 tint;

Dot horizon(vec4 source) {
  float start=3.*${lens.radius}+1.18*pow(source.z,1.6);
  float rim=1.6+.04*source.w, span=rim-${lens.radius};
  float initialAge=sqrt((rim-start)/span);
  float handoff=v.state-(.12+.76*source.y/tau);
  float travel=handoff>0.?v.inflow:0.;
  float clockTime=initialAge+travel*(.65+.95*source.w);
  float trip=floor(clockTime/1.07);
  float age=min(1.,clockTime-trip*1.07);
  float advance=(age-initialAge)*(age+initialAge);
  float radius=trip>0.?rim-span*age*age:start-span*advance;
  float band=max(0.,trip>0.?1.-age*age:source.z-span*advance/1.18);
  float phase=trip>0.?floor(source.x/tau*3.)*tau/3.+.65*sin(source.y)+trip*2.4+v.time*.18+7.*age*age:
    source.x+v.time*.12/pow(start,1.5)+7.*advance;
  float ripple=sin(phase*3.-13.*radius-v.time*.09);
  float lane=sin(38.*radius+phase*2.+.6*ripple);
  float diskRadius=radius+band*(.037*lane+.035*ripple+.009*sin(source.y));
  float orbit=diskRadius+v.state*${lens.radius}*${lens.strengthGain}*(1.-band);
  float heat=1.-band+.13*ripple;
  float shift=(cos(phase)*v.cy+sin(phase)*v.sy)*v.cp;
  float t=3.*(heat+.19*shift);
  vec3 rgb=mix(${color(palette.diskEdge)},${color(palette.diskCool)},saturate(t));
  rgb=mix(rgb,${color(palette.diskWarm)},saturate(t-1.));
  rgb=mix(rgb,${color(palette.diskHot)},saturate(t-2.));
  float alpha=min(min(1.,abs(handoff)/.12),min((1.-age)*16.,trip>0.?age*20.:1.));
  return Dot(vec4(orbit*cos(phase),.014*sin(source.y)+.01*ripple,orbit*sin(phase),heat*.55+source.w*.12+.44*shift),vec4(rgb,alpha));
}
Dot satellite(int corner) {
  vec3 site=home.xyz;
  float radius=1.+(.22+.12*g.w)*v.state;
  float angle=v.time*(.19+.08*g.z);
  vec3 east=vec3(site.z,0,-site.x)/max(length(site.xz),1e-6);
  vec3 orbit=site*cos(angle)+east*sin(angle)*length(site);
  vec3 sides=.034*v.state*vec3((corner&1)!=0?1.:-1.,(corner&2)!=0?1.:-1.,(corner&4)!=0?1.:-1.);
  float spin=.55+g.z+v.time*.22;
  float d=sides.z*cos(spin)-sides.x*sin(spin);
  vec3 cube=vec3(sides.x*cos(spin)+sides.z*sin(spin),sides.y*.91-d*.41,d*.91+sides.y*.41);
  return Dot(vec4(radius*orbit+cube,1.4),vec4(${color(palette.satellite)},1));
}
Dot solar() {
  vec3 local=mix(cloud.xyz,body.xyz,v.state);
  bool core=g.w<${solarCoreFraction};
  float t=core?v.sunTime:v.time;
  float angle=body.w-t*cloud.w+local.z;
  vec3 pos=vec3(local.x*cos(angle),local.y,local.x*sin(angle));
  if(core) {
    float cell=sin(13.*body.z+t+3.*sin(38.*local.y-.7*t));
    vec3 sun=mix(${color(palette.corona)},${color(palette.sun)},saturate(cell+1.));
    return Dot(vec4(pos*(1.+.031*cell),.42+.5*cell),vec4(mix(sun,${color(palette.diskHot)},max(0.,cell)),1));
  }
  bool belt=g.y>5.3, ring=g.w>=.73 && g.w<.92 && g.y<2.1;
  float sunward=0., visibility=1.;
  if(v.state>0. && !belt && !ring) {
    float latitude=2.*g.z-1., reach=sqrt(1.-latitude*latitude);
    float azimuth=g.x+body.w-v.time*cloud.w;
    float facing=reach*(sin(azimuth)*v.cy-cos(azimuth)*v.sy)*v.cp+latitude*v.sp;
    visibility-=v.state*saturate(-facing*6.);
    sunward=-cos(g.x)*reach*v.state;
  }
  visibility*=belt?.36:(.65+.35*v.state)*clamp(1.+3.*sunward,.09,1.);
  return Dot(vec4(pos,g.w*.35+sunward),vec4(mix(${color(palette.atlasIce)},${color(palette.diskHot)},max(0.,sunward)),visibility));
}
Dot chip() {
  vec4 pos=vec4(mix(exploded.xyz,assembled.xyz,v.state),g.w*.4);
  vec3 rgb=${color(palette.chipBoard)};
  if(exploded.w == -2.) rgb=${color(palette.chipPin)};
  if(exploded.w == -3.) {
    float glow=v.time>=${circuit.die}?max(0.,1.-(v.time-${circuit.die})/.32):0.;
    rgb=mix(${color(palette.chipPackage)},${color(palette.chipCurrent)},glow);
    pos.w+=glow;
  }
  if(exploded.w>=0.) {
    float pulse=v.time>=exploded.w?max(0.,1.-(v.time-exploded.w)/${circuit.pulseWidth}):0.;
    pos.w=-.15+1.6*pulse;
    rgb=pulse>.12?${color(palette.chipCurrent)}:${color(palette.chipTrace)};
  }
  return Dot(pos,vec4(rgb,1));
}
void main() {
  gl_Position=vec4(0,0,0,1);
  gl_PointSize=1.;
  int n=gl_VertexID, i=int(seed.x);
  bool relay=n>=v.baseCount && n<v.baseCount+v.satelliteDots;
  float visibility=1.;
  if(relay) visibility=v.scene==2?min(1.,v.state*12.):0.;
  else if(n>=v.baseCount) visibility=saturate(v.detail*2.-seed.y);
  if((visibility==0. && v.morph>=1.) || (v.mini && (g.w<.5 || i%8>=4))) {
    position=vec4(0); tint=vec4(0); return;
  }
  Dot particle;
  switch(v.scene) {
    case 0: particle=horizon(emitter); break;
    case 1: {
      vec4 pos=gravity(g);
      vec3 rgb=g.w>.91?${color(palette.highlight)}:v.accent;
      particle=Dot(pos,vec4(mix(rgb,${color(palette.diskHot)},saturate((pos.w-g.z*.17)*1.5)),1));
      break;
    }
    case 2:
      if(relay) particle=satellite((n-v.baseCount)%8);
      else particle=Dot(home,vec4(home.w>0.?${color(palette.satellite)}:v.accent,1));
      break;
    case 3: particle=wave(g,i); break;
    case 4: particle=chip(); break;
    default: particle=solar();
  }
  vec3 p=project(particle.pos.xyz);
  float shade=particle.pos.w+.55*p.z;
  tint=particle.color;
  if(v.scene==2 && !relay) {
    float sun=-.82*p.x-.38*p.y+.3*p.z;
    float day=smoothstep(-.22,.16,sun);
    bool city=home.w>0. && g.w>.75-.18*v.detail;
    visibility*=mix(city?1.:.13,1.,day)*smoothstep(-.18,.06,p.z);
    if(city) {
      tint.rgb=mix(${color(palette.city)},tint.rgb,day);
      shade+=1.-day;
    }
  }
  if(v.scene==0) {
    bool secondary=i%4==3;
    float angle=atan(length(p.xy),p.z);
    if(v.state>0. && (secondary || p.z<0.)) {
      float alignment=min(1.,sin(angle)/${lens.crossingWidth});
      float fade=1.-alignment*alignment;
      visibility*=1.-v.state*fade*fade;
    }
    p.xy=lensed(p,angle,secondary);
    if(secondary) shade-=.75;
  }
  if(relay && p.z<0. && length(p.xy)<1.) visibility=0.;
  position=vec4(p.xy*v.unit,shade,v.mini?1.:1.08+.22*p.z+.12*g.w);
  tint.a*=visibility*clamp(.43+.45*shade+.23*g.w,.09,1.);
  if(v.morph<1.) {
    vec2 delta=position.xy-fromPos.xy;
    float bend=(.48+.65*g.z)*v.morph*(1.-v.morph);
    position=mix(fromPos,position,v.morph)+vec4(-delta.y,delta.x,0,0)*bend;
    tint=mix(fromColor,tint,v.morph);
  }
}
`;
