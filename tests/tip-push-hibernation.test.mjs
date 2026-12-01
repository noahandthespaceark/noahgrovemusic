import test from 'node:test';
import assert from 'node:assert/strict';
import {TipPushRoom} from '../tip-push-worker/src/index.js';
test('broadcast restores runtime-managed sockets after object reconstruction',async()=>{
  const messages=[],sockets=[{send:m=>messages.push(JSON.parse(m)),close(){}}];
  const state={getWebSockets:()=>sockets};
  // A fresh constructor has no application-maintained socket registry.
  const room=new TipPushRoom(state,{TIP_LISTENER_SECRET:'test'});
  const response=await room.fetch(new Request('https://local/publish',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({event:{id:'tip-1',amount:20}})}));
  assert.equal((await response.json()).sent,1);assert.equal(messages[0].event.id,'tip-1');
  room.webSocketMessage(sockets[0],'ping');assert.equal(messages[1].type,'pong');
  const denied=await room.fetch(new Request('https://local/publish',{method:'POST',body:'{}'}));assert.equal(denied.status,401);
});
