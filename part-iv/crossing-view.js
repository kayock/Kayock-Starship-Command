import {renderBudget,renderSize} from './graphics.mjs';
// Original world-space corridor: auroral dust, distant stars, and a beacon transit gate.
const vertex=`#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uEye,uGate,uExit,uAxis,uRival;
uniform vec2 uSize;
uniform float uFov,uTime,uGateR;
uniform int uQuality,uHasRival,uStars;
const vec3 MINT=vec3(.18,.92,.57), ICE=vec3(.13,.57,1.);
const vec3 GOLD=vec3(1.06,.61,.16);
float hash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float stars(vec3 d){
  vec3 q=d*160.;vec3 i=floor(q);float chance=hash(i);
  vec3 s=vec3(hash(i+7.),hash(i+13.),hash(i+21.))*.48+.26;
  return step(.91,chance)*exp(-43.*dot(fract(q)-s,fract(q)-s))*mix(.12,1.25,hash(i+5.));
}
vec3 fog(vec3 ray){
  vec3 tilt=normalize(vec3(.25,.89,.38));
  float lane=dot(ray,tilt);
  vec3 p=ray*8.1+vec3(13.4,7.,1.);
  float n=noise(p)*.57+noise(p*2.09+4.)*.27;
  if(uQuality>=1)n+=noise(p*4.02+12.)*.11;
  if(uQuality>=2)n+=noise(p*7.93+6.)*.051;
  float eddy=sin(dot(ray,vec3(11.,-4.,13.))+n*7.)*.12;
  float locus=lane+eddy;
  float a=exp(-abs(locus+.31)*7.2),b=exp(-abs(locus-.24)*15.);
  float sheet=pow(clamp((n-.22)*1.62,0.,1.),2.1);
  vec3 col=vec3(.006,.012,.022)+vec3(.004,.016,.023)*pow(1.-abs(lane),2.);
  col+=MINT*(a*sheet*.46+a*a*sheet*.29);
  col+=ICE*(b*sheet*.57+exp(-abs(locus-.36)*6.4)*sheet*.29);
  float s=stars(ray);col+=s*vec3(.75,.94,1.);
  if(uStars>0)col+=stars(normalize(ray+vec3(.2,.08,-.14)))*vec3(.57,.77,.83)*.52;
  return col;
}
vec3 emitter(vec3 ray,vec3 loc,vec3 hue,float size,float gain){
  vec3 delta=loc-uEye;float dist=max(length(delta),.01);
  vec3 aim=delta/dist;
  if(dot(ray,aim)<.75)return vec3(0.);
  float d=length(cross(ray,aim))/max(.002,size/dist);
  return hue*gain*(exp(-d*d*2.)+exp(-d*1.13)*.49);
}
vec3 gate(vec3 ray,vec3 side,vec3 up,vec3 point,float radius){
  float k=dot(ray,uAxis);
  if(abs(k)<.003)return vec3(0.);
  float t=dot(point-uEye,uAxis)/k;
  if(t<=.14)return vec3(0.);
  vec3 diff=uEye+ray*t-point;
  vec2 p=vec2(dot(diff,side),dot(diff,up))/radius;
  float r=length(p),a=atan(p.y,p.x);
  float fade=1./(1.+.002*t);
  float arc=1.-smoothstep(.38,.45,abs(fract(a*3.81972+.5)-.5));
  float thick=abs(r-1.);
  vec3 color=vec3(.013,.039,.055)*exp(-thick*9.)*fade;
  color+=ICE*exp(-thick*29.)*.36*fade;
  color+=MINT*exp(-thick*87.)*.95*arc*fade;
  color+=GOLD*exp(-abs(r-1.11)*69.)*.72*(1.-smoothstep(.15,.30,abs(fract(a*1.27324)-.5)))*fade;
  color+=MINT*exp(-abs(r-.83)*185.)*.26*arc*fade;
  return color;
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
  vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
  vec3 col=fog(ray);
  vec3 side=normalize(cross(uAxis,abs(uAxis.y)>.94?vec3(0,0,1):vec3(0,1,0))),up=normalize(cross(side,uAxis));
  col+=gate(ray,side,up,uGate,uGateR);
  col+=gate(ray,side,up,uExit,uGateR*.91)*.79;
  // A corridor of paired range lights in perspective. Orange are fixed gate keepouts.
  for(int j=0;j<5;j++){
    float i=float(j),z=12.+i*11.,x=uGateR*(1.12+i*.12),tw=.62+.38*sin(uTime*2.1+i*1.72);
    vec3 center=uGate-uAxis*z-up*(uGateR*.49);
    col+=emitter(ray,center+side*x,MINT,.14+i*.025,.44+.47*tw);
    col+=emitter(ray,center-side*x,ICE,.14+i*.025,.44+.47*tw);
  }
  col+=emitter(ray,uGate+side*uGateR*1.12,GOLD,.27,1.03);
  col+=emitter(ray,uGate-side*uGateR*1.12,GOLD,.27,1.03);
  if(uHasRival==1){
    vec3 d=uRival-uEye;float dist=max(length(d),.01);vec3 aim=d/dist;
    float k=dot(ray,aim);
    if(k>.96){
      float sz=clamp(3.05/dist,.003,.085);
      vec2 v=vec2(dot(ray-aim,side),dot(ray-aim,up))/sz;
      float keel=max(abs(v.x)*1.03+abs(v.y)*1.37,abs(v.y+.02)*2.6);
      float dark=1.-smoothstep(.87,.94,keel);
      col=mix(col,vec3(.008,.014,.019),dark);
      col+=ICE*exp(-abs(keel-.86)*24.)*.12*smoothstep(-.29,.22,v.y);
      col+=GOLD*(exp(-length(v-vec2(.42,-.13))*10.)+exp(-length(v-vec2(-.42,-.13))*10.))*.26;
    }
  }
  pixel=vec4(pow(1.-exp(-max(col,0.)),vec3(.89)),1.);
}`;
function compile(gl,type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(gl.getShaderParameter(shader,gl.COMPILE_STATUS))return shader;
  const log=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error('Crossing shader: '+log);
}
const vector=(...v)=>v.find(x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite));
const unit=v=>{const d=Math.hypot(...v);return d>1e-5?v.map(n=>n/d):[0,0,-1];};
export function createCrossingView(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  if(!gl)return null;
  let program,vao,u,disposed=false;
  const dims=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  function setup(){
    const vs=compile(gl,gl.VERTEX_SHADER,vertex);let fs;
    try{
      fs=compile(gl,gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();
      gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const log=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error('Crossing link: '+log);
      }
    }finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
    vao=gl.createVertexArray();u=Object.fromEntries(['Forward','Right','Up','Eye','Gate','Exit','Axis','Rival','Size','Fov','Time','GateR','Quality','HasRival','Stars'].map(k=>[k,gl.getUniformLocation(program,'u'+k)]));
  }
  setup();
  const lost=e=>e.preventDefault(),restored=()=>{if(!disposed)setup();};
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
  return {
    draw({camera,state={},quality='balanced',display={},time=0}={}){
      if(disposed||gl.isContextLost()||!camera)return false;
      const budget=renderBudget(quality,display),q=budget.tier;
      const w0=canvas.clientWidth||canvas.width||640,h0=canvas.clientHeight||canvas.height||360;
      const [w,h]=renderSize(w0,h0,budget,dims);
      if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
      const corridor=state.corridor??{};
      const gate=vector(corridor.gate,state.gate?.position,state.gate,[0,4,38]);
      const axis=unit(vector(corridor.axis,state.corridorAxis,[0,0,-1]));
      const exit=vector(corridor.exit,state.crossing?.exit?.position,[0,4,108]);
      const rival=vector(corridor.rival,state.crossing?.rival?.position,state.rival?.position,state.interceptor?.position,state.patrol?.position);
      gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.Size,w,h);gl.uniform3fv(u.Forward,camera.forward);gl.uniform3fv(u.Right,camera.right);gl.uniform3fv(u.Up,camera.up);
      gl.uniform3fv(u.Eye,vector(camera.position,state.position,[0,0,0]));
      gl.uniform3fv(u.Gate,gate);gl.uniform3fv(u.Exit,exit);gl.uniform3fv(u.Axis,axis);gl.uniform3fv(u.Rival,rival??[0,0,0]);
      gl.uniform1f(u.GateR,Math.max(2,Math.min(25,corridor.radius??state.gate?.radius??8.5)));
      gl.uniform1f(u.Fov,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
      gl.uniform1f(u.Time,Number.isFinite(time)?time:0);gl.uniform1i(u.Quality,q);gl.uniform1i(u.Stars,budget.stars);gl.uniform1i(u.HasRival,rival?1:0);
      gl.drawArrays(gl.TRIANGLES,0,3);return true;
    },
    dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);gl.deleteVertexArray(vao);gl.deleteProgram(program);}
  };
}
