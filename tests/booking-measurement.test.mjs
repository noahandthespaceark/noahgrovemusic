import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {coreCosts} from '../quote-pricing.js';
import {onRequestGet as analyticsRead} from '../functions/api/ai/analytics.js';

for(const mode of ['accepted','rejected','tracking-throws'])test(`quote measurement: ${mode}`,async()=>{
 const nodes=new Map(),events=[],calls=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',style:{},dataset:{},disabled:false,classList:{contains(){return false},toggle(){},remove(){},add(){}},addEventListener(type,handler){this[type]=handler},setAttribute(){},getAttribute(){},removeAttribute(){},replaceChildren(){},focus(){},checkValidity(){return true}});return nodes.get(id)};
 const context={document:{getElementById:node,querySelector:s=>({value:s.includes('hours')?'2':'1'}),querySelectorAll:()=>[]},window:{NoahStats:{track(type,data){if(mode==='tracking-throws')throw Error('Blocked analytics');events.push({type,data})}}},crypto,Intl,Number,String,JSON,AbortController,AbortSignal,setTimeout,clearTimeout,coreCosts,
  fetch:async(url,options)=>{calls.push(url);if(url.includes('send-quote'))return mode==='rejected'?Response.json({ok:false,error:'Delivery not confirmed'},{status:502}):Response.json({ok:true,reference:'NQ-TEST',customerConfirmation:true});return Response.json({ok:true,...coreCosts(),travel:0,total:550,canEmail:true,travelStatus:'ready',travelMeta:'Local fixture'});}};
 vm.createContext(context);vm.runInContext(readFileSync('quote-calculator.js','utf8').replace(/^import .*;\n/,''),context);
 await new Promise(r=>setImmediate(r));
 node('fullName').value='Private Name';node('email').value='private@example.test';node('phone').value='5550101111';
 await node('bookNowBtn').click();
 if(mode==='accepted'){
  assert.equal(events.length,1);assert.equal(events[0].type,'booking_quote_accepted');assert.equal(JSON.stringify(events[0].data),JSON.stringify({objectType:'booking'}));
  assert.doesNotMatch(JSON.stringify(events),/Private Name|private@example|5550101111/);
  await node('bookNowBtn').click();assert.equal(events.length,1);assert.equal(calls.filter(x=>x.includes('send-quote')).length,1);
 }else assert.equal(events.length,0);
 if(mode==='tracking-throws')assert.match(node('bookingHint').textContent,/accepted for email delivery/);
 if(mode==='rejected')assert.match(node('calcError').textContent,/Delivery not confirmed/);
});

test('private aggregate analytics counts booking interest without exposing visitor records',async t=>{
 const raw=new DatabaseSync(':memory:');t.after(()=>raw.close());
 const db={prepare(sql){const stmt=raw.prepare(sql);let values=[];return{bind(...v){values=v;return this},async run(){return stmt.run(...values)},async first(){return stmt.get(...values)},async all(){return {results:stmt.all(...values)}}}}};
 const request=new Request('https://www.noahgrove.com/api/ai/analytics?days=30',{headers:{authorization:'Bearer test-only'}}),env={ANALYTICS_DB:db,NOAHGROVEMUSIC_AI_TOKEN:'test-only'};
 await analyticsRead({request,env});
 for(const [i,type]of ['booking_estimate_opened','booking_estimate_opened','booking_contact_click','booking_quote_accepted'].entries())raw.prepare("INSERT INTO analytics_events(id,created_at,event_type,visitor_id,session_id,meta) VALUES(?,datetime('now'),?,'private-visitor','private-session','private-data')").run(String(i),type);
 const result=await(await analyticsRead({request,env})).json();assert.equal(result.summary.booking_estimate_opens,2);assert.equal(result.summary.booking_contact_clicks,1);assert.equal(result.summary.booking_quote_requests,1);assert.doesNotMatch(JSON.stringify(result),/private-visitor|private-session|private-data/);
 const denied=await analyticsRead({request:new Request('https://www.noahgrove.com/api/ai/analytics'),env});assert.equal(denied.status,401);
});
