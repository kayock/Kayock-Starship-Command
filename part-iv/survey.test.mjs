import test from 'node:test';
import assert from 'node:assert/strict';
import {actionSurvey,createSurvey,stepSurvey,surveySitePosition,SURVEY_HOME,SURVEY_SITES} from './survey.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
const run=(s,n=16)=>{for(let i=0;i<n;i++)stepSurvey(s,{brake:true},.25);};
const place=(s,p,v=[0,0,0])=>{s.position=[...p];s.velocity=[...v];stepSurvey(s,{},.009);};
function scan(s,i){
 actionSurvey(s,'site-'+i);
 const [x,y,z]=surveySitePosition(i,s.time);
 place(s,[x,y,z+14]);
 actionSurvey(s,'beacon');
 assert(s.survey.hold>0);
 run(s);
 assert(s.survey.found.includes(i));
}
test('survey cannot record results remotely, off-bearing or at high speed',()=>{
 const s=createSurvey();
 actionSurvey(s,'beacon');assert.match(s.survey.hint,/Too far/);
 const [x,y,z]=SURVEY_SITES[0].position;
 place(s,[x,y,z-10]);actionSurvey(s,'beacon');assert.match(s.survey.hint,/Off bearing/);
 place(s,[x,y,z+10],[0,0,-10]);actionSurvey(s,'beacon');assert.match(s.survey.hint,/Too fast/);
 assert.deepEqual(s.survey.found,[]);
});
test('alignment must hold throughout capture; switching target aborts',()=>{
 const s=createSurvey(),[x,y,z]=SURVEY_SITES[0].position;
 place(s,[x,y,z+13]);actionSurvey(s,'beacon');assert(s.survey.hold);
 place(s,[x,y,z-10]);assert(!s.survey.hold);assert.match(s.survey.hint,/interrupted/);
 place(s,[x,y,z+13]);actionSurvey(s,'beacon');assert(s.survey.hold);
 actionSurvey(s,'target');assert(!s.survey.hold);assert.equal(s.survey.selected,1);
});
test('three surveys may be logged out of order and optional contact can be skipped',()=>{
 const s=createSurvey();
 actionSurvey(s,'return');assert.equal(s.phase,'survey');
 for(const i of [2,0,1])scan(s,i);
 actionSurvey(s,'dock');assert.equal(s.status,'active');
 actionSurvey(s,'return');assert.equal(s.phase,'return');
 actionSurvey(s,'dock');assert.equal(s.status,'active');
 place(s,SURVEY_HOME);actionSurvey(s,'dock');assert.equal(s.status,'won');
 assert.match(s.survey.reason,/uninvestigated/);
});
test('optional contact changes report; sector loss and retry reset on separate save slots',()=>{
 const s=createSurvey(),data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 for(const i of [1,3,0,2])scan(s,i);
 const slots=createCampaignSaveStore(storage,'survey');
 assert(slots.save(1,s));assert.equal(createCampaignSaveStore(storage,'defense').load(1),null);
 const loaded=slots.load(1);assert.deepEqual(loaded,JSON.parse(JSON.stringify(s)));
 actionSurvey(loaded,'return');place(loaded,SURVEY_HOME);actionSurvey(loaded,'dock');
 assert.match(loaded.survey.reason,/identified and logged/);assert(slots.save(2,loaded));
 s.survey.found.push(2);assert.equal(slots.save(3,s),false);
 place(s,[400,4,85]);assert.equal(s.status,'failed');actionSurvey(s,'retry');assert.deepEqual(s.survey.found,[]);
});

test('optional drone moves while fixed sites stay put',()=>{
 const s=createSurvey();
 actionSurvey(s,'site-3');
 const before=s.rescue.position;
 run(s);
 assert.notDeepEqual(s.rescue.position,before);
 assert.deepEqual(s.rescue.position,surveySitePosition(3,s.time));
 assert.deepEqual(surveySitePosition(0,s.time),SURVEY_SITES[0].position);
});
