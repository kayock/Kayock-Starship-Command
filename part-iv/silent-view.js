import {orbitalView} from './defense-view.js';
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uPosition;
uniform vec2 uSize;
uniform float uFov,uTime,uDetection;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.3183099+.13)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){
 vec2 xy=(2.*gl_FragCoord.xy-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(xy.x*uRight+xy.y*uUp));
 vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y))*190.,i=floor(uv);
 vec2 pos=vec2(hash(vec3(i,3.)),hash(vec3(i,7.)));
 float h=hash(vec3(i,6.));
 float track=dot(ray,normalize(vec3(-.3,.78,.51)));
 float band=exp(-pow(track*8.,2.))*pow(.54+.46*cos(dot(ray,vec3(7.,9.,22.))),1.6);
 vec3 c=vec3(.008,.016,.026)+vec3(.045,.22,.22)*band+vec3(.53,.74,.85)*step(.955,h)*(1.-smoothstep(.02,.18,length(fract(uv)-pos)));
 float nearT=1e5;
 for(int j=0;j<18;j++){
  if(j>=11&&uQuality==0)break;
  float k=float(j),side=mod(k,2.)==0.?-1.:1.;
  float rx=hash(vec3(k,4.,6.)),ry=hash(vec3(5.,k,9.)),rz=hash(vec3(k,7.,k));
  vec3 center=vec3(side*(44.+rx*31.),24.+ry*43.,80.-k*11.+rz*10.);
  if(j==0)center=vec3(48.,-29.,35.);
  if(j==1)center=vec3(-55.,-23.,-21.);
  float size=6.+5.*ry+(j<2?9.:0.);
  vec3 q=center-uPosition;
  float b=dot(ray,q),d=b*b-dot(q,q)+size*size;
  if(b>0.&&d>0.){
   float t=b-sqrt(d);
   if(t<nearT&&t>0.){
    vec3 n=normalize(uPosition+t*ray-center);
    float rust=sin(n.x*16.+k+1.3*sin(n.y*15.))*.5+.5;
    float facets=sin(n.z*26.+n.y*19.)*.5+.5;
    float seam=step(.84,abs(sin(n.x*25.+sin(n.z*11.)*3.)));
    float shape=.24+.76*max(0.,dot(n,normalize(vec3(-.55,.79,.43))));
    c=mix(vec3(.06,.058,.073),vec3(.28,.19,.13),rust)*shape*(.68+.32*facets);
    c+=vec3(.08,.13,.13)*seam*shape;
    nearT=t;
   }
  }
 }
 c+=pow(length(xy)*.34,3.)*vec3(.26,.035,.02)*uDetection;
 pixel=vec4(pow(1.-exp(-max(c,0.)*1.55),vec3(.82)),1.);
}`;
export function createSilentView(canvas){
 return orbitalView(canvas,fragment,{uniforms:['Detection'],bind(gl,u,s){gl.uniform1f(u.Detection,s.silent.detection/100);}});
}
