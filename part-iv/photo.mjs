const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const n=(v,fallback)=>Number.isFinite(v)?v:fallback;
const rad=x=>x*Math.PI/180;
const add=(a,b)=>a.map((x,i)=>x+b[i]);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,s)=>a.map(x=>x*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
export const PHOTO_DEFAULTS=Object.freeze({azimuth:28,elevation:18,distance:26,lens:52,subject:'ship'});
export function photoSettings(settings={}){
 const {azimuth,elevation,distance,lens,subject}=settings;
 return {azimuth:((n(azimuth,28)+180)%360+360)%360-180,elevation:clamp(n(elevation,18),-72,72),distance:clamp(n(distance,26),8,180),lens:clamp(n(lens,52),28,88),subject:subject==='scene'?'scene':'ship'};
}
export function photoCamera(ship,settings,scenery){
 const o=photoSettings(settings),yaw=rad(o.azimuth),pitch=rad(o.elevation),cp=Math.cos(pitch);
 const offset=add(add(mul(ship.right,Math.sin(yaw)*cp),mul(ship.forward,-Math.cos(yaw)*cp)),mul(ship.up,Math.sin(pitch)));
 const position=add(ship.position,mul(offset,o.distance));
 let aim=ship.position;
 if(o.subject==='scene'&&Array.isArray(scenery)&&scenery.length===3&&scenery.every(Number.isFinite)){
  // Keep the camera near the ship while allowing the pilot to frame a distant point of interest.
  const delta=sub(scenery,ship.position),dist=Math.hypot(...delta);
  if(dist>1e-3)aim=add(ship.position,mul(delta,Math.min(.92,(dist-1e-3)/dist)));
 }
 let forward=sub(aim,position);
 if(Math.hypot(...forward)<.1)forward=mul(offset,-1);
 forward=unit(forward);
 const side=cross(forward,ship.up);
 const right=unit(Math.hypot(...side)<.03?cross(forward,ship.right):side);
 return {position,right,up:unit(cross(right,forward)),forward,fovY:rad(o.lens)};
}
export function orbitInput(current,dx,dy){
 return photoSettings({...current,azimuth:current.azimuth-n(dx,0)*.34,elevation:current.elevation+n(dy,0)*.28});
}
