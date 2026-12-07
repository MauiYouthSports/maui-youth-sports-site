import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildEventJsonLd, upsertEventJsonLd } from '../scripts/event-jsonld.mjs';

const ORIGIN = 'https://mauiyouthsports.com';

function jam(overrides = {}) {
  return {
    slug: 'pukalani-skate-jam-2026-11-28',
    title: 'Pukalani Skate Jam',
    sports: ['skateboarding'],
    start: '2026-11-28',
    end: '2026-11-28',
    startTime: '14:45',
    endTime: '18:00',
    details: 'Community skate jam with a beginner lesson, skill-level contests, Best Trick, food, games and prizes. Helmets are required.',
    url: '/events/pukalani-skate-jam-2026-11-28/',
    eventSchema: true,
    organizers: [
      { name: 'One Love Skate', url: 'https://www.oneloveskate.org/lifegroups' },
      { name: 'County of Maui Department of Parks and Recreation', url: 'https://www.mauicounty.gov/parks' }
    ],
    image: '/assets/events/pukalani-skate-jam-2026-11-28.webp',
    imageFallback: '/assets/hero/sports/skateboarding-hero.webp',
    placeName: 'Upcountry (Pukalani) Skate Park',
    address: {
      streetAddress: '91 Pukalani St.',
      addressLocality: 'Pukalani',
      addressRegion: 'HI',
      addressCountry: 'US'
    },
    isFree: true,
    price: 0,
    priceCurrency: 'USD',
    offerUrl: 'https://oneloveskate.org/updates/pukalani-skate-jam-2026',
    eventStatus: 'EventScheduled',
    attendanceMode: 'Offline',
    ...overrides
  };
}

function blocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
}

test('historical games do not opt into Event JSON-LD', () => {
  assert.equal(buildEventJsonLd({
    slug: 'mil-football-october-2-2026',
    title: 'MIL Football — October 2',
    start: '2026-10-02',
    organization: 'Maui Interscholastic League',
    location: 'See individual fixtures',
    cost: 'Free',
    sports: ['football']
  }), null);
  assert.equal(buildEventJsonLd(jam({ eventSchema: false })), null);
  assert.equal(buildEventJsonLd(jam({ eventSchema: undefined })), null);
});

