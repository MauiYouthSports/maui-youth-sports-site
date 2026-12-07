import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../public/', import.meta.url);
const ORIGIN = 'https://mauiyouthsports.com';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'pagefind' || name.startsWith('.')) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (name.endsWith('.html') && !name.includes('404')) out.push(path);
  }
  return out;
}

function contentLastmod(html) {
  const dates = [];
  for (const match of html.matchAll(/(?:datetime="|datePublished"\s*:\s*"|dateModified"\s*:\s*")(\d{4}-\d{2}-\d{2})/g)) {
    dates.push(match[1]);
  }
  if (!dates.length) return '';
  return dates.sort().at(-1);
}
function previousEntries() {
  try {
    const xml = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
    return [...xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].map((match) => ({ loc: match[1], lastmod: match[2] }));
  } catch {
    return [];
  }
}
function freshLastmod(file, html) {
  return contentLastmod(html) || statSync(file).mtime.toISOString().slice(0, 10);
}

function locFor(file) {
  let rel = relative(ROOT.pathname, file).replaceAll('\\', '/');
  if (rel === 'index.html') return ORIGIN + '/';
  if (rel.endsWith('/index.html')) return ORIGIN + '/' + rel.slice(0, -'index.html'.length);
  return ORIGIN + '/' + rel;
}

// Published lastmod values stay put. Checkout timestamps are not content changes,
// and rewriting them would mark unchanged pages as modified.
const previous = previousEntries();
const files = new Map(walk(ROOT.pathname).map((file) => [locFor(file), file]));
const urls = [];
const seen = new Set();
for (const entry of previous) {
  if (!files.has(entry.loc)) continue;
  seen.add(entry.loc);
  urls.push(entry);
}
const added = [];
for (const [loc, file] of files) {
  if (seen.has(loc)) continue;
  added.push({ loc, lastmod: freshLastmod(file, readFileSync(file, 'utf8')) });
}
added.sort((a, b) => a.loc.localeCompare(b.loc));
urls.push(...added);

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((u) => `  <url><loc>${u.loc.replaceAll('&', '&amp;')}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')
  + '\n</urlset>\n';

const sitemapFile = new URL('../public/sitemap.xml', import.meta.url);
let previousXml = '';
try { previousXml = readFileSync(sitemapFile, 'utf8'); } catch { /* first sitemap */ }
if (previousXml !== xml) writeFileSync(sitemapFile, xml);
console.log('sitemap', urls.length, 'urls');
