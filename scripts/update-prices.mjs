// Dagelijkse prijsupdate voor "Welke Apple past bij jou?"
// Draait in GitHub Actions (of eenmalig met: node scripts/update-prices.mjs).
// Leest uitsluitend gestructureerde prijsgegevens van vaste, toegestane bronnen.
// Niets wordt geschat of gesimuleerd: mislukt een bron, dan blijft die leeg en wordt de fout vastgelegd.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const HISTORY_DAYS_FILE = 400;
const HISTORY_DAYS_EMBED = 90;

const norm = s => String(s || '').replace(/[\u2010-\u2015\u00a0]/g, m => (m === '\u00a0' ? ' ' : '-')).replace(/\s+/g, ' ').trim();
const today = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();

async function get(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'nl-NL,nl;q=0.9' }, redirect: 'follow', signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const final = new URL(r.url);
    const wanted = new URL(url);
    if (final.hostname !== wanted.hostname) throw new Error('omgeleid naar ander domein');
    if (final.pathname.replace(/\/$/, '') !== wanted.pathname.replace(/\/$/, '')) throw new Error('omgeleid naar ' + final.pathname);
    return await r.text();
  } finally { clearTimeout(t); }
}

function ldBlocks(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const d = JSON.parse(m[1]); (Array.isArray(d) ? d : [d]).forEach(x => out.push(x)); } catch { /* ongeldige blokken negeren */ }
  }
  return out;
}

const gbOf = (num, unit) => {
  const g = Number(num) * (/tb/i.test(unit) ? 1024 : 1);
  return g >= 1000 && g % 1000 === 0 ? (g / 1000) * 1024 : g; // "2000 GB" = 2 TB
};

