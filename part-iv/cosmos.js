import {tidalPicture} from './tidal.mjs';
import {renderBudget,renderSize} from './graphics.mjs';
// Fresnel-like visual treatment, not a GR geodesic integrator.
// Reference and licensing: ./cosmos/NOTICES.md.
const VERTEX = `#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 uSize;
uniform vec3 uEye,uRight,uUp,uForward;
uniform float uTanFov,uTime;
uniform int uQuality,uStars,uLensing;
#ifdef DISRUPTION
uniform vec3 uStar,uFork,uEscaping,uRibbon[8];
uniform float uStretch,uAfter,uFeed,uShow;
float lineGlow(vec3 ray,vec3 eye,vec3 start,vec3 end,float width){
  vec3 a=start-eye,v=end-start;
  float k=dot(v,v),ab=dot(a,v),rv=dot(ray,v),ar=dot(ray,a);
  float w=clamp((rv*ar-ab)/max(.0001,k-rv*rv),0.,1.);
  vec3 x=a+v*w;
  float depth=dot(ray,x);
  return depth>.01?exp(-dot(x-ray*depth,x-ray*depth)/(width*width)):0.;
}
#endif
const float H=12.0;
const float CRITICAL=1.46*H; // chosen apparent shadow impact parameter for gameplay
const vec3 N=vec3(0.,.917,.399);
const vec3 Z=vec3(0.,-.399,.917);
const vec3 SKY_N=vec3(.365,.753,.547);
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
vec3 starLayer(vec2 uv,float scale,float cutoff,float size){
  vec2 cell=floor(uv*scale), f=fract(uv*scale);
  float h=hash(cell), h2=hash(cell+19.2);
  vec2 pos=vec2(.2)+.6*vec2(hash(cell+2.3),hash(cell+9.1));
  float d=length(f-pos);
  float intensity=(1.-smoothstep(0.,size*(.6+h2*.9),d))*step(cutoff,h);
  return intensity*mix(vec3(.44,.69,1.),vec3(1.,.72,.44),h2)*(.5+1.1*h2);
}
vec3 sky(vec3 d){
  vec2 uv=vec2(atan(d.x,d.z),asin(clamp(d.y,-1.,1.)));
  float lat=dot(d,SKY_N);
  float dust=noise(uv*5.7)*.55+noise(uv*16.)*.30;
  if(uQuality>=2) dust+=noise(uv*41.)*.15;
  else dust+=.075;
  float band=exp(-abs(lat)*10.)*(.14+dust*.86);
  vec3 col=vec3(.0025,.004,.010)+vec3(.021,.033,.067)*band;
  col+=pow(band,2.)*vec3(.056,.023,.043)*(.35+dust);
  col+=starLayer(uv,155.,.921,.19)*(1.+band*.8);
  col+=starLayer(uv,60.,.978,.12)*1.6;
  if(uStars>0) col+=starLayer(uv,305.,.966,.18)*.32;
  if(uStars>=3) col+=starLayer(uv,420.,.976,.2)*.23;
  return col;
}
vec3 plasma(float r,float a,float boost){
  float x=(r-17.5)/26.;
  float drift=uTime*.37*pow(max(1.,r/19.),-1.45);
  float phase=a-drift+log(max(r,1.)/17.5)*1.54;
  vec2 wrap=vec2(cos(phase),sin(phase));
  float rings=.5+.5*sin(r*1.17+sin(phase*6.)*1.42+noise(wrap*4.)*1.9);
  float grain=noise(vec2(r*1.15,0.)+wrap*7.3);
  if(uQuality>0) grain=.68*grain+.32*noise(vec2(r*2.73,0.)+wrap*18.1);
  if(uQuality>=2) grain=.77*grain+.23*noise(vec2(r*4.06,0.)+wrap*35.);
  float threads=pow(clamp(.48*rings+.74*grain,0.,1.),2.6);
  float cutoff=(1.-smoothstep(31.,48.,r))*smoothstep(16.6,19.5,r);
  float heat=exp(-max(x,0.)*3.2);
  vec3 color=mix(vec3(.82,.14,.027),vec3(1.7,.86,.38),heat);
  return color*cutoff*(.09+threads*2.2)*boost*(.45+heat*1.45);
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
  vec3 d=normalize(uForward+(p.x*uRight+p.y*uUp)*uTanFov);
  float dist=max(length(uEye),.001);
  float beam=-dot(uEye,d);
  vec3 tangent=uEye+d*max(beam,0.);
  float b=length(tangent);
  float aa=max(max(fwidth(b),dist/uSize.y*.38),.04);
  float toward=smoothstep(0.,H,beam);
  vec3 turn=-tangent/max(b,.001);
  float bend=toward*min(.86, .26*H*H/max(b*b,1.));
  vec3 bent=uLensing>0?normalize(d*cos(bend)+turn*sin(bend)):d;
  vec3 col=sky(bent);
  float shadow=1.-smoothstep(CRITICAL-aa,CRITICAL+aa,b);
  col*=1.-toward*shadow;
  vec3 axis=normalize(-uEye+vec3(.00001));
  vec3 vertical=normalize(N-axis*dot(axis,N)+vec3(.00001));
  vec3 horizontal=normalize(cross(vertical,axis));
  vec2 lens=vec2(dot(tangent,horizontal),dot(tangent,vertical));
  float theta=atan(lens.y,lens.x+1e-5);
  float ringDist=max(0.,b-CRITICAL);
  float ring=(1.-smoothstep(0.,aa*1.55+.28,abs(b-CRITICAL-.44)))*toward;
  float glint=.4+.60*pow(.5+.5*cos(theta-.36),3.);
  col+=vec3(1.4,.67,.28)*(ring*glint*.60+exp(-ringDist*.80)*(1.-shadow)*toward*.11);
  // Secondary disk image approximation: an arched far-side image squeezed toward the shadow.
  float inclination=abs(dot(normalize(uEye+vec3(.00001)),N));
  float arcRadius=CRITICAL+2.15+(6.0+inclination*1.6)*abs(sin(theta));
  float arcThickness=1.8+1.5*abs(sin(theta));
  float secondary=(1.-smoothstep(0.,arcThickness+aa,abs(b-arcRadius)))*toward*(1.-shadow);
  float peak=.25+.75*smoothstep(-.57,.34,sin(theta));
  float arcR=19.+22.*clamp((b-arcRadius+arcThickness)/(arcThickness*2.),0.,1.);
  if(uLensing>0&&uQuality>=1) col+=plasma(arcR,theta,1.22)*secondary*peak;
  // Near/far flat-disk intersection; only the near side can overlay the dark shadow.
  float denom=dot(d,N);
  float plane=-dot(uEye,N)/(abs(denom)<.0001?(denom<0.?-.0001:.0001):denom);
  vec3 disk=uEye+d*plane;
  float r=length(disk);
  if(plane>0. && r>16. && r<50.){
    vec2 onDisk=vec2(disk.x,dot(disk,Z));
    float a=atan(onDisk.y,onDisk.x+1e-5);
    vec3 orbital=normalize(cross(N,disk));
    float blueshift=pow(max(.68,1.+.32*dot(orbital,-d)),2.25);
    float nearOcclusion=plane>beam ? 1.-shadow*toward : 1.;
    float alpha=smoothstep(16.4,19.2,r)*(1.-smoothstep(30.,48.,r))*.77*nearOcclusion;
    col=col*(1.-alpha)+plasma(r,a,blueshift)*nearOcclusion;
    if(uQuality>=2) col+=vec3(.36,.09,.028)*alpha*noise(vec2(r*.41,a*4.)+uTime*.10);
  }
#ifdef DISRUPTION
  vec3 target=uStar-uEye;
  float z=dot(target,d);
  float lit=1.-shadow*toward*step(beam,z);
  if(z>0.){
    vec3 s=(d*z-target);
    vec3 radial=normalize(uStar+vec3(.00001));
    float along=dot(s,radial),across=length(s-radial*along);
    float center=dot(vec2(along/(3.15*uStretch),across/(3.15/sqrt(uStretch))),vec2(along/(3.15*uStretch),across/(3.15/sqrt(uStretch))));
    float body=(1.-smoothstep(.65,1.08,center))*(1.-smoothstep(0.,2.4,uAfter));
    float gas=exp(-center*.76)*(1.-smoothstep(0.,6.5,uAfter));
    col+=lit*(vec3(1.65,1.46,.94)*body*1.12+vec3(1.0,.47,.22)*gas*.8);
  }
  if(uAfter>0. && uShow>.5){
    float wrapped=0.;
    for(int i=0;i<7;i++){
      if(uQuality==0&&i>3)break;
      float thick=.54+float(i)*.13;
      wrapped=max(wrapped,lineGlow(d,uEye,uRibbon[i],uRibbon[i+1],thick));
    }
    float escaped=lineGlow(d,uEye,uFork,uEscaping,1.23+uAfter*.076);
    float ramp=smoothstep(.15,3.4,uAfter);
    col+=vec3(.81,.44,1.23)*wrapped*ramp*(.70+.63*uFeed)*(1.-shadow*toward*.90);
    col+=vec3(.41,.71,.98)*escaped*ramp*.69*(1.-shadow*toward*.90);
  }
  col*=1.+uFeed*.14;
#endif
  if(dist<H) col=vec3(.001,.0013,.003);
  col=pow(1.-exp(-col*1.32),vec3(.83));
  col*=1.-.18*smoothstep(.5,1.85,length(p));
  frag=vec4(col,1.);
}`;

