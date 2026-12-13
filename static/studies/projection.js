import { model, view } from "./simulation.js";
import {
  chipContactHeight,
  chipPlates,
  chipPosition,
  globePoint,
  solarBodies,
  sun,
} from "./forms.js";

const optics =
  view +
  `
const vec3 ice=vec3(.16,.82,1.);
const vec3 copper=vec3(1.,.43,.12);
float scope() {return min(v.size.x,v.size.y)*.44;}
`;

// Use the same model axes as the point generators, including the baked-in tilts.
const vector = (point) => `vec3(${point.join(",")})`;
const halfPi = Math.PI / 2;
export const trace =
  optics +
  model +
  `
const mat3 globeBasis=mat3(
  ${vector(globePoint(0, 0))},
  ${vector(globePoint(halfPi, 0))},
  ${vector(globePoint(0, halfPi))});
const mat3 boardBasis=mat3(
  ${vector(chipPosition(1, 0, 0))},
  ${vector(chipPosition(0, 1, 0))},
  ${vector(chipPosition(0, 0, 1))});
out vec4 light;
void main() {
  int i=gl_InstanceID, n=gl_VertexID;
  float f=float(i), u=float(n)/256., a=u*tau;
  vec2 axis=vec2(cos(a),sin(a));
  vec3 point, tint=ice;
  float strength=.23;
  switch(v.scene) {
    case 0: {
      float r=ringRadius()*(3.25+f*1.35);
      point=vec3(axis.x*r,0.,axis.y*r);
      strength=.25-.03*f;
      tint=copper;
      break;
    }
    case 1:
      point=gravity(vec4(a,tau*f/12.,.68,.5)).xyz;
      tint=i%3!=0?copper:ice;
      break;
    case 2: {
      if(i<9) {
        float b=(f-4.)*tau/20.;
        point=globeBasis*vec3(axis*cos(b),sin(b));
      } else {
        float b=(f-9.)*tau/24.;
        point=globeBasis*vec3(vec2(cos(b),sin(b))*axis.x,axis.y);
      }
      strength=.28;
      break;
    }
    case 3: {
      int cell=(i*4+2)*85+int(u*84.);
      point=wave(vec4(tau*.5,tau*.5,0.,0.),cell).pos.xyz;
      tint=mix(vec3(.55,.24,1.),ice,u);
      strength=.34;
      break;
    }
    case 4: {
      float lower=${chipPlates[0].height};
      float upper=mix(${chipPlates[1].height},${chipContactHeight},v.state);
      const vec2 corners[5]=vec2[5](vec2(-1),vec2(1,-1),vec2(1),vec2(-1,1),vec2(-1));
      int k=min(3,n/64);
      vec2 edge=mix(corners[k],corners[k+1],4.*u-float(k));
      float width=${chipPlates[1].width};
      if(i<2) {
        point=boardBasis*vec3(edge*(i==1?width:${chipPlates[0].width.toFixed(1)}),i==1?upper:lower);
        strength=.58;
      } else {
        point=boardBasis*vec3(corners[i-2]*width,mix(lower,upper,u));
        strength=n%12<6?.44:.04;
      }
      tint=mix(ice,v.accent,.55);
      break;
    }
    default: {
      const float orbits[3]=float[3](${solarBodies
        .slice(1)
        .map((body) => body.orbit)
        .join(",")});
      point=vec3(axis.x,0.,axis.y)*orbits[i];
      strength=.2+.25*v.state;
    }
  }
  vec3 p=project(point);
  if(v.scene==0) p.xy=lensed(p,atan(length(p.xy),p.z),false);
  if(v.scene==2) strength*=smoothstep(-.05,.12,p.z);
  if(v.scene==5 && p.z<0. && length(p.xy)<${sun.size}) strength=0.;
  float trail=pow(max(0.,cos(a+f*1.7+v.clockTime*1.3)),28.);
  p.xy*=v.unit;
  strength*=clamp(.65+.38*p.z,.24,1.)+.95*trail;
  gl_Position=vec4(p.xy/v.size*vec2(2,-2),0,1);
  light=vec4(tint*strength*v.density*smoothstep(.55,1.,v.morph),0.);
}
`;

