// Aufruf: node test/logik.test.js
const L = require('../logik.js');
const assert = require('assert');
let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('✓', name); };

function periode(days, start, n = 5) { for (let i = 0; i < n; i++) days[L.addDays(start, i)] = { flow: i < 2 ? 3 : 2 }; }

t('Datumsrechnung über Sommerzeit und Jahreswechsel', () => {
  assert.strictEqual(L.addDays('2026-03-28', 2), '2026-03-30');
  assert.strictEqual(L.addDays('2026-12-30', 3), '2027-01-02');
  assert.strictEqual(L.diff('2026-10-24', '2026-10-26'), 2);
});

t('Periodenbeginne, Zwischenblutung zählt nicht', () => {
  const d = {}; periode(d, '2026-09-01'); periode(d, '2026-09-29'); d['2026-09-12'] = { flow: 2 };
  assert.deepStrictEqual(L.periodStarts(d), ['2026-09-01', '2026-09-29']);
});

t('Schmierblutung startet keine Periode, zählt aber zur Länge', () => {
  const d = {}; d['2026-09-01'] = { flow: 1 }; periode(d, '2026-09-02', 4); d['2026-09-06'] = { flow: 1 };
  assert.deepStrictEqual(L.periodStarts(d), ['2026-09-02']);
  assert.strictEqual(L.periodLength(d, '2026-09-02'), 5);
});

t('Vorhersage aus 3 Zyklen à 28/30/29 Tagen', () => {
  const d = {}; ['2026-08-01', '2026-08-29', '2026-09-28', '2026-10-27'].forEach((s) => periode(d, s));
  const p = L.predict({ days: d, settings: {} }, '2026-11-05');
  assert.strictEqual(p.stats.n, 3);
  assert.strictEqual(p.nextStart, '2026-11-25'); // 27.10. + 29
  assert.strictEqual(p.ovu.day, '2026-11-11');   // minus 14
  assert.strictEqual(p.fertileStart, '2026-11-06');
  assert.strictEqual(p.fertileEnd, '2026-11-12');
  assert.strictEqual(p.cycleDay, 10);
  assert.strictEqual(p.nextRange, 1);
  assert.strictEqual(p.cal['2026-11-11'].ovu, 'geschätzt');
  assert.strictEqual(p.cal['2026-11-06'].fertile, -5);
  assert.ok(p.cal['2026-11-25'].predPeriod);
});

t('Ohne frühere Zyklen: Standardwerte', () => {
  const d = {}; periode(d, '2026-11-20');
  const p = L.predict({ days: d, settings: { cycleLen: 30 } }, '2026-11-22');
  assert.strictEqual(p.nextStart, '2026-12-20');
  assert.strictEqual(p.nextRange, 3);
  assert.strictEqual(p.nextBasis, 'standard');
});

t('LH positiv verschiebt den Eisprung', () => {
  const d = {}; periode(d, '2026-11-01'); d['2026-11-17'] = { lh: 'pos' }; d['2026-11-18'] = { lh: 'pos' };
  const p = L.predict({ days: d, settings: {} }, '2026-11-19');
  assert.strictEqual(p.ovu.day, '2026-11-18');
  assert.strictEqual(p.ovu.method, 'lh');
  assert.strictEqual(p.nextStart, '2026-12-02'); // 18.11. + 14
});

t('Temperatur 3-über-6 bestätigt Eisprung', () => {
  const d = {}; periode(d, '2026-11-01');
  const tw = [36.4, 36.45, 36.35, 36.5, 36.4, 36.45, 36.42, 36.55, 36.6, 36.7];
  tw.forEach((v, i) => { const k = L.addDays('2026-11-08', i); d[k] = Object.assign(d[k] || {}, { temp: v }); });
  // Werte 8.–14.11. tief (max 36,5), ab 15.11. 36,55/36,6/36,7 → dritter ≥ 36,7 = 36,5+0,2
  const p = L.predict({ days: d, settings: {} }, '2026-11-18');
  assert.strictEqual(p.ovu.method, 'temp');
  assert.strictEqual(p.ovu.day, '2026-11-14'); // Tag vor dem ersten höheren Wert
  assert.ok(p.ovu.confirmed);
});

t('Temperaturanstieg zu klein → nicht bestätigt', () => {
  const d = {}; periode(d, '2026-11-01');
  [36.4, 36.45, 36.35, 36.5, 36.4, 36.45, 36.55, 36.6, 36.65].forEach((v, i) => { d[L.addDays('2026-11-08', i)] = { temp: v }; });
  const p = L.predict({ days: d, settings: {} }, '2026-11-18');
  assert.strictEqual(p.ovu.method, 'kalender');
});

t('Lutealphase wird aus bestätigten Zyklen gelernt', () => {
  const d = {}; periode(d, '2026-10-01'); d['2026-10-17'] = { lh: 'pos' }; periode(d, '2026-10-30'); // Eisprung 18.10., Luteal 12
  const p = L.predict({ days: d, settings: {} }, '2026-11-02');
  assert.strictEqual(p.cycles[0].luteal, 12);
  assert.strictEqual(p.stats.luteal, 12);
  assert.ok(p.stats.lutealLearned);
});

t('Überfällig erkannt', () => {
  const d = {}; periode(d, '2026-10-01');
  const p = L.predict({ days: d, settings: {} }, '2026-11-02');
  assert.strictEqual(p.nextStart, '2026-10-29');
  assert.strictEqual(p.late, 4);
});

t('Chancen nach Wilcox', () => {
  assert.deepStrictEqual(L.chance(0), { level: 'hoch', pct: 33 });
  assert.strictEqual(L.chance(-5).level, 'mittel');
  assert.strictEqual(L.chance(1).level, 'gering');
  assert.strictEqual(L.chance(-6), null);
});

t('Schwangerschaft: SSW und Termin', () => {
  const pr = L.pregnancy('2026-10-01', 28, '2026-11-15');
  assert.strictEqual(pr.weeks, 6); assert.strictEqual(pr.days, 3); assert.strictEqual(pr.ssw, 7);
  assert.strictEqual(pr.due, '2027-07-08');
  assert.strictEqual(L.pregnancy('2026-10-01', 32, '2026-11-15').due, '2027-07-12');
});

t('Arzt-Hinweis nach 12 bzw. 6 Monaten', () => {
  const d = {}; periode(d, '2026-11-01');
  const st = { days: d, settings: { goal: 'kinderwunsch', ttcSince: '2026-04-01', age: 36 } };
  const p = L.predict(st, '2026-11-05');
  assert.ok(L.hints(st, p).some((h) => h.includes('6 Monaten')));
  st.settings.age = 30;
  assert.ok(!L.hints(st, p).some((h) => h.includes('Monaten')));
});

t('ICS-Datei gültig', () => {
  const d = {}; periode(d, '2026-11-01');
  const p = L.predict({ days: d, settings: {} }, '2026-11-05');
  const s = L.ics(p);
  assert.ok(s.startsWith('BEGIN:VCALENDAR') && s.endsWith('END:VCALENDAR'));
  assert.ok(s.includes('DTSTART;VALUE=DATE:20261110')); // Fenster 10.–16.11.
  assert.ok(s.includes('DTEND;VALUE=DATE:20261117'));
  assert.strictEqual((s.match(/BEGIN:VEVENT/g) || []).length, (s.match(/END:VEVENT/g) || []).length);
});

console.log(`\n${ok} Tests bestanden`);
