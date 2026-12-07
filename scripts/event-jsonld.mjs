const ORIGIN = 'https://mauiyouthsports.com';
const EVENT_STATUS = {
  EventScheduled: 'https://schema.org/EventScheduled',
  EventCancelled: 'https://schema.org/EventCancelled',
  EventCanceled: 'https://schema.org/EventCancelled',
  EventPostponed: 'https://schema.org/EventPostponed',
  EventRescheduled: 'https://schema.org/EventRescheduled',
  EventMovedOnline: 'https://schema.org/EventMovedOnline'
};
const ATTENDANCE = {
  Offline: 'https://schema.org/OfflineEventAttendanceMode',
  Online: 'https://schema.org/OnlineEventAttendanceMode',
  Mixed: 'https://schema.org/MixedEventAttendanceMode'
};
const PERFORMER_TYPES = new Set(['Person', 'PerformingGroup', 'Organization', 'SportsTeam', 'MusicGroup']);

function absoluteUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return ORIGIN + trimmed;
  return '';
}

function dateTime(date, time, label) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  if (time == null || time === '') return date;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Invalid ${label} time for event JSON-LD: ${time}`);
  return `${date}T${time}:00-10:00`;
}

function postalAddress(address) {
  if (!address || typeof address !== 'object' || Array.isArray(address)) return null;
  const out = { '@type': 'PostalAddress' };
  for (const key of ['streetAddress', 'addressLocality', 'addressRegion', 'postalCode', 'addressCountry']) {
    if (typeof address[key] === 'string' && address[key].trim()) out[key] = address[key].trim();
  }
  return Object.keys(out).length > 1 ? out : null;
}

function placeFor(event) {
  const place = { '@type': 'Place' };
  if (typeof event.placeName === 'string' && event.placeName.trim()) place.name = event.placeName.trim();
  const address = postalAddress(event.address);
  if (address) place.address = address;
  return place.name || place.address ? place : null;
}

function organizersFor(list) {
  if (!Array.isArray(list)) return undefined;
  const organizers = [];
  for (const item of list) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    const organizer = { '@type': 'Organization', name: item.name.trim() };
    const url = absoluteUrl(item.url);
    if (url) organizer.url = url;
    organizers.push(organizer);
  }
  return organizers.length ? organizers : undefined;
}

function imagesFor(event) {
  const raw = Array.isArray(event.image) ? event.image.slice() : [event.image];
  raw.push(event.imageFallback);
  const images = [];
  for (const value of raw) {
    const url = absoluteUrl(value);
    if (url && !images.includes(url)) images.push(url);
  }
  return images.length ? images : undefined;
}

function offersFor(event) {
  let price;
  if (typeof event.price === 'number' && Number.isFinite(event.price)) price = event.price;
  else if (event.isFree === true) price = 0;
  else return undefined;
  const currency = typeof event.priceCurrency === 'string' ? event.priceCurrency.trim() : '';
  if (!currency) return undefined;
  const offer = { '@type': 'Offer', price: String(price), priceCurrency: currency };
  const url = absoluteUrl(event.offerUrl);
  if (url) offer.url = url;
  if (typeof event.offerValidFrom === 'string' && event.offerValidFrom.trim()) offer.validFrom = event.offerValidFrom.trim();
  return offer;
}

function performerFor(value) {
  if (value == null || value === false) return undefined;
  const list = Array.isArray(value) ? value : [value];
  const performers = [];
  for (const item of list) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || !PERFORMER_TYPES.has(item.type)) continue;
    const performer = { '@type': item.type, name: item.name.trim() };
    const url = absoluteUrl(item.url);
    if (url) performer.url = url;
    performers.push(performer);
  }
  if (!performers.length) return undefined;
  return performers.length === 1 ? performers[0] : performers;
}

function eventPageUrl(event) {
  const path = typeof event.url === 'string' ? event.url.trim() : '';
  if (path.startsWith('/events/')) return ORIGIN + (path.endsWith('/') ? path : `${path}/`);
  if (typeof event.slug === 'string' && /^[a-z0-9-]+$/i.test(event.slug)) return `${ORIGIN}/events/${event.slug}/`;
  return '';
}

export function buildEventJsonLd(event) {
  if (!event || event.eventSchema !== true) return null;
  const name = typeof event.title === 'string' ? event.title.trim() : '';
  const startDate = dateTime(event.start, event.startTime, 'start');
  const location = placeFor(event);
  if (!name || !startDate || !location) {
    throw new Error(`Event ${event.slug || name || '(unnamed)'} opted into JSON-LD but is missing name, startDate, or location`);
  }
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name,
    startDate
  };
  const endDate = dateTime(event.end, event.endTime, 'end');
  if (endDate) data.endDate = endDate;
  const attendance = ATTENDANCE[event.attendanceMode];
  if (attendance) data.eventAttendanceMode = attendance;
  const status = EVENT_STATUS[event.eventStatus] || (Object.values(EVENT_STATUS).includes(event.eventStatus) ? event.eventStatus : '');
  if (status) data.eventStatus = status;
  data.location = location;
  const image = imagesFor(event);
  if (image) data.image = image;
  if (typeof event.details === 'string' && event.details.trim()) data.description = event.details.trim();
  const url = eventPageUrl(event);
  if (url) data.url = url;
  const organizer = organizersFor(event.organizers);
  if (organizer) data.organizer = organizer;
  const performer = performerFor(event.performer);
  if (performer) data.performer = performer;
  const offers = offersFor(event);
  if (offers) data.offers = offers;
  return data;
}

function scriptTag(data) {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

function canonical(url) {
  return String(url || '').replace(/\/+$/, '');
}

export function upsertEventJsonLd(html, schemas) {
  const list = (schemas || []).filter(Boolean);
  if (!html || !list.length) return html;
  const byUrl = new Map(list.map((schema) => [canonical(schema.url), schema]));
  const seen = new Set();
  const next = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (whole, json) => {
    try {
      const parsed = JSON.parse(json);
      if (parsed['@type'] !== 'Event') return whole;
      const schema = byUrl.get(canonical(parsed.url));
      if (!schema) return whole;
      seen.add(canonical(schema.url));
      return scriptTag(schema);
    } catch {
      return whole;
    }
  });
  const missing = list.filter((schema) => !seen.has(canonical(schema.url)));
  if (!missing.length) return next;
  if (!next.includes('</head>')) throw new Error('Cannot add Event JSON-LD without </head>');
  return next.replace('</head>', missing.map(scriptTag).join('') + '</head>');
}