export const sprite =
  optics +
  `
layout(location=0) in vec4 position;
layout(location=1) in vec4 tint;
uniform bool stars;
out vec4 light;
void main() {
  vec2 xy=position.xy;
  float size=v.diameter*position.w;
  light=tint;
  if(stars) {
    xy=(position.xy/tau-.5)*v.size;
    if(!v.mini) xy.y=(fract(xy.y/v.size.y+.5-v.clockTime*(.008+.017*position.z))-.5)*v.size.y;
    if(v.scene==0) {
      float r=max(1.,length(xy)), ring=2.598*ringRadius()*v.unit;
      xy+=xy/r*(.5*sqrt(r*r+4.*ring*ring)-.5*r)*v.morph;
    }
    size=v.mini?1.8:(position.z>.9?8.:4.);
    light=vec4(.35,.8,1,position.z>.9?.68:.32);
  } else {
    if(!v.mini) {
      size*=clamp(scope()/220.,.59,1.52);
      light.a*=.84+.16*sin(xy.y*1.8-v.clockTime*2.);
      float transition=4.*v.morph*(1.-v.morph);
      float row=sin(floor(xy.y*.5)*77.);
      xy.x+=row*transition*scope()*.05;
      light.rgb=mix(light.rgb,row<0.?vec3(.68,.4,1.):ice,transition*.65);
    } else light.a*=clamp(v.size.x/250.,.3,.7);
    size*=7.;
  }
  gl_Position=vec4(xy/v.size*vec2(2,-2),0,1);
  if(light.a<=0.) gl_Position.x=2.;
  gl_PointSize=max(1.,size*v.density);
}
`;
export const paint = `#version 300 es
precision highp float;
in vec4 light;
out vec4 pixel;
void main() {
  vec2 uv=gl_PointCoord*2.-1.;
  float r=dot(uv,uv);
  float core=exp2(-62.*r), glow=.1*exp2(-5.*r);
  vec3 rgb=light.rgb;
  pixel=vec4(rgb*rgb*glow+rgb*core+vec3(.21*core*core),.79*core+.5*glow)*clamp(light.a,0.,1.);
}
`;

export const ink = `#version 300 es
precision highp float;
in vec4 light;
out vec4 pixel;
void main() {pixel=light;}
`;
export const backdrop = `#version 300 es
out vec2 uv;
void main() {
  vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(p,0,1);
  uv=p*vec2(.5,-.5);
}
`;

export const sky =
  optics +
  `
in vec2 uv;
out vec4 pixel;
void main() {
  vec2 xy=uv*v.size;
  float d=length(xy)/v.unit;
  if(v.mini) {
    pixel=vec4(vec3(.02,.04,.055)+v.accent*.08*saturate(1.-d*.6),1.);
    return;
  }
  vec2 p=xy/scope();
  float r=length(p);
  float fade=smoothstep(.45,1.,v.morph);
  // Let the CSS grid show through the glow, except inside the horizon.
  float shadow=0.;
  vec3 c=ice*.045*exp2(-r*r);
  c+=mix(ice,v.accent,.45)*.087*exp2(-2.2*d*d);
  if(v.scene==0) {
    float rim=(d-2.598*ringRadius())*v.unit;
    shadow=fade*(1.-smoothstep(-3.,3.,rim));
    c*=1.-shadow;
    c+=fade*(copper*(.58*exp2(-abs(rim)*.13)+.18*exp2(-abs(rim)*.032))
      +vec3(1.,.88,.55)*exp2(-rim*rim*.6));
    vec2 flare=xy-vec2(2.6,-.4)*ringRadius()*v.unit;
    c+=fade*copper*exp2(-abs(flare.x)*.018-abs(flare.y)*.65)*(.6+.25*sin(v.clockTime*1.6));
  }
  if(v.scene==2) {
    float limb=abs(d-1.)*v.unit;
    c+=fade*ice*(.38*exp2(-limb*.09)+.53*exp2(-limb*limb))*(.82-.44*p.x);
  }
  if(v.scene==5) c+=fade*copper*.76*exp2(-4.2*d*d);
  float scanline=.94+.06*cos(xy.y*2.1);
  c*=scanline*(1.-.88*smoothstep(.95,1.85,r));
  pixel=vec4(c,max(shadow,max(c.r,max(c.g,c.b))));
}
`;
