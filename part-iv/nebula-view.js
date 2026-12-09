import {renderBudget,renderSize} from './graphics.mjs';
// Original nebula art. The shader layers position-dependent gas and a local ion knot;
// it depicts gameplay hazards, not a physical nebula model.
const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uPosition;
uniform vec2 uSize;
uniform float uFov,uTime;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.3183099+.13)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){
 vec3 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),t.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),t.x),t.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),t.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),t.x),t.y),t.z);
}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
 vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y))*159.;
 float rank=hash(vec3(floor(uv),3.));
 vec2 star=vec2(hash(vec3(floor(uv),7.)),hash(vec3(floor(uv),1.)));
 vec3 c=vec3(.005,.009,.023)+vec3(.78,.87,1.)*step(.975,rank)*(1.-smoothstep(.015,.19,length(fract(uv)-star)));
 vec3 fog=vec3(0.);float opacity=0.;
 int steps=4+uQuality*2;
 for(int i=0;i<10;i++){
   if(i>=steps)break;
   float l=(float(i)+.67)*83./float(steps);
   vec3 w=uPosition+ray*l;
   vec3 k=w*vec3(.029,.051,.032)+vec3(0.,uTime*.009,2.);
   float n=noise(k)*.66+noise(k*2.8+3.3)*.34;
   float filament=pow(max(0.,1.-abs(.54-n)*3.),4.);
   float band=exp(-abs(w.y-8.+10.*sin(w.z*.049+w.x*.037))*.067);
   float d=clamp((filament*.32+.18*n)*band*6./float(steps),0.,.65);
   vec3 tint=mix(vec3(.038,.247,.45),vec3(.68,.107,.37),smoothstep(.28,.70,noise(k*.69+7.)));
   fog+=(1.-opacity)*d*tint;opacity+=(1.-opacity)*d;
 }
 vec3 delta=vec3(-12.,4.,59.)-uPosition;
 float dist=max(length(delta),.001), cone=dot(ray,delta/dist);
 float angular=acos(clamp(cone,-1.,1.))*dist;
 float knot=cone>.0?exp(-angular*angular*.017):0.;
 float arc=pow(max(0.,sin(angular*1.5+noise(ray*52.)*3.+uTime*.8)),8.);
 c=c*(1.-opacity*.77)+fog+vec3(1.01,.40,.16)*knot*(.27+.16*arc);
 pixel=vec4(pow(1.-exp(-max(c,0.)*1.58),vec3(.78)),1.);
}`;

function compile(gl,kind,source){
  const s=gl.createShader(kind);
  gl.shaderSource(s,source);gl.compileShader(s);
  if(gl.getShaderParameter(s,gl.COMPILE_STATUS))return s;
  const message=gl.getShaderInfoLog(s);
  gl.deleteShader(s);
  throw new Error('Part IV nebula: '+message);
}
export function createNebulaView(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  if(!gl)return null;
  let program,vao,u,disposed=false;
  const maxSize=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  function setup(){
    const vs=compile(gl,gl.VERTEX_SHADER,vertex);
    let fs;
    try{
      fs=compile(gl,gl.FRAGMENT_SHADER,fragment);
      program=gl.createProgram();
      gl.attachShader(program,vs);gl.attachShader(program,fs);
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const message=gl.getProgramInfoLog(program);gl.deleteProgram(program);program=null;
        throw new Error('Part IV nebula: '+message);
      }
    }finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
    vao=gl.createVertexArray();
    u={};for(const n of ['Size','Forward','Right','Up','Fov','Time','Quality','Position'])u[n]=gl.getUniformLocation(program,'u'+n);
  }
  setup();
  const lost=e=>e.preventDefault(), restored=()=>{if(!disposed)setup();};
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  return {
    draw({camera,quality='balanced',display={},time=0}){
      if(disposed||gl.isContextLost())return false;
      // Match Cosmos quality aliases and avoid excessive per-frame pixel cost.
      const budget=renderBudget(quality,display),q=budget.tier;
      const cw=canvas.clientWidth||canvas.width||640,ch=canvas.clientHeight||canvas.height||360;
      const [w,h]=renderSize(cw,ch,budget,maxSize);
      if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
      gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.Size,w,h);gl.uniform3fv(u.Position,camera.position);
      gl.uniform3fv(u.Forward,camera.forward);gl.uniform3fv(u.Right,camera.right);gl.uniform3fv(u.Up,camera.up);
      gl.uniform1f(u.Fov,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
      gl.uniform1f(u.Time,Number.isFinite(time)?time:0);gl.uniform1i(u.Quality,q);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      gl.deleteVertexArray(vao);gl.deleteProgram(program);
    }
  };
}
