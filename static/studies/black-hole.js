// Adapted from Saicharan Ramineni's traceRay and accretion disc shader:
// https://github.com/GodlyDonuts/ThreeJSBlackHoleSimulation/blob/main/main.js
// MIT license: black-hole.LICENSE. Uses native WebGL and a shorter adaptive march.
const fragment=`
precision highp float;
uniform vec2 resolution;
uniform vec3 camera;
uniform float time;
uniform float warmth;

float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  vec4 h=fract(sin(dot(i,vec2(1.,157.))+vec4(0.,1.,157.,158.))*43758.5453);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
vec4 disk(vec3 p,vec3 direction){
  float r=length(p.xz);
  float a=atan(p.z,p.x)+time*.14/r;
  vec2 gas=vec2(cos(a),sin(a))*r;
  float filaments=noise(gas*3.)*.55+noise(gas*11.)*.25
    +.2*sin(22.*r+2.*sin(4.*a)+3.*noise(gas));
  float doppler=dot(normalize(vec3(-p.z,0.,p.x)),-direction);
  float heat=exp(-.43*(r-2.2))*(.8+filaments)*(.89+.22*doppler);
  vec3 color=mix(vec3(.48,.37,.31),vec3(.99,.88,.70),clamp(heat+warmth*.12,0.,1.));
  float emission=(.38+.62*heat)*(1.-smoothstep(4.4,6.6,r));
  return vec4(color,clamp(emission,0.,1.));
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*resolution)/min(resolution.y,resolution.x*.75);
  uv=mat2(.995,-.10,.10,.995)*uv;
  vec3 forward=normalize(-camera);
  vec3 right=normalize(cross(forward,vec3(0.,1.,0.)));
  vec3 up=cross(right,forward);
  vec3 v=normalize(forward+1.05*(right*uv.x+up*uv.y));
  vec3 p=camera;
  vec3 angularMomentum=cross(p,v);
  float h2=dot(angularMomentum,angularMomentum);
  vec4 light=vec4(0.);
  for(int i=0;i<112;i++){
    float r=length(p);
    if(r<1.01){gl_FragColor=vec4(light.rgb+(1.-light.a)*vec3(.014,.019,.024),1.);return;}
    if(r>18.)break;
    float stepSize=clamp(r*.083,.055,.85);
    v=normalize(v-normalize(p)*(1.5*h2/pow(r,4.))*stepSize);
    vec3 next=p+v*stepSize;
    if(p.y*next.y<=0. && abs(v.y)>.0001){
      vec3 hit=p-v*(p.y/v.y);
      float radius=length(hit.xz);
      if(radius>=2.2 && radius<6.6){
        vec4 gas=disk(hit,v);
        light+=(1.-light.a)*gas.a*vec4(gas.rgb,1.);
        if(light.a>.99)break;
      }
    }
    p=next;
  }
  gl_FragColor=vec4(light.rgb/max(.0001,light.a),light.a);
}`;

function createRenderer(){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl',{antialias:false,premultipliedAlpha:false,depth:false});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [type,source] of [
    [gl.VERTEX_SHADER,'attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}'],
    [gl.FRAGMENT_SHADER,fragment]
  ]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    console.warn('Black hole shader unavailable:',gl.getProgramInfoLog(program));
    gl.deleteProgram(program);return null;
  }
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const point=gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(point);gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
  const location=name=>gl.getUniformLocation(program,name);
  const camera=location('camera'),size=location('resolution'),clock=location('time'),warm=location('warmth');
  return (width,height,time,yaw,pitch,warmth)=>{
    if(gl.isContextLost())return null;
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height);
    }
    const elevation=Math.max(-1.48,Math.min(1.48,.13+pitch));
    const distance=13;
    gl.uniform3f(camera,distance*Math.cos(elevation)*Math.sin(yaw),
      distance*Math.sin(elevation),distance*Math.cos(elevation)*Math.cos(yaw));
    gl.uniform2f(size,width,height);gl.uniform1f(clock,time);gl.uniform1f(warm,warmth?1:0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  };
}
let renderer;
export function blackHoleFrame(width,height,time,yaw,pitch,warm){
  if(renderer===undefined)renderer=createRenderer();
  const scale=Math.min(1,360/height,700/width);
  return renderer?.(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)),time,yaw,pitch,warm);
}
