import { lens } from "./scene-settings.js";
import {
  chipContactHeight,
  chipPlates,
  chipPosition,
  globePoint,
  solarBodies,
  sun,
} from "./forms.js";

// Use the same model axes as the point generators, including the baked-in tilts.
const vector = (point) => `vec3f(${point.join(",")})`;
const halfPi = Math.PI / 2;
export const projection = `
const ice=vec3f(.16,.82,1.);
const copper=vec3f(1.,.43,.12);
const globeBasis=mat3x3f(
  ${vector(globePoint(0, 0))},
  ${vector(globePoint(halfPi, 0))},
  ${vector(globePoint(0, halfPi))});
const boardBasis=mat3x3f(
  ${vector(chipPosition(1, 0, 0))},
  ${vector(chipPosition(0, 1, 0))},
  ${vector(chipPosition(0, 0, 1))});

fn scope()->f32 {return min(v.size.x,v.size.y)*.44;}
fn ringRadius()->f32 {return ${lens.radius}*(1.+${lens.strengthGain}*v.state);}
fn beam(y:f32)->f32 {
  let d=y/scope()-.86*sin(v.clock*.72);
  return exp2(-560.*d*d);
}
fn shock(xy:vec2f)->f32 {
  let age=v.clock-v.triggered;
  let d=length(xy-v.origin)/scope()-age*2.6;
  return exp2(-180.*d*d)*saturate(1.-age*.85);
}

// A family of curves per instrument. They share the simulation's projection,
// so the wireframe stays registered even at the poles or during a mode change.
@vertex fn trace(@builtin(vertex_index) n:u32,@builtin(instance_index) i:u32)->Vertex {
  let f=f32(i);
  let u=f32(n)/256.;
  let a=u*tau;
  let axis=vec2f(cos(a),sin(a));
  var point=vec3f(0);
  var tint=ice;
  var strength=.23;
  switch v.scene {
    case 0u: {
      let r=ringRadius()*(3.25+f*1.35);
      point=vec3f(axis.x*r,0.,axis.y*r);
      strength=.25-.03*f;
      tint=copper;
    }
    case 1u: {
      point=gravity(vec4f(a,tau*f/12.,.68,.5)).xyz;
      tint=select(ice,copper,i%3u!=0u);
    }
    case 2u: {
      if i<9u {
        let b=(f-4.)*tau/20.;
        point=globeBasis*vec3f(axis*cos(b),sin(b));
      } else {
        let b=(f-9.)*tau/24.;
        point=globeBasis*vec3f(vec2f(cos(b),sin(b))*axis.x,axis.y);
      }
      strength=.28;
    }
    case 3u: {
      let cell=(i*4u+2u)*85u+u32(u*84.);
      point=wave(vec4f(tau*.5,tau*.5,0.,0.),cell).pos.xyz;
      tint=mix(vec3f(.55,.24,1.),ice,u);
      strength=.34;
    }
    case 4u: {
      let lower=${chipPlates[0].height};
      let upper=mix(${chipPlates[1].height},${chipContactHeight},v.state);
      let corners=array<vec2f,5>(vec2f(-1),vec2f(1,-1),vec2f(1),vec2f(-1,1),vec2f(-1));
      let k=min(3u,n/64u);
      let edge=mix(corners[k],corners[k+1u],4.*u-f32(k));
      let width=${chipPlates[1].width};
      if i<2u {
        point=boardBasis*vec3f(edge*select(${chipPlates[0].width},width,i==1u),select(lower,upper,i==1u));
        strength=.58;
      } else {
        point=boardBasis*vec3f(corners[i-2u]*width,mix(lower,upper,u));
        strength=select(.04,.44,n%12u<6u);
      }
      tint=mix(ice,v.accent,.55);
    }
    default: {
      let orbits=array<f32,3>(${solarBodies
        .slice(1)
        .map((body) => body.orbit)
        .join(",")});
      point=vec3f(axis.x,0.,axis.y)*orbits[i];
      strength=.2+.25*v.state;
    }
  }
  let depth=point.z*v.cy-point.x*v.sy;
  let z=depth*v.cp+point.y*v.sp;
  var xy=vec2f(point.x*v.cy+point.z*v.sy,point.y*v.cp-depth*v.sp)-v.center;
  if v.scene==0u {
    let d=max(length(xy),.00001);
    xy*=lens(length(point),atan2(d,z),ringRadius())/d;
    xy=vec2f(xy.x*.988+xy.y*.155,xy.y*.988-xy.x*.155);
  }
  if v.scene==2u {strength*=smoothstep(-.05,.12,z);}
  if v.scene==5u && z<0. && length(xy)<${sun.size} {strength=0.;}
  let trail=pow(max(0.,cos(a+f*1.7+v.clock*1.3)),28.);
  xy*=v.unit;
  strength*=clamp(.65+.38*z,.24,1.)+.95*trail+beam(xy.y);
  let clip=xy/v.size*vec2f(2,-2);
  return Vertex(vec4f(clip,0,1),vec2f(0),vec4f(tint,strength*v.density*smoothstep(.55,1.,v.morph)));
}
@fragment fn ink(in:Vertex)->@location(0) vec4f {
  return vec4f(in.color.rgb*in.color.a,0.);
}

// The projected light column flares out from a foreshortened emitter.
fn emitter(p:vec2f,scale:f32)->vec3f {
  let height=.87-p.y;
  let x=abs(p.x);
  let q=vec2f(p.x,height*6.);
  let r=length(q);
  let angle=atan2(q.y,q.x+.00001);
  let spoke=cos(96.*angle+v.clock*2.);
  let rotor=sin(5.*angle-v.clock*1.5);
  let rim=abs(r-.67)*scale;
  let band=abs(r-.58)*scale;
  var light=.4/(1.+rim*.72)+.76/(1.+band*band*.25);
  light+=.5*smoothstep(-.1,.2,rotor)*(1.-smoothstep(.004,.022,abs(r-.62)));
  light+=.46*smoothstep(-.4,.6,spoke)*(1.-smoothstep(.01,.028,abs(r-.72)));
  light+=.32*exp2(-r*r*6.)+.29*exp2(-18.*r*r)*cos(34.*r-v.clock*2.);
  let shaft=x/(.57+.52*max(height,0.));
  let streak=.5+.24*sin(67.*shaft+v.clock)+.26*cos(123.*shaft-v.clock*.8);
  light+=smoothstep(-.05,.08,height)*exp2(-3.2*max(height,0.))*(1.-smoothstep(.68,1.,shaft))*(.065+.14*streak);
  light+=.32*exp2(-1200.*height*height-3.*x*x);
  return (ice*.8+.2*v.accent)*light;
}

fn projector(xy:vec2f)->vec3f {
  let scale=scope();
  let p=xy/scale;
  let r=length(p);
  let d=length(xy)/v.unit;
  let t=v.clock;
  let fade=smoothstep(.45,1.,v.morph);
  let grid=abs(fract(xy/42.+.5)-.5)*42.;
  let line=1.-smoothstep(.1,.85,min(grid.x,grid.y));
  var c=vec3f(.009,.028,.048)+ice*(.026*line+.045*exp2(-r*r));
  c+=mix(ice,v.accent,.45)*.087*exp2(-2.2*d*d);
  c+=emitter(p,scale);
  let scan=abs(p.y-.86*sin(t*.72))*scale;
  c+=ice*(.06*beam(xy.y)+.24/(1.+scan*scan))*exp2(-1.65*p.x*p.x);
  let pulse=shock(xy);
  c+=ice*(.16*pulse+.38*pow(pulse,24.));
  if v.scene==0u {
    let rim=(d-2.598*ringRadius())*v.unit;
    c*=mix(1.,smoothstep(-3.,3.,rim),fade);
    c+=fade*(copper*(.58*exp2(-abs(rim)*.13)+.18*exp2(-abs(rim)*.032))
      +vec3f(1.,.88,.55)*exp2(-rim*rim*.6));
    let flare=xy-vec2f(2.6,-.4)*ringRadius()*v.unit;
    c+=fade*copper*exp2(-abs(flare.x)*.018-abs(flare.y)*.65)*(.6+.25*sin(t*1.6));
  }
  if v.scene==2u {
    let limb=abs(d-1.)*v.unit;
    c+=fade*ice*(.38*exp2(-limb*.09)+.53*exp2(-limb*limb))*(.82-.44*p.x);
  }
  if v.scene==5u {c+=fade*copper*.76*exp2(-4.2*d*d);}
  let cursor=xy-v.pointer;
  let radius=length(cursor);
  let tick=abs(radius-scale*.16);
  c+=ice*(.4/(1.+tick*tick)+.12*exp2(-radius*.05));
  c+=select(vec3f(0),ice*.8,min(abs(cursor.x),abs(cursor.y))<.6 && radius>scale*.13 && radius<scale*.2);
  let scanline=.94+.06*cos(xy.y*2.1);
  c=mix(c*scanline,vec3f(.02,.043,.063),.88*smoothstep(.95,1.85,r));
  if v.plot!=0u {
    let graph=xy+v.size*.5-v.plotCenter;
    if abs(graph.x)<64. && abs(graph.y)<40. {
      let bin=u32(graph.x+64.)/2u+select(0u,64u,graph.y>0.);
      let amplitude=log2(1.+f32(profile[bin])/1024.)*6.;
      let gap=amplitude-abs(graph.y);
      let tint=select(ice,v.accent,graph.y>0.);
      let bar=.48+.22*cos(tau*.5*graph.x);
      c+=tint*(bar*saturate(gap)+.78*exp2(-gap*gap));
    }
  }
  return c;
}
`;
