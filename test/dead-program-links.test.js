const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DEAD_URLS = [
  'https://hsjga.org/2026-pga-junior-league/',
  'https://www.sportsengine.com/org/maui-volleyball-club-mvc',
  'https://www.sportsengine.com/org/fa-maui'
];

const PUBLIC_PAGES = [
  'public/sports-directory/golf/hsjga-first-tee-hawaii-maui/index.html',
  'public/sports/golf/index.html',
  'public/scholarships/index.html',
  'public/scholarships/hsjga-pga-junior-league-need-based-scholarship/index.html',
  'public/sports-directory/volleyball/maui-volleyball-club/index.html',
  'public/sports/volleyball/index.html',
  'public/sports-directory/soccer/fa-maui/index.html',
  'public/sports/soccer/index.html'
];

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

test('public site files do not link the three dead program URLs', () => {
  const hits = [];
  for (const file of walk('public')) {
    const text = fs.readFileSync(file, 'utf8');
    for (const url of DEAD_URLS) {
      if (text.includes(url)) hits.push(`${file}: ${url}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('HSJGA pages and data use the official association website', () => {
  const golfListing = fs.readFileSync('public/sports-directory/golf/hsjga-first-tee-hawaii-maui/index.html', 'utf8');
  const golfHub = fs.readFileSync('public/sports/golf/index.html', 'utf8');
  const scholarship = fs.readFileSync('public/scholarships/hsjga-pga-junior-league-need-based-scholarship/index.html', 'utf8');
  const scholarshipsIndex = fs.readFileSync('public/scholarships/index.html', 'utf8');
  const orgs = JSON.parse(fs.readFileSync('public/assets/data/organizations.json', 'utf8'));
  const scholarships = JSON.parse(fs.readFileSync('public/assets/scholarships.json', 'utf8'));
  const csv = fs.readFileSync('public/assets/scholarships.csv', 'utf8');
  const registry = fs.readFileSync('public/assets/data/source-registry.json', 'utf8');
  const hsjga = orgs.find((org) => org.slug === 'hsjga-first-tee-hawaii-maui');
  const award = scholarships.find((row) => row.slug === 'hsjga-pga-junior-league-need-based-scholarship');

  assert.match(golfListing, /href="https:\/\/hsjga\.org\/"/);
  assert.match(golfHub, /href="https:\/\/hsjga\.org\/"/);
  assert.match(scholarship, /href="https:\/\/hsjga\.org\/"/);
  assert.match(scholarshipsIndex, /href="https:\/\/hsjga\.org\/"/);
  assert.equal(hsjga.website, 'https://hsjga.org/');
  assert.equal(hsjga.sources.includes('https://hsjga.org/'), true);
  assert.equal(award.url, 'https://hsjga.org/');
  assert.equal(award.primarySource, 'https://hsjga.org/');
  assert.equal(csv.includes('https://hsjga.org/'), true);
  assert.equal(registry.includes('"url": "https://hsjga.org/"'), true);
  assert.equal(award.amount, 'Need-based amount not published');
  assert.equal(award.contact.email, 'info@hsjga.org');
});

test('Maui Volleyball Club keeps phone and email and drops the dead website', () => {
  const listing = fs.readFileSync('public/sports-directory/volleyball/maui-volleyball-club/index.html', 'utf8');
  const hub = fs.readFileSync('public/sports/volleyball/index.html', 'utf8');
  const orgs = JSON.parse(fs.readFileSync('public/assets/data/organizations.json', 'utf8'));
  const club = orgs.find((org) => org.slug === 'maui-volleyball-club');

  assert.match(listing, /808-342-5923/);
  assert.match(listing, /MauiVolleyballClub808@gmail\.com/);
  assert.equal(listing.includes('<dt>Website</dt>'), false);
  assert.match(hub, /808-342-5923/);
  assert.match(hub, /MauiVolleyballClub808@gmail\.com/);
  assert.match(hub, /href="\/sports-directory\/volleyball\/maui-volleyball-club\/"[^>]*>Maui Volleyball Club program details/);
  assert.equal(hub.includes('Contact Maui Volleyball Club through their website'), false);
  assert.equal(club.website, '');
  assert.equal(club.phone, '808-342-5923');
  assert.equal(club.email, 'MauiVolleyballClub808@gmail.com');
  assert.equal(club.sources.includes('https://www.sportsengine.com/org/maui-volleyball-club-mvc'), false);
});

test('FA Maui drops the dead website and uses the no-contact notice', () => {
  const listing = fs.readFileSync('public/sports-directory/soccer/fa-maui/index.html', 'utf8');
  const hub = fs.readFileSync('public/sports/soccer/index.html', 'utf8');
  const orgs = JSON.parse(fs.readFileSync('public/assets/data/organizations.json', 'utf8'));
  const club = orgs.find((org) => org.slug === 'fa-maui');

  assert.equal(listing.includes('<dt>Website</dt>'), false);
  assert.equal(listing.includes('use the website above'), false);
  assert.match(listing, /We don’t have contact details for this program yet\. Know how to reach them\? <a href="\/submit\/">Let us know<\/a>\./);
  assert.equal(hub.includes('sportsengine.com/org/fa-maui'), false);
  assert.equal(club.website, '');
  assert.equal(club.phone, '');
  assert.equal(club.email, '');
  assert.equal(club.sources.includes('https://www.sportsengine.com/org/fa-maui'), false);
});

test('listed public pages stay free of the dead URLs', () => {
  for (const file of PUBLIC_PAGES) {
    const text = fs.readFileSync(file, 'utf8');
    for (const url of DEAD_URLS) {
      assert.equal(text.includes(url), false, `${file} still contains ${url}`);
    }
  }
});
