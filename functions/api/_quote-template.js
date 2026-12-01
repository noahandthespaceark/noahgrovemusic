// Shared facts keep the owner's notification and customer's copy consistent.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const money=value=>value===null?'Pending confirmation':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(value||0));
const provided=value=>value||'Not provided';
export function buildQuoteEmail(data,audience='customer') {
  const owner=audience==='owner';
  const title=owner?'New quote request':'Your quote request';
  const totalLabel=data.total===null?'Subtotal (travel not included)':'Estimated total';
  const total=money(data.total??data.subtotal);
  const intro=owner?'A new website inquiry is ready for your review. Reply to this email to contact the customer.':`Hi ${data.fullName}, thanks for your interest in having me play for your event! Your request has been received. Here is a copy of your details and estimate to keep for reference. I will follow up about availability and the details.`;
  const sections=[
    ['Event details',[
      ['Date',provided(data.eventDateFormatted)],['Start time',provided(data.startTimeFormatted)],
      ['Live music',`${data.hours} ${Number(data.hours)===1?'hour':'hours'}`],
      ['Venue',provided(data.venueName)],['Address',provided(data.destination)],
      ['New songs to learn',String(data.songCount??0)],['Separate setup locations',String(data.setups??1)]
    ]],
    [owner?'Customer contact':'Your contact details',[
      ['Name',provided(data.fullName)],['Email',provided(data.email)],['Phone',provided(data.phone)]
    ]],
    ['Estimate breakdown (USD)',[
      ['Performance',money(data.performance)],['New songs',money(data.songs)],
      ['Additional setups',money(data.setupsCost)],['Travel',money(data.travel)],
      [totalLabel,total]
    ]]
  ];
  const terms='This is an estimate, not a confirmed booking or reservation. Availability and final pricing must be confirmed with Noah. Final pricing may depend on load-in, parking, overtime, and special requests.';
  const rates='First new song is free; additional songs are $25 each. One setup is included; each additional setup is $100.';
  const footer=owner?'Reply to this email to follow up with the customer.':`Questions or corrections? Reply to this email or contact ${data.bookingEmail||'noah@noahgrove.com'}. Thank you!`;
  const row=([label,value])=>`<tr><td style="width:35%;padding:11px 12px;border-bottom:1px solid #e4e8ec;vertical-align:top;color:#52616e;font-size:14px;overflow-wrap:anywhere;">${esc(label)}</td><td style="padding:11px 12px;border-bottom:1px solid #e4e8ec;vertical-align:top;font-size:14px;font-weight:600;overflow-wrap:anywhere;word-break:break-word;">${esc(value)}</td></tr>`;
  const html=`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${title}</title></head><body style="margin:0;background:#f0f3f5;color:#192b36;font-family:Arial,sans-serif;line-height:1.55;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:16px 8px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #dce3e8;"><tr><td style="padding:24px 20px;background:#152e3c;color:#fff;"><p style="margin:0 0 8px;font-size:13px;letter-spacing:1px;">NOAH GROVE MUSIC</p><h1 style="margin:0;font-size:27px;line-height:1.2;">${title}</h1><p style="margin:10px 0 0;font-size:13px;">Reference: ${esc(data.reference)}</p></td></tr><tr><td style="padding:20px;"><p style="margin:0 0 20px;">${esc(intro)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf6f7;border-left:4px solid #27818a;"><tr><td style="padding:16px;"><p style="margin:0;font-size:14px;">${esc(totalLabel)}</p><p style="margin:3px 0;font-size:34px;font-weight:700;">${total} <span style="font-size:13px;">USD</span></p><p style="margin:6px 0 0;font-size:13px;">${esc(data.travelMeta||'Travel pending confirmation.')}</p></td></tr></table>${sections.map(([heading,rows])=>`<h2 style="font-size:18px;margin:24px 0 8px;">${heading}</h2><table aria-label="${heading}" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;border-collapse:collapse;">${rows.map(row).join('')}</table>`).join('')}${data.notes?`<h2 style="font-size:18px;margin:24px 0 8px;">Additional event details</h2><div style="padding:14px;background:#f4f6f8;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;">${esc(data.notes)}</div>`:''}<p style="font-size:12px;color:#52616e;margin-top:20px;">${rates}</p><p style="font-size:13px;color:#52616e;">${terms}</p><p style="margin:24px 0 0;">${esc(footer)}</p></td></tr></table></td></tr></table></body></html>`;
  const text=[title.toUpperCase(),`Reference: ${data.reference}`,'',intro,'',`${totalLabel}: ${total} USD`,data.travelMeta||'Travel pending confirmation.',...sections.flatMap(([heading,rows])=>['',heading.toUpperCase(),...rows.map(([label,value])=>`${label}: ${value}`)]),...(data.notes?['','ADDITIONAL EVENT DETAILS',data.notes]:[]),'',rates,'',terms,'',footer].join('\n');
  return {html,text};
}
