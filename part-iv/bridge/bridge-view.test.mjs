import test from 'node:test';
import assert from 'node:assert/strict';
import {createBridgeView} from '../bridge-view.mjs';

function recording(width=840,height=530){
  let path=[];
  const events={paths:[],labels:[],strokes:[],clears:0};
  const ctx={
    createLinearGradient(){return {addColorStop(){}};},
    clearRect(){events.clears++;}, beginPath(){path=[];},
    closePath(){},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
    fill(){events.paths.push(path);},stroke(){events.strokes.push([this.strokeStyle,this.lineWidth]);},
    fillText(text){events.labels.push(text);}
  };
  const canvas={width:1,height:1,getContext:()=>ctx,getBoundingClientRect:()=>({width,height})};
  return {canvas,events};
}
const state={speed:4.2,rescue:{distance:16.1},shields:74,power:'engines'};
test('bridge consoles expose live readings and emphasize the appropriate station',()=>{
  const {canvas,events}=recording();
  const v=createBridgeView(canvas);
  v.draw({state,view:'bridge',station:'engineering',quality:'low'});
  for(const text of ['HELM','4.2','SCIENCE','POD TRACK','16.1','ENGINEERING','ENGINES','SHIELDS 74%']){
    assert(events.labels.includes(text),text);
  }
  const emphasis=events.strokes.filter(([,width])=>width===1.5).map(([color])=>color);
  assert.deepEqual(emphasis,['#ffbb79']);
  v.draw({state:{...state,science:{scanLabel:'Anomaly found'}},view:'bridge',station:'science'});
  assert(events.labels.includes('ANOMALY FOUND'));
});
test('bridge framing is absent in other views and leaves the central tactical window clear',()=>{
  const {canvas,events}=recording(),v=createBridgeView(canvas);
  v.draw({state,view:'chase'});
  assert.deepEqual(events,{paths:[],labels:[],strokes:[],clears:1});
  v.draw({state,view:'bridge'});
  assert(events.paths.length>9);
  const intersectsMiddle=events.paths.some(poly=>{
    const xs=poly.map(p=>p[0]/canvas.width),ys=poly.map(p=>p[1]/canvas.height);
    return Math.min(...xs)<.53&&Math.max(...xs)>.47&&Math.min(...ys)<.53&&Math.max(...ys)>.47;
  });
  assert.equal(intersectsMiddle,false);
  v.dispose();
  assert.equal(events.clears,3);
});
test('narrow window renders safely without touching the reticle',()=>{
  const {canvas,events}=recording(320,360);
  createBridgeView(canvas).draw({view:'bridge',quality:'low',state:{}});
  assert(events.paths.flat(2).every(Number.isFinite));
  assert(events.paths.length>8);
});
