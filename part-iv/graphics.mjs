const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const GRAPHICS=Object.freeze({
 low:Object.freeze({tier:0,scale:.60,pixels:420000,fps:30,stars:0,bodies:8}),
 medium:Object.freeze({tier:1,scale:.76,pixels:720000,fps:60,stars:1,bodies:10}),
 high:Object.freeze({tier:2,scale:.89,pixels:1100000,fps:60,stars:2,bodies:13}),
 cinematic:Object.freeze({tier:3,scale:1,pixels:1560000,fps:60,stars:3,bodies:16}),
});
export function graphicsPreset(value){
 if(Object.hasOwn(GRAPHICS,value))return GRAPHICS[value];
 if(value===0||value==='performance'||value==='potato')return GRAPHICS.low;
 if(value===2)return GRAPHICS.high;
 if(value===3||value==='ultra')return GRAPHICS.cinematic;
 return GRAPHICS.medium;
}
export function renderBudget(quality,display={}){
 const p=graphicsPreset(quality), r=Number(display.scale);
 return {...p,effectiveScale:p.scale*(Number.isFinite(r)?clamp(r,.5,1.25):1),
  fps:Math.min(p.fps,[24,30,45,60].includes(display.fps)?display.fps:p.fps),
  stars:display.particles===false?0:p.stars,lensing:display.lensing!==false};
}
export function renderSize(w,h,budget,limits=[4096,4096]){
 const a=Math.max(1,w),b=Math.max(1,h);
 const scale=Math.min(budget.effectiveScale,Math.sqrt(budget.pixels/(a*b)),limits[0]/a,limits[1]/b);
 return [Math.max(1,Math.floor(a*scale)),Math.max(1,Math.floor(b*scale))];
}
export function frameStats(ms){
 const valid=ms.filter(t=>Number.isFinite(t)&&t>0), sorted=valid.slice().sort((a,b)=>a-b);
 if(!sorted.length)return null;
 const pick=p=>sorted[Math.ceil(sorted.length*p)-1];
 return {count:valid.length,fps:1000*valid.length/valid.reduce((a,b)=>a+b,0),p50:pick(.5),p95:pick(.95)};
}
export function performanceAdvice(quality,stats,limit,hardware){
 if(!hardware)return 'Simplified renderer. Start at Low; optional WebGL effects are unavailable.';
 if(!stats||stats.count<45)return 'Not enough samples. Fly for a few seconds, then check again.';
 const names=['Low','Medium','High','Cinematic'], tier=graphicsPreset(quality).tier;
 if(stats.fps<limit*.87||stats.p95>2000/limit){
  return tier?'Try '+names[tier-1]+' or lower resolution for this scene.':'Stay on Low and try a lower resolution for this scene.';
 }
 return names[tier]+' is keeping up with your current '+limit+' FPS limit in this scene.';
}
