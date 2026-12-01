import {estimate,sameSite,text,limited} from './_quote.js';
import {quoteMailConfig,sendQuoteMail,validEmail} from './_quote-mail.js';
import {buildQuoteEmail} from './_quote-template.js';
import {captureQuoteLead} from './_quote-leads.js';
export async function onRequestPost(context) {
  try {
    const { request, env } = context;

    if(!sameSite(request))return json({ok:false,error:'Use the quote form on this website.'},403);
    if(limited(request,'send',5))return json({ok:false,error:'Too many requests. Please wait a minute.'},429);
    const raw=await request.text();
    if(raw.length>16000)return json({ok:false,error:'Request too large.'},413);
    let input;try{input=JSON.parse(raw);}catch{return json({ok:false,error:'Invalid request.'},400);}
    if(!input||typeof input!=='object'||Array.isArray(input))return json({ok:false,error:'Invalid request.'},400);
    const body={};
    for(const field of ['fullName','email','phone','venueName','destination','eventDate','startTime','submissionId'])body[field]=text(input[field],field==='destination'?300:200);
    body.notes=text(input.notes,5000);body.eventDetails=body.notes;
    body.hours=input.hours??2;body.songCount=input.songCount??0;body.setups=input.setups??1;
    body.bookingEmail='noah@noahgrove.com';
    body.eventDateFormatted=body.eventDate||'Not provided';body.startTimeFormatted=body.startTime||'Not provided';
    if(/[\r\n\x00-\x1f\x7f]/.test(body.fullName+body.venueName+body.eventDate+body.startTime)||
      (body.eventDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(body.eventDate)||!Number.isFinite(Date.parse(body.eventDate))||new Date(body.eventDate).toISOString().slice(0,10)!==body.eventDate))||
      (body.startTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.startTime)))return json({ok:false,error:'Please check the event date, time, and contact details.'},400);
    if(body.eventDate)body.eventDateFormatted=new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeZone:'UTC'}).format(new Date(body.eventDate));
    if(body.startTime){const [hours,minutes]=body.startTime.split(':');body.startTimeFormatted=`${Number(hours)%12||12}:${minutes} ${Number(hours)<12?'AM':'PM'} (venue local time)`;}
    // Stable per-submission email keys support safe provider retries without accepting browser totals.
    const identity=JSON.stringify([body.submissionId,body.fullName,body.email,body.phone,body.venueName,body.destination,body.eventDate,body.startTime,body.hours,body.songCount,body.setups,body.notes]);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity)))).map(b=>b.toString(16).padStart(2,'0')).join('');
    body.reference='NQ-'+digest.slice(0,12).toUpperCase();

    const required = ["fullName", "email", "phone"];
    for (const field of required) {
      if (!String(body[field] || "").trim()) {
        return json(
          { ok: false, error: `Missing required field: ${field}` },
          400
        );
      }
    }

    if (!validEmail(body.email)) {
      return json({ ok: false, error: "Invalid customer email address." }, 400);
    }

    const mail=quoteMailConfig(env);
    if(!mail.ready)return json({ok:false,code:'email_not_configured',error:'Online quote email is temporarily unavailable. Please email noah@noahgrove.com with your event details.'},503);

    let pricing;try{pricing=await estimate(body,env);}catch{return json({ok:false,error:'Choose valid event details.'},400);}
    Object.assign(body,pricing);

    const adminSubject = `New Quote Request${
      body.venueName ? ` · ${body.venueName}` : ""
    }${body.eventDate ? ` · ${body.eventDate}` : ""}`;

    const customerSubject = "Your Noah Grove Music quote request";

    const adminHtml = buildQuoteEmail(body,'owner').html;
    const customerHtml = buildQuoteEmail(body,'customer').html;

    const adminText = buildQuoteEmail(body,'owner').text;
    const customerText = buildQuoteEmail(body,'customer').text;

    // Email to Noah
    const adminRes = await sendQuoteMail(mail,{
        from: mail.from,
        to: [mail.to],
        reply_to: body.email,
        subject: adminSubject,
        html: adminHtml,
        text: adminText
      },'quote-admin-'+digest);

    if (!adminRes.accepted) {
      return json(
        {
          ok: false,
          reference:body.reference,code:adminRes.code,emailOutcome:adminRes.outcome,
          error: "Could not confirm delivery to Noah. Please contact noah@noahgrove.com before resubmitting."
        },
        502
      );
    }

    // Confirmation email to customer
    const customerRes = await sendQuoteMail(mail,{
        from: mail.from,
        to: [body.email],
        reply_to: mail.replyTo,
        subject: customerSubject,
        html: customerHtml,
        text: customerText
      },'quote-customer-'+digest);

    const gigDashboardResult = await addToGigDashboardPossibleClients(body, env);

    return json({
      ok: true,
      reference:body.reference,
      ownerEmailAccepted:true,
      customerConfirmation:customerRes.accepted,
      customerEmailOutcome:customerRes.outcome,
      customerEmailCode:customerRes.code,
      estimate:pricing,
      gigDashboard: gigDashboardResult
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "Could not confirm delivery. Please contact noah@noahgrove.com before resubmitting."
      },
      500
    );
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

async function addToGigDashboardPossibleClients(data, env) {
  const possibleClient = {
    estimateId:data.reference,
    source: "NoahGrove.com estimate popup",
    status: "possible",
    name: data.fullName || "",
    email: data.email || "",
    phone: data.phone || "",
    eventDate: data.eventDate || "",
    eventDateFormatted: data.eventDateFormatted || "",
    startTime: data.startTime || "",
    startTimeFormatted: data.startTimeFormatted || "",
    venueName: data.venueName || "",
    venueAddress: data.destination || "",
    eventDetails: data.eventDetails || data.notes || "",
    liveMusicHours: Number(data.hours || 0),
    newSongsRequested: Number(data.songCount || 0),
    setupLocations: Number(data.setups || 1),
    estimate: {
      performance: Number(data.performance || 0),
      newSongs: Number(data.songs || 0),
      additionalSetups: Number(data.setupsCost || 0),
      travel: data.travel,
      total: data.total,
      travelMeta: data.travelMeta || "",
      travelStatus:data.travelStatus,subtotal:data.subtotal
    },
    notes: data.notes || "",
    submittedAt: new Date().toISOString()
  };

  return captureQuoteLead(possibleClient,env);
}