test('an opted-in event emits known Event fields and skips unknown recommended ones', () => {
  const data = buildEventJsonLd(jam());
  assert.equal(data['@type'], 'Event');
  assert.equal(data.name, 'Pukalani Skate Jam');
  assert.equal(data.startDate, '2026-11-28T14:45:00-10:00');
  assert.equal(data.endDate, '2026-11-28T18:00:00-10:00');
  assert.equal(data.eventStatus, 'https://schema.org/EventScheduled');
  assert.equal(data.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
  assert.equal(data.url, `${ORIGIN}/events/pukalani-skate-jam-2026-11-28/`);
  assert.equal(data.location['@type'], 'Place');
  assert.equal(data.location.name, 'Upcountry (Pukalani) Skate Park');
  assert.deepEqual(data.location.address, {
    '@type': 'PostalAddress',
    streetAddress: '91 Pukalani St.',
    addressLocality: 'Pukalani',
    addressRegion: 'HI',
    addressCountry: 'US'
  });
  assert.deepEqual(data.image, [
    `${ORIGIN}/assets/events/pukalani-skate-jam-2026-11-28.webp`,
    `${ORIGIN}/assets/hero/sports/skateboarding-hero.webp`
  ]);
  assert.deepEqual(data.organizer.map((org) => org.url), [
    'https://www.oneloveskate.org/lifegroups',
    'https://www.mauicounty.gov/parks'
  ]);
  assert.equal(data.offers['@type'], 'Offer');
  assert.equal(String(data.offers.price), '0');
  assert.equal(data.offers.priceCurrency, 'USD');
  assert.equal(data.offers.url, 'https://oneloveskate.org/updates/pukalani-skate-jam-2026');
  assert.equal(Object.hasOwn(data.offers, 'validFrom'), false);
  assert.equal(Object.hasOwn(data, 'performer'), false);
});

test('recommended properties are omitted unless the event record actually has them', () => {
  const sparse = buildEventJsonLd(jam({
    image: undefined,
    imageFallback: undefined,
    organizers: [{ name: 'One Love Skate' }],
    isFree: undefined,
    price: undefined,
    priceCurrency: undefined,
    offerUrl: undefined,
    eventStatus: undefined,
    attendanceMode: undefined,
    performer: { name: 'Open jam' }
  }));
  assert.equal(Object.hasOwn(sparse, 'image'), false);
  assert.equal(Object.hasOwn(sparse.organizer[0], 'url'), false);
  assert.equal(Object.hasOwn(sparse, 'offers'), false);
  assert.equal(Object.hasOwn(sparse, 'performer'), false);
  assert.equal(Object.hasOwn(sparse, 'eventStatus'), false);
  assert.equal(Object.hasOwn(sparse, 'eventAttendanceMode'), false);

  const priced = buildEventJsonLd(jam({
    isFree: false,
    price: 12,
    priceCurrency: 'USD',
    offerUrl: undefined,
    performer: { name: 'Maui Stars', type: 'SportsTeam' }
  }));
  assert.equal(priced.offers.price, '12');
  assert.equal(Object.hasOwn(priced.offers, 'url'), false);
  assert.equal(Object.hasOwn(priced.offers, 'validFrom'), false);
  assert.deepEqual(priced.performer, { '@type': 'SportsTeam', name: 'Maui Stars' });

  assert.throws(() => buildEventJsonLd(jam({ placeName: undefined, address: undefined })), /location/);
});

test('event pages and sport hubs share one Event block and leave other schema alone', () => {
  const schema = buildEventJsonLd(jam());
  const eventPage = '<head><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"Pukalani Skate Jam"}</script><script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[]}</script></head>';
  const once = upsertEventJsonLd(eventPage, [schema]);
  const twice = upsertEventJsonLd(once, [schema]);
  assert.equal(once, twice);
  const parsed = blocks(once);
  assert.deepEqual(parsed.map((block) => block['@type']), ['WebPage', 'BreadcrumbList', 'Event']);
  assert.equal(parsed[0].name, 'Pukalani Skate Jam');

  const hub = '<head><script type="application/ld+json">{"@context": "https://schema.org", "@type": "Event", "name": "Pukalani Skate Jam", "url": "https://mauiyouthsports.com/events/pukalani-skate-jam-2026-11-28/"}</script><script type="application/ld+json">{"@type":"FAQPage","mainEntity":[]}</script></head>';
  const updated = upsertEventJsonLd(hub, [schema]);
  const again = upsertEventJsonLd(updated, [schema]);
  assert.equal(updated, again);
  const hubBlocks = blocks(updated);
  assert.equal(hubBlocks.filter((block) => block['@type'] === 'Event').length, 1);
  assert.equal(hubBlocks.find((block) => block['@type'] === 'Event').offers.price, '0');
  assert.equal(hubBlocks.some((block) => block['@type'] === 'FAQPage'), true);
  assert.equal(upsertEventJsonLd(eventPage, []), eventPage);
});

test('built pages include the skate jam Event and do not mark MIL games up as events', () => {
  const eventHtml = fs.readFileSync('public/events/pukalani-skate-jam-2026-11-28/index.html', 'utf8');
  const hubHtml = fs.readFileSync('public/sports/skateboarding/index.html', 'utf8');
  const milHtml = fs.readFileSync('public/events/mil-football-october-2-2026/index.html', 'utf8');
  for (const html of [eventHtml, hubHtml]) {
    const event = blocks(html).find((block) => block['@type'] === 'Event');
    assert.ok(event, 'Event JSON-LD');
    assert.equal(event.name, 'Pukalani Skate Jam');
    assert.equal(event.startDate, '2026-11-28T14:45:00-10:00');
    assert.equal(event.location.name, 'Upcountry (Pukalani) Skate Park');
    assert.equal(event.location.address.streetAddress, '91 Pukalani St.');
    assert.ok(event.image.includes(`${ORIGIN}/assets/events/pukalani-skate-jam-2026-11-28.webp`));
    assert.ok(event.image.includes(`${ORIGIN}/assets/hero/sports/skateboarding-hero.webp`));
    assert.ok(event.organizer.every((org) => /^https?:\/\//.test(org.url)));
    assert.equal(String(event.offers.price), '0');
    assert.equal(event.offers.priceCurrency, 'USD');
    assert.equal(Object.hasOwn(event, 'performer'), false);
  }
  assert.equal(blocks(eventHtml).some((block) => block['@type'] === 'WebPage'), true);
  assert.equal(blocks(eventHtml).some((block) => block['@type'] === 'BreadcrumbList'), true);
  assert.equal(blocks(hubHtml).filter((block) => block['@type'] === 'Event').length, 1);
  assert.equal(blocks(milHtml).some((block) => block['@type'] === 'Event'), false);
  assert.equal(fs.existsSync('public/assets/events/pukalani-skate-jam-2026-11-28.webp'), true);
});