async function main() {
  const html = await readFile(INDEX, 'utf8');
  const cat = JSON.parse(html.match(/\/\*CATALOG_START\*\/([\s\S]*?)\/\*CATALOG_END\*\//)[1]);
  const byName = new Map(cat.map(m => [norm(m.n).toLowerCase(), m]));
  const prices = [];
  const sources = [];
  const rejectedVariants = [];
  const add = r => {
    const m = cat.find(c => c.id === r.m);
    if (!m || !m.s.includes(r.gb)) { rejectedVariants.push(`${r.m} ${r.gb} GB (${r.s})`); return; }
    prices.push({ ...r, t: now });
  };

  // 1. Apple Store NL – nieuw. Gestructureerde productlijst in de pagina: "price":{"fullPrice":N},"category":..,"name":..
  const applePages = [
    ['iphone-18-pro', 'iphone'], ['iphone-duo', 'iphone'], ['iphone-17', 'iphone'], ['iphone-air', 'iphone'],
    ['iphone-17e', 'iphone'], ['iphone-16', 'iphone'], ['ipad', 'ipad'], ['ipad-air', 'ipad'],
  ];
  for (const [slug, kind] of applePages) {
    const url = `https://www.apple.com/nl/shop/buy-${kind}/${slug}`;
    const src = { name: 'Apple Store NL', url, ok: false, count: 0 };
    try {
      const page = await get(url);
      const rx = /"price":\{"fullPrice":([0-9.]+)\},"category":"(iphone|ipad)","name":"([^"]+)"/g;
      let n = 0;
      for (const m of page.matchAll(rx)) {
        const name = norm(JSON.parse('"' + m[3] + '"'));
        const price = Number(m[1]);
        let model = null, gb = null, conn = '';
        if (m[2] === 'iphone') {
          const x = name.match(/^(iPhone .*?) (\d+)\s?(GB|TB)\b/i);
          if (x) { model = byName.get(x[1].toLowerCase()); gb = gbOf(x[2], x[3]); }
        } else {
          const x = name.match(/(\d+)\s?(GB|TB)\b/i);
          if (x) gb = gbOf(x[1], x[2]);
          conn = /cellular/i.test(name) ? 'c' : 'w';
          // Alleen koppelen als de pagina de verwachte chip noemt; anders niet gokken.
          if (/^11-inch iPad Air/i.test(name) && /\bM4\b/.test(page)) model = cat.find(c => c.id === 'air-m4-11');
          else if (/^13-inch iPad Air/i.test(name) && /\bM4\b/.test(page)) model = cat.find(c => c.id === 'air-m4-13');
          else if (/^iPad Wi/i.test(name) && /\bA16\b/.test(page)) model = cat.find(c => c.id === 'ipad-a16');
        }
        if (!model || !gb || !(price > 0)) continue;
        add({ m: model.id, gb, c: conn, k: 'new', p: price, sh: 0, s: 'Apple', u: url, w: 12 });
        n++;
      }
      if (!n) throw new Error('geen herkenbare prijsgegevens');
      Object.assign(src, { ok: true, count: n });
    } catch (e) { src.error = String(e.message || e); }
    sources.push(src);
  }

  // 2. Apple Certified Refurbished NL – iPad (Apple verkoopt in NL geen refurbished iPhones online).
  {
    const url = 'https://www.apple.com/nl/shop/refurbished/ipad';
    const src = { name: 'Apple Refurbished NL', url, ok: false, count: 0 };
    try {
      const page = await get(url);
      let n = 0;
      for (const p of ldBlocks(page)) {
        if (p['@type'] !== 'Product' || !p.offers) continue;
        const name = norm(p.name);
        if (/pro|mini/i.test(name)) continue;
        const o = Array.isArray(p.offers) ? p.offers[0] : p.offers;
        if (/OutOfStock|SoldOut/i.test(o.availability || '')) continue;
        if ((o.priceCurrency || 'EUR') !== 'EUR') continue;
        const chip = (name.match(/\(([^)]+)\)/) || [])[1] || '';
        const inch = (name.match(/(11|13)-inch/) || [])[1];
        const x = name.match(/(\d+)\s?(GB|TB)\b/i);
        let id = null;
        if (/iPad Air/i.test(name)) {
          const c = chip.match(/M\d/) ? chip.toLowerCase() : ({ '5e generatie': '5', '4e generatie': '4' })[chip];
          id = c && /^m\d$/.test(c) ? `air-${c}-${inch}` : c ? `air-${c}` : null;
        } else if (/iPad/i.test(name)) {
          id = ({ A16: 'ipad-a16', '10e generatie': 'ipad-10', '9e generatie': 'ipad-9' })[chip] || null;
        }
        const model = cat.find(c => c.id === id);
        if (!model || !x) continue;
        const sh = o.shippingDetails?.shippingRate?.value;
        add({ m: model.id, gb: gbOf(x[1], x[2]), c: /cellular/i.test(name) ? 'c' : 'w', k: 'refurb', p: Number(o.price), sh: sh === undefined ? null : Number(sh), s: 'Apple Refurbished', u: p.url || url, w: 12 });
        n++;
      }
      Object.assign(src, { ok: true, count: n });
      if (!n) src.note = 'geen reguliere iPad of iPad Air op voorraad';
    } catch (e) { src.error = String(e.message || e); }
    sources.push(src);
  }

  // 3. refurbed.nl – per model een ProductGroup met varianten (kleur, opslag) en Offer per variant.
  for (const model of cat.filter(c => c.os && c.rf)) {
    const url = `https://www.refurbed.nl/p/${model.rf}/`;
    const src = { name: 'refurbed.nl', url, ok: false, count: 0, model: model.id };
    try {
      const page = await get(url);
      const blocks = ldBlocks(page);
      const ship = blocks.find(b => b['@type'] === 'OfferShippingDetails' || b['@id'] === '#shipping_policy');
      const shipVal = ship?.shippingRate?.value;
      const garantie = /minimaal 12 maanden garantie|Min\. 12 maanden garantie/i.test(page) ? 12 : null;
      const group = blocks.find(b => b['@type'] === 'ProductGroup');
      if (!group) throw new Error('geen ProductGroup gevonden');
      const best = new Map();
      for (const v of group.hasVariant || []) {
        const o = Array.isArray(v.offers) ? v.offers[0] : v.offers;
        if (!o || !/InStock/i.test(o.availability || '')) continue;
        if ((o.priceCurrency || '') !== 'EUR') continue;
        const x = String(v.size || v.name || '').match(/(\d+)\s?(GB|TB)\b/i);
        if (!x) continue;
        const gb = gbOf(x[1], x[2]);
        const nm = String(v.name || '');
        const conn = model.t === 'iphone' ? '' : /cellular|4g|5g|lte/i.test(nm) ? 'c' : /wi-?fi/i.test(nm) ? 'w' : '?';
        const key = gb + conn;
        const price = Number(o.price);
        if (!(price > 0)) continue;
        if (!best.has(key) || best.get(key).p > price) best.set(key, { p: price, u: o.url || url, c: conn, gb });
      }
      for (const b of best.values()) add({ m: model.id, gb: b.gb, c: b.c, k: 'refurb', p: b.p, sh: shipVal === undefined ? null : Number(shipVal), s: 'refurbed', u: b.u, w: garantie });
      Object.assign(src, { ok: true, count: best.size });
    } catch (e) { src.error = String(e.message || e); }
    sources.push(src);
  }

  // Kleurvarianten ontdubbelen: per model|opslag|verbinding|conditie|bron de laagste prijs houden.
  {
    const best = new Map();
    for (const p of prices) { const k = [p.m, p.gb, p.c, p.k, p.s].join('|'); if (!best.has(k) || best.get(k).p > p.p) best.set(k, p); }
    prices.length = 0; prices.push(...best.values());
  }

  // 4. Historie: laagste prijs per dag per model|opslag|conditie (echte waarnemingen, geen interpolatie).
  let history = {};
  try { history = JSON.parse(await readFile(path.join(ROOT, 'history.json'), 'utf8')); } catch { history = {}; }
  const lowest = new Map();
  for (const p of prices) {
    const key = `${p.m}|${p.gb}|${p.k}`;
    if (!lowest.has(key) || lowest.get(key) > p.p) lowest.set(key, p.p);
  }
  for (const [key, p] of lowest) {
    const h = (history[key] ||= []);
    const i = h.findIndex(e => e[0] === today);
    if (i >= 0) h[i][1] = p; else h.push([today, p]);
  }
  const cut = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
  const trim = (h, days) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.filter(e => e[0] >= cut(days))]).filter(([, v]) => v.length));
  history = trim(history, HISTORY_DAYS_FILE);

  // 5. Prijsalerts (optioneel, alerts.json in de repository). Alleen echte, zojuist gevonden prijzen.
  let hits = [];
  try {
    const rules = JSON.parse(await readFile(path.join(ROOT, 'alerts.json'), 'utf8'));
    let seen = {};
    try { seen = JSON.parse(await readFile(path.join(ROOT, 'alerts-state.json'), 'utf8')); } catch { seen = {}; }
    for (const r of rules.rules || []) {
      for (const p of prices) {
        if (p.m !== r.m || (r.gb && p.gb !== r.gb) || (r.k && r.k !== 'any' && p.k !== r.k)) continue;
        const total = p.p + (p.sh || 0);
        if (total > Number(r.max)) continue;
        const key = `${r.m}|${r.gb || '*'}|${r.k || 'any'}|${r.max}|${p.s}|${p.gb}|${p.c}|${p.p}`;
        if (seen[key]) continue;
        seen[key] = now;
        const model = cat.find(c => c.id === p.m);
        hits.push(`- **${model.n} ${p.gb >= 1024 ? p.gb / 1024 + ' TB' : p.gb + ' GB'}** (${p.k === 'new' ? 'nieuw' : 'refurbished'}) bij ${p.s}: € ${total.toFixed(2)} (grens € ${r.max}) – ${p.u}`);
      }
    }
    await writeFile(path.join(ROOT, 'alerts-state.json'), JSON.stringify(seen, null, 1));
  } catch (e) { if (e.code !== 'ENOENT') console.error('alerts:', e.message); }
  await writeFile(path.join(ROOT, 'alert-hits.md'), hits.length ? `Prijsalert(s) gevonden bij de dagelijkse controle van ${today}:\n\n${hits.join('\n')}\n\nControleer prijs, variant en voorraad altijd bij de aanbieder.` : '');

  // 6. Wegschrijven. Bij volledige mislukking de vorige data NIET overschrijven.
  if (!prices.length) { console.error('Geen enkele prijs opgehaald; bestaande data blijft ongewijzigd.'); console.error(JSON.stringify(sources, null, 1)); process.exit(1); }
  const snapshot = { generated: now, sources, prices };
  await writeFile(path.join(ROOT, 'prices.json'), JSON.stringify(snapshot));
  await writeFile(path.join(ROOT, 'history.json'), JSON.stringify(history));
  const embed = { ...snapshot, history: trim(history, HISTORY_DAYS_EMBED) };
  const out = html.replace(/\/\*PRICES_START\*\/[\s\S]*?\/\*PRICES_END\*\//, () => `/*PRICES_START*/${JSON.stringify(embed)}/*PRICES_END*/`);
  await writeFile(INDEX, out);
  const okSrc = sources.filter(s => s.ok).length;
  console.log(`${prices.length} prijzen uit ${okSrc}/${sources.length} bronpagina's. Alerts: ${hits.length}.`);
  if (rejectedVariants.length) console.log('  Onbekende opslagvarianten overgeslagen: ' + rejectedVariants.join(', '));
  for (const s of sources.filter(s => !s.ok)) console.log(`  ✗ ${s.url}: ${s.error}`);
}

main().catch(e => { console.error(e); process.exit(1); });
