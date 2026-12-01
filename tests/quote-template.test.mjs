import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQuoteEmail} from '../functions/api/_quote-template.js';
import {coreCosts} from '../quote-pricing.js';
test('all five requested prices are authoritative',()=>{
  for(const [hours,price] of [[1,400],[2,550],[3,700],[4,900],[5,1100]]) assert.equal(coreCosts({hours}).performance,price);
});
test('owner and customer copies preserve all submitted details and pending travel',()=>{
  const data={...coreCosts({hours:3,songCount:2,setups:3}),fullName:'Test Person',email:'person@example.test',phone:'5550100123',reference:'NQ-PREVIEW',eventDateFormatted:'Sunday, December 20, 2026',startTimeFormatted:'5:00 PM (venue local time)',venueName:'Garden <Hall>',destination:'123 Example Street',hours:3,songCount:2,setups:3,travel:null,total:null,travelMeta:'Travel pending confirmation.',notes:'Ceremony outdoors.\nReception indoors.',bookingEmail:'noah@noahgrove.com'};
  for(const audience of ['owner','customer']){
    const {html,text}=buildQuoteEmail(data,audience);
    for(const fact of [data.email,data.phone,data.reference,data.eventDateFormatted,data.startTimeFormatted,data.destination,'$925','3 hours']){assert(html.includes(fact));assert(text.includes(fact));}
    assert(html.includes('Garden &lt;Hall&gt;'));assert(!html.includes('Garden <Hall>'));assert(text.includes(data.notes));
    assert(text.includes('not a confirmed booking'));assert(text.includes('Travel: Pending confirmation'));
    assert(!html.includes('\u2014'));assert(!text.includes('\u2014'));
  }
  assert(buildQuoteEmail({...data,travel:40,total:965},'customer').text.includes('Estimated total: $965 USD'));
});
