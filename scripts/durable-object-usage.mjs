// Read-only cost attribution. Analytics permission/retention can vary by account.
const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
const now=new Date(),end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)),start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));
const date=d=>d.toISOString().slice(0,10);
try {
 const ns=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/durable_objects/namespaces`,{headers});
 const namespaces=(await ns.json()).result||[];
 const query=`{viewer{accounts(filter:{accountTag:"${account}"}){durableObjectsPeriodicGroups(limit:1000,filter:{date_geq:"${date(start)}",date_lt:"${date(end)}"}){dimensions{namespaceId}sum{duration}}}}}`;
 const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers,body:JSON.stringify({query})});
 const data=await response.json();
 if(data.errors?.length){console.log('Durable Object analytics unavailable:',data.errors.map(e=>e.message).join('; '));}
 else {
 const groups=data.data?.viewer?.accounts?.[0]?.durableObjectsPeriodicGroups||[];
 console.log(`Durable Object duration ${date(start)} through ${date(end)} (GB-seconds; analytics, not invoice):`);
 for(const group of groups){const namespace=namespaces.find(n=>n.id===group.dimensions.namespaceId);console.log(JSON.stringify({namespace:namespace?.name||group.dimensions.namespaceId,script:namespace?.script,gbSeconds:group.sum.duration}));}
 }
} catch { console.log('Durable Object cost attribution could not be retrieved. No account settings changed.'); }
