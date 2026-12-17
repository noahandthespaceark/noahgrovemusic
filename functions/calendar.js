const DEFAULT_TIMEBRAIN_GIGS_URL = "https://timebrain.pages.dev/api/public/gigs";

function hasExplicitPrivacy(event = {}) {
  const visibility = String(event.visibility || event.access || "").trim().toLowerCase();
  if (typeof event.private === "boolean") return event.private;
  if (typeof event.isPrivate === "boolean") return event.isPrivate;
  if (typeof event.isPublic === "boolean") return !event.isPublic;
  if (typeof event.public === "boolean") return !event.public;
  if (visibility === "private") return true;
  if (visibility === "public") return false;
  return false;
}

function isPrivateEvent(event = {}) {
  const title = String(event.title || "");
  const id = String(event.id || event.uid || "");
  return hasExplicitPrivacy(event)
    || /\bprivate\b/i.test(title)
    || /^(unified_|integration_gig_)/i.test(id);
}

function sanitizePrivateLocation(location = "") {
  const raw = String(location || "")
    .replace(/\r?\n/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return "";

  const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  const statePattern = /^(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NV|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)(?:\s+\d{5}(?:-\d{4})?)?$/i;

  for (let index = parts.length - 1; index >= 1; index -= 1) {
    const state = parts[index].replace(/\s+\d{5}(?:-\d{4})?$/, "").trim();
    if (statePattern.test(parts[index]) || statePattern.test(state)) {
      const cityPart = parts[index - 1].trim();
      const inMatch = cityPart.match(/\bin\s+([A-Za-z][A-Za-z .'-]+)$/i);
      const city = (inMatch ? inMatch[1] : cityPart).trim();
      if (city && !/^\d+\s/.test(city)) return city + ", " + state;
    }
  }

  return "";
}

function cleanEvent(event = {}) {
  const privateEvent = isPrivateEvent(event);
  return {
    uid: String(event.uid || event.id || ""),
    occurrence_id: String(event.occurrence_id || event.uid || event.id || ""),
    title: String(event.title || "Noah Grove Music"),
    location: privateEvent ? sanitizePrivateLocation(event.location) : String(event.location || ""),
    start: String(event.start || ""),
    end: String(event.end || event.start || ""),
    allDay: Boolean(event.allDay),
    recurring: Boolean(event.recurring),
    private: privateEvent,
    public: !privateEvent,
    source: "timebrain",
    category: "Gigs"
  };
}

function normalizedText(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function bookingTitle(event) {
  return normalizedText(String(event.title || '').replace(/^.+?\s+@\s+/, '').replace(/\bprivate\b/gi, ''));
}

function localDay(event) {
  const start = new Date(event.start);
  return Number.isFinite(+start)
    ? new Intl.DateTimeFormat('en-CA', { timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit' }).format(start)
    : '';
}

function isImportedBooking(event) {
  return /^(?:timebrain-)?integration_gig_/i.test(String(event.id || event.uid || ''));
}

export function collapseImportedPlaceholders(events) {
  const removed = new Set(), privateMatches = new Set();
  events.forEach((placeholder, index) => {
    // Older booking imports used an artificial morning time for an all-day event.
    // Match only a single timed counterpart, with the same title, venue and local day.
    if (!placeholder.allDay || !isImportedBooking(placeholder)) return;
    const title = bookingTitle(placeholder), venue = normalizedText(placeholder.location), day = localDay(placeholder);
    if (title.split(' ').length < 2 || !venue || !day) return;
    const matches = events.map((event, i) => ({ event, i })).filter(({event}) =>
      !event.allDay && !isImportedBooking(event) && bookingTitle(event) === title
      && normalizedText(event.location) === venue && localDay(event) === day);
    if (matches.length !== 1) return;
    removed.add(index);
    if (isPrivateEvent(placeholder)) privateMatches.add(matches[0].i);
  });
  return events.flatMap((event, index) => removed.has(index) ? []
    : [privateMatches.has(index) ? { ...event, private:true, public:false } : event]);
}

export async function onRequestGet(context) {
  const gigsUrl = String(context.env?.TIMEBRAIN_GIGS_URL || DEFAULT_TIMEBRAIN_GIGS_URL).trim();

  try {
    const response = await fetch(gigsUrl, {
      headers: {
        "Accept": "application/json",
        "Cache-Control": "no-cache",
        "User-Agent": "NoahGroveMusic-TimeBrain/1.0"
      }
    });

    if (!response.ok) {
      return Response.json(
        { events: [], source: "timebrain", error: "TimeBrain gigs feed unavailable" },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const data = await response.json();
    if (data?.ok === false || data?.source !== "timebrain" || !Array.isArray(data?.events)) {
      throw new Error("Invalid TimeBrain gigs feed");
    }
    const events = collapseImportedPlaceholders(data.events)
      .map(cleanEvent)
      .filter((event) => event.start && !Number.isNaN(new Date(event.start).getTime()))
      .filter((event) => new Date(event.end || event.start).getTime() >= Date.now())
      .sort((a, b) => new Date(a.start) - new Date(b.start));

    return Response.json(
      {
        events,
        source: "timebrain",
        category: "Gigs",
        generatedAt: data?.generatedAt || new Date().toISOString()
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return Response.json(
      { events: [], source: "timebrain", error: "TimeBrain gigs feed unavailable" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
