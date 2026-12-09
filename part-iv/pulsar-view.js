import {orbitalView} from './defense-view.js';

const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uPosition,uForward,uRight,uUp,uAxis;
uniform vec2 uSize;
uniform float uFov,uTime,uMotion,uClock;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.31831+.137)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 stars(vec3 r){
 vec2 coords=vec2(atan(r.x,r.z),asin(r.y))*245.;
 vec2 id=floor(coords),halfDot=fract(coords);
 float h=hash(vec3(id,4.));
 vec2 off=vec2(hash(vec3(id,7.)),hash(vec3(id,3.)));
 float star=(1.-smoothstep(.012,.095,length(halfDot-off)))*step(.968,h);
 float seam=dot(r,normalize(vec3(.32,.88,.23)));
 float lace=exp(-seam*seam*18.)*(.53+.47*cos(21.*dot(r,vec3(.3,-.2,.5))));
 return vec3(.006,.010,.025)+lace*vec3(.046,.056,.113)+star*mix(vec3(.42,.73,1.),vec3(1.,.78,.51),h);
}
void main(){
 vec2 xy=(2.*gl_FragCoord.xy-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(xy.x*uRight+xy.y*uUp));
 vec3 sky=stars(ray),origin=uPosition;
 vec3 axis=normalize(uAxis);
 float ab=dot(ray,axis),p=dot(origin,ray),q=dot(origin,axis);
 float t=(ab*q-p)/max(.0002,1.-ab*ab);
 float axial=q+t*ab;
 float distanceToBeam=length(origin+t*ray-axial*axis);
 float dist=abs(axial),width=.27+.028*dist;
 float core=exp(-distanceToBeam*distanceToBeam/(width*width));
 float halo=exp(-distanceToBeam*distanceToBeam/(width*width*9.));
 float fade=smoothstep(1.,3.,dist)*(1.-smoothstep(58.,89.,dist));
 float tracer=.82+.18*sin(dist*1.16-uClock*4.);
 vec3 aurora=mix(vec3(.69,.23,1.),vec3(.30,.85,1.0),step(0.,axial));
 if(t>0.&&uMotion>.5)sky+=aurora*(1.48*core+.44*halo)*fade*tracer*(axial>0.?1.:.55);
 if(p<0.){
   vec3 v=origin-p*ray;
   vec3 face=normalize(-origin),screenX=normalize(cross(face,vec3(0.,1.,.03)));
   vec3 screenY=cross(screenX,face);
   vec2 uv=vec2(dot(v,screenX),dot(v,screenY));
   float disk=length(uv*vec2(1.,2.8));
   float radial=length(v);
   float twist=atan(uv.y,uv.x);
   float ring=exp(-abs(disk-6.4)*.63)*smoothstep(1.9,5.5,disk);
   float texture=.65+.22*sin(7.2*disk+9.*twist-uClock*8.);
   if(uQuality>0)texture+=.12*sin(26.*disk+16.*twist-uClock*4.);
   sky+=ring*texture*vec3(.84,.34,1.05)+exp(-radial*.48)*vec3(.48,1.32,2.35);
   sky+=vec3(.86,1.52,2.1)*(1.-smoothstep(1.65,2.17,radial));
 }
 pixel=vec4(pow(1.-exp(-max(sky,0.)*1.19),vec3(.87)),1.);
}`;
export function createPulsarView(canvas){
 return orbitalView(canvas,fragment,{uniforms:['Axis','Motion','Clock'],bind(gl,u,s,c,q,budget,display){
  gl.uniform3fv(u.Axis,s.pulsar.axis);gl.uniform1f(u.Motion,display?.reducedMotion?0:1);
  gl.uniform1f(u.Clock,display?.reducedMotion?0:s.time);
 }});
}
