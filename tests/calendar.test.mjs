import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../functions/calendar.js', import.meta.url), 'utf8');
const { onRequestGet } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('new gigs are included, expired events removed, and dates sorted', async () => {
  const originalFetch = globalThis.fetch;
  let events = [
    { uid: 'later', title: 'Later gig', start: '2099-10-01T18:00:00Z' },
    { uid: 'expired', start: '2000-01-01T18:00:00Z' },
    { uid: 'invalid', start: 'invalid' },
    { uid: 'earlier', title: 'New gig', start: '2099-09-01T18:00:00Z' },
  ];
  globalThis.fetch = async url => {
    assert.equal(url, 'https://timebrain.pages.dev/api/public/gigs');
    return Response.json({ ok: true, source: 'timebrain', events });
  };
  try {
    const response = await onRequestGet({ env: {} });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await response.json()).events.map(e => e.uid), ['earlier', 'later']);
    events.push({ uid: 'just-added', start: '2099-09-02T18:00:00Z' });
    assert.deepEqual((await (await onRequestGet({ env: {} })).json()).events.map(e => e.uid), ['earlier', 'just-added', 'later']);
  } finally { globalThis.fetch = originalFetch; }
});

test('an old or failed source cannot silently look like a successful empty calendar', async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const body of [{ events: [] }, { source: 'timebrain', ok: false, events: [] }]) {
      globalThis.fetch = async () => Response.json(body);
      const response = await onRequestGet({ env: {} });
      assert.equal(response.status, 500);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    globalThis.fetch = async () => new Response('unavailable', { status: 503 });
    assert.equal((await onRequestGet({ env: {} })).status, 502);
  } finally { globalThis.fetch = originalFetch; }
});

const {collapseImportedPlaceholders} = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const venue='Community Building, 4800 Park Cir, North Charleston, SC 29405';
const placeholder={id:'integration_gig_legacy-booking',uid:'timebrain-integration_gig_legacy-booking',title:'Corporate Christmas Party',location:venue,start:'2099-12-11T12:00:00Z',end:'2099-12-11T13:00:00Z',allDay:true,private:true};
const timed={id:'google-event',uid:'timebrain-google-event',title:'Artist @ Private Corporate Christmas Party',location:venue,start:'2099-12-11T23:00:00Z',end:'2099-12-12T02:00:00Z',allDay:false};
test('old all-day booking and timed calendar import produce one private listing at the real time',async()=>{
 const input=[placeholder,timed],snapshot=JSON.stringify(input),original=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({ok:true,source:'timebrain',events:input});
  const events=(await (await onRequestGet({env:{}})).json()).events;
  assert.equal(events.length,1);assert.equal(events[0].uid,timed.uid);
  assert.equal(events[0].start,timed.start);assert.equal(events[0].end,timed.end);assert.equal(events[0].allDay,false);
  assert.equal(events[0].private,true);assert.equal(events[0].public,false);
  assert.equal(events[0].location,'North Charleston, SC');
  assert.equal(JSON.stringify(input),snapshot);
 }finally{globalThis.fetch=original;}
});
test('different venues, dates, titles, real all-day events and ambiguous multiple sets remain distinct',()=>{
 for(const other of [
  {...timed,location:'Other venue'}, {...timed,start:'2099-12-12T23:00:00Z'},
  {...timed,title:'Different Corporate Party'}, {...timed,allDay:true}
 ])assert.equal(collapseImportedPlaceholders([placeholder,other]).length,2);
 assert.equal(collapseImportedPlaceholders([{...placeholder,id:'native-all-day'},timed]).length,2);
 assert.equal(collapseImportedPlaceholders([placeholder,timed,{...timed,id:'second-set',start:'2099-12-11T19:00:00Z'}]).length,3);
 // UTC crosses into a second day, but both are the same local date in Charleston.
 assert.equal(collapseImportedPlaceholders([placeholder,{...timed,start:'2099-12-12T01:00:00Z'}]).length,1);
 // Both timed performances remain visible, including two on the same day.
 assert.equal(collapseImportedPlaceholders([timed,{...timed,id:'second-set'}]).length,2);
});