function shader(gl,type,source) {
  const out=gl.createShader(type);
  gl.shaderSource(out,source);
  gl.compileShader(out);
  if(!gl.getShaderParameter(out,gl.COMPILE_STATUS)){
    const reason=gl.getShaderInfoLog(out);
    gl.deleteShader(out);
    throw new Error('Part IV cosmos: '+reason);
  }
  return out;
}

export function createCosmos(canvas,options={}) {
  const disruption=options.disruption===true;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl) return null;
  let program,locations,vao,disposed=false;
  const resolution=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  function init() {
    const vs=shader(gl,gl.VERTEX_SHADER,VERTEX);
    let fs;
    try{
      fs=shader(gl,gl.FRAGMENT_SHADER,disruption?FRAGMENT.replace('precision highp float;', 'precision highp float;\n#define DISRUPTION 1'):FRAGMENT);
      program=gl.createProgram();
      gl.attachShader(program,vs);
      gl.attachShader(program,fs);
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const reason=gl.getProgramInfoLog(program);
        gl.deleteProgram(program);program=null;
        throw new Error('Part IV cosmos: '+reason);
      }
    } finally{
      gl.deleteShader(vs);
      if(fs) gl.deleteShader(fs);
    }
    locations={};
    for(const n of ['Size','Eye','Right','Up','Forward','TanFov','Time','Quality','Stars','Lensing']) locations[n]=gl.getUniformLocation(program,'u'+n);
    if(disruption)for(const n of ['Star','Fork','Escaping','Ribbon[0]','Stretch','After','Feed','Show'])locations[n]=gl.getUniformLocation(program,'u'+n);
    vao=gl.createVertexArray();
  }
  init();
  const lost=(event)=>event.preventDefault();
  const restored=()=>{if(!disposed) init();};
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  return {
    draw({camera,quality='balanced',display={},time=0,state}){
      if(disposed||gl.isContextLost()) return false;
      const budget=renderBudget(quality,display),level=budget.tier;
      const cssW=canvas.clientWidth||canvas.width||640;
      const cssH=canvas.clientHeight||canvas.height||360;
      const [w,h]=renderSize(cssW,cssH,budget,resolution);
      if(canvas.width!==w) canvas.width=w;
      if(canvas.height!==h) canvas.height=h;
      gl.viewport(0,0,w,h);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(locations.Size,w,h);
      gl.uniform3fv(locations.Eye,camera.position);
      gl.uniform3fv(locations.Right,camera.right);
      gl.uniform3fv(locations.Up,camera.up);
      gl.uniform3fv(locations.Forward,camera.forward);
      gl.uniform1f(locations.TanFov,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
      gl.uniform1f(locations.Time,disruption?(display.reducedMotion?0:state.time):Number.isFinite(time)?time:0);
      gl.uniform1i(locations.Quality,level);gl.uniform1i(locations.Stars,budget.stars);gl.uniform1i(locations.Lensing,+budget.lensing);
      if(disruption){
        const p=tidalPicture(state.tidal.elapsed);
        gl.uniform3fv(locations.Star,p.star);gl.uniform3fv(locations.Fork,p.fork);
        gl.uniform3fv(locations.Escaping,p.free);gl.uniform3fv(locations['Ribbon[0]'],p.ribbon.flat());
        gl.uniform1f(locations.Stretch,p.stretch);gl.uniform1f(locations.After,p.after);
        gl.uniform1f(locations.Feed,p.brightness);gl.uniform1f(locations.Show,display.reducedMotion?0:1);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    },
    dispose(){
      if(disposed) return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    }
  };
}

export function createTidalView(canvas){return createCosmos(canvas,{disruption:true});}
