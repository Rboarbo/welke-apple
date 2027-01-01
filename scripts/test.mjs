// Tests voor het rekenmodel en de meegebouwde data. Draai met: node scripts/test.mjs
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const CATALOG = JSON.parse(html.match(/\/\*CATALOG_START\*\/([\s\S]*?)\/\*CATALOG_END\*\//)[1]);
const EMBED = JSON.parse(html.match(/\/\*PRICES_START\*\/([\s\S]*?)\/\*PRICES_END\*\//)[1]);
const engine = html.match(/\/\*ENGINE_START\*\/([\s\S]*?)\/\*ENGINE_END\*\//)[1];
const E = new Function(engine + '; return { endYear, endDate, remainingYears, totalCost, rank, dealCheck, breakEven, trend, cpyAfterWait, parseOfferUrl, passes, assurance };')();
const byId = Object.fromEntries(CATALOG.map(m => [m.id, m]));
const NOW = new Date('2027-01-01T12:00:00Z');
let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('✗', name); throw e; } };

t('catalogus: 77 modellen, geen mini/Pro-iPads', () => {
  assert.equal(CATALOG.length, 77);
  assert.equal(CATALOG.filter(m => m.t === 'iphone').length, 55);
  assert.equal(CATALOG.filter(m => m.t === 'ipad').length, 11);
  assert.equal(CATALOG.filter(m => m.t === 'air').length, 11);
  assert.ok(!CATALOG.some(m => /mini|Pro/.test(m.n) && m.t !== 'iphone'));
  assert.equal(new Set(CATALOG.map(m => m.id)).size, 77);
});
t('OS 27-ondersteuning volgens Apple', () => {
  for (const id of ['iphone-11', 'iphone-se-2e-generatie', 'iphone-duo', 'ipad-9', 'air-4']) assert.ok(byId[id].os, id);
  for (const id of ['iphone-xs', 'iphone-xr', 'ipad-8', 'air-3']) assert.ok(!byId[id].os, id);
});
t('resterende jaren: minimaal sept 2027 voor ondersteunde toestellen', () => {
  const y = E.remainingYears(byId['iphone-11'], 'centraal', NOW);
  assert.ok(Math.abs(y - (Date.UTC(2027, 8, 1) - NOW) / (365.25 * 864e5)) < 1e-9);
  assert.equal(E.endYear(byId['iphone-17e'], 'voorzichtig'), 2032);
  assert.equal(E.endYear(byId['iphone-17e'], 'optimistisch'), 2034);
  assert.equal(E.remainingYears(byId['iphone-xs'], 'optimistisch', NOW), 0);
});
t('kosten per jaar en verzending', () => {
  assert.equal(E.totalCost({ p: 280, sh: 9.95 }), 289.95);
  assert.equal(E.totalCost({ p: 280, sh: null }), 280);
});
const pr = { types: ['iphone', 'ipad', 'air'], conds: ['new', 'refurb', 'private'], count: 1, budget: 0, minStorage: 0, conn: 'any', minBattery: 85, unknownBattery: 'allow', minWarranty: 0, maxAge: 7, scenario: 'centraal', weights: { value: 40, years: 20, price: 15, storage: 10, assurance: 15 } };
const mk = (m, p, extra = {}) => ({ m, gb: 128, c: '', k: 'refurb', p, sh: 0, s: 'X', t: NOW.toISOString(), ...extra });
t('rangorde: niet-ondersteund en verouderd uitgesloten', () => {
  const offers = [mk('iphone-13', 280), mk('iphone-xs', 90), mk('iphone-15', 450, { t: '2026-12-01T00:00:00Z' })];
  const r = E.rank(offers, byId, pr, NOW);
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].m.id, 'iphone-13');
  assert.equal(r.rejected.length, 2);
});
t('filters: budget, opslag, batterij, garantie', () => {
  const o = mk('iphone-15', 500, { b: 82, w: 0 });
  assert.equal(E.passes(o, byId['iphone-15'], { ...pr, budget: 400 }, NOW).ok, false);
  assert.equal(E.passes(o, byId['iphone-15'], { ...pr, minStorage: 256 }, NOW).ok, false);
  assert.equal(E.passes(o, byId['iphone-15'], pr, NOW).ok, false);
  assert.equal(E.passes({ ...o, b: undefined }, byId['iphone-15'], { ...pr, unknownBattery: 'exclude' }, NOW).ok, false);
  assert.equal(E.passes({ ...o, b: 90 }, byId['iphone-15'], { ...pr, minWarranty: 12 }, NOW).ok, false);
  assert.equal(E.passes({ ...o, b: 90, w: 12 }, byId['iphone-15'], { ...pr, minWarranty: 12 }, NOW).ok, true);
});
t('deal: onvoldoende marktdata zonder 3 bronnen of 7 metingen', () => {
  const o = mk('iphone-13', 280);
  const d = E.dealCheck(o, [o, mk('iphone-13', 300, { s: 'A' }), mk('iphone-13', 310, { s: 'B' })], {}, NOW, 7);
  assert.equal(d.level, 'na');
});
t('deal: marktmediaan met 3 andere aanbieders', () => {
  const o = mk('iphone-13', 250);
  const d = E.dealCheck(o, [o, mk('iphone-13', 300, { s: 'A' }), mk('iphone-13', 310, { s: 'B' }), mk('iphone-13', 320, { s: 'C' })], {}, NOW, 7);
  assert.equal(d.basis, 'markt'); assert.equal(d.ref, 310); assert.equal(d.level, 'top');
});
t('deal: historie (7 metingen in 30 dagen)', () => {
  const h = { 'iphone-13|128|refurb': Array.from({ length: 8 }, (_, i) => [new Date(NOW - (8 - i) * 864e5).toISOString().slice(0, 10), 300]) };
  const d = E.dealCheck(mk('iphone-13', 299), [], h, NOW, 7);
  assert.equal(d.basis, 'historie'); assert.equal(d.level, 'fair'); assert.match(d.verdict, /laagste/);
});
t('break-even', () => {
  const r = E.breakEven({ cost: 280, years: 0.5 }, { cost: 869, years: 5 });
  assert.equal(r.better, 'B'); assert.equal(r.priceBEqual, 2800);
});
t('wachten verhoogt kosten per jaar', () => {
  const m = byId['iphone-17e'];
  assert.ok(E.cpyAfterWait(869, m, 'centraal', NOW, 6) > E.cpyAfterWait(869, m, 'centraal', NOW, 0));
});
t('URL-herkenning (zonder prijs)', () => {
  const a = E.parseOfferUrl('https://www.backmarket.nl/nl-nl/p/iphone-13-128-gb-simlockvrij/ef5660d2', CATALOG);
  assert.equal(a.m, 'iphone-13'); assert.equal(a.gb, 128); assert.equal(a.shop, 'Back Market');
  const b = E.parseOfferUrl('https://www.refurbed.nl/p/iphone-13-pro-max/123/', CATALOG);
  assert.equal(b.m, 'iphone-13-pro-max');
  const c = E.parseOfferUrl('https://www.marktplaats.nl/v/telefoons/apple-iphone/m123-iphone-se-2022-64gb', CATALOG);
  assert.equal(c.m, 'iphone-se-3e-generatie'); assert.equal(c.gb, 64);
  assert.equal(E.parseOfferUrl('javascript:alert(1)', CATALOG), null);
});
t('meegebouwde prijsdata is geldig', () => {
  assert.ok(EMBED.generated && EMBED.prices.length > 0);
  for (const p of EMBED.prices) {
    assert.ok(byId[p.m], 'onbekend model ' + p.m);
    assert.ok(byId[p.m].s.includes(p.gb), `${p.m} ${p.gb} GB bestaat niet`);
    assert.ok(p.p > 0 && p.u.startsWith('https://') && ['new', 'refurb'].includes(p.k));
  }
  const keys = EMBED.prices.map(p => [p.m, p.gb, p.c, p.k, p.s].join('|'));
  assert.equal(new Set(keys).size, keys.length, 'dubbele prijsregels');
});
console.log(`✓ ${n} testgroepen geslaagd`);
