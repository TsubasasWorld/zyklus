/* Zyklus – Berechnungen. Läuft im Browser (window.Logik) und in Node (Tests). */
(function (root) {
  'use strict';

  const MS = 86400000;
  const pad = (n) => String(n).padStart(2, '0');

  // Datum als Tageszahl (UTC), damit Zeitzonen/Sommerzeit nichts verschieben
  function toNum(s) { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / MS); }
  function toStr(n) { return new Date(n * MS).toISOString().slice(0, 10); }
  function todayStr() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function addDays(s, k) { return toStr(toNum(s) + k); }
  function diff(a, b) { return toNum(b) - toNum(a); } // b minus a in Tagen

  // Empfängnis-Chance je Tag relativ zum Eisprung (Wilcox et al., NEJM 1995, gerundet)
  const WILCOX = { '-5': 10, '-4': 16, '-3': 14, '-2': 27, '-1': 31, '0': 33 };

  const DEFAULTS = { cycleLen: 28, periodLen: 5, luteal: 14 };

  const isBleeding = (e) => !!e && e.flow >= 2;     // leicht, mittel, stark
  const anyFlow = (e) => !!e && e.flow >= 1;        // inkl. Schmierblutung
  const validTemp = (t) => typeof t === 'number' && t >= 35 && t <= 38.5;

  /* Periodenbeginne: Blutungstag (ab „leicht“) ohne Blutung in den 3 Tagen davor
     und mindestens 12 Tage nach dem letzten Beginn (sonst Zwischenblutung). */
  function periodStarts(days) {
    const keys = Object.keys(days).filter((k) => isBleeding(days[k])).sort();
    const starts = [];
    for (const k of keys) {
      const n = toNum(k);
      let prev = false;
      for (let i = 1; i <= 3; i++) if (isBleeding(days[toStr(n - i)])) prev = true;
      if (prev) continue;
      if (starts.length && n - toNum(starts[starts.length - 1]) < 12) continue;
      starts.push(k);
    }
    return starts;
  }

  // Länge der Periode ab Beginn: Blutungstage mit höchstens 1 Tag Lücke, max. 12
  function periodLength(days, start) {
    const s = toNum(start);
    let last = s, gap = 0;
    for (let i = 1; i < 12; i++) {
      if (anyFlow(days[toStr(s + i)])) { last = s + i; gap = 0; }
      else if (++gap > 1) break;
    }
    return last - s + 1;
  }

  /* Eisprung in einem Zyklus erkennen (start bis end, beide inklusive).
     Temperatur: 3-über-6-Regel (vereinfacht). LH: erster positiver Test → Eisprung am Folgetag. */
  function detectOvulation(days, start, end) {
    const s = toNum(start), e = toNum(end);
    const temps = [];
    let lhDay = null;
    for (let n = s; n <= e; n++) {
      const d = days[toStr(n)];
      if (!d) continue;
      if (validTemp(d.temp)) temps.push([n, d.temp]);
      if (d.lh === 'pos' && lhDay === null) lhDay = n;
    }
    let bbt = null;
    for (let j = 6; j + 2 < temps.length; j++) {
      const base = Math.max(...temps.slice(j - 6, j).map((x) => x[1]));
      const [a, b, c] = [temps[j][1], temps[j + 1][1], temps[j + 2][1]];
      if (a > base && b > base && c > base && c >= base + 0.2 - 1e-9) {
        bbt = { day: temps[j][0] - 1, coverline: base, confirmDay: temps[j + 2][0] };
        break;
      }
    }
    const lhOvu = lhDay !== null ? lhDay + 1 : null;
    if (bbt) {
      const useLh = lhOvu !== null && Math.abs(lhOvu - bbt.day) <= 3;
      return { day: useLh ? lhOvu : bbt.day, method: 'temp', confirmed: true, lh: lhOvu !== null,
        coverline: bbt.coverline, confirmDay: bbt.confirmDay };
    }
    if (lhOvu !== null) return { day: lhOvu, method: 'lh', confirmed: false, lh: true };
    return null;
  }

  // Alle Zyklen mit Länge, Periodenlänge, Eisprung
  function cycles(days, today) {
    const starts = periodStarts(days);
    return starts.map((st, i) => {
      const next = starts[i + 1] || null;
      const end = next ? addDays(next, -1) : today;
      const ovu = toNum(end) >= toNum(st) ? detectOvulation(days, st, end) : null;
      const length = next ? diff(st, next) : null;
      return {
        start: st, next, length,
        periodLen: periodLength(days, st),
        ovu,
        luteal: next && ovu ? toNum(next) - ovu.day : null,
      };
    });
  }

  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

  function stats(cyc, settings) {
    const done = cyc.filter((c) => c.length && c.length >= 15 && c.length <= 60).slice(-6);
    const lens = done.map((c) => c.length);
    const lut = cyc.filter((c) => c.luteal && c.luteal >= 8 && c.luteal <= 18).slice(-6).map((c) => c.luteal);
    const pers = cyc.slice(-6).map((c) => c.periodLen);
    const cycleLen = lens.length ? mean(lens) : (settings.cycleLen || DEFAULTS.cycleLen);
    return {
      n: lens.length,
      cycleLen,
      cycleSd: lens.length >= 3 ? sd(lens) : null,
      minLen: lens.length ? Math.min(...lens) : null,
      maxLen: lens.length ? Math.max(...lens) : null,
      luteal: lut.length ? Math.min(16, Math.max(10, Math.round(mean(lut)))) : (settings.luteal || DEFAULTS.luteal),
      lutealLearned: lut.length > 0,
      periodLen: pers.length ? Math.round(mean(pers)) : (settings.periodLen || DEFAULTS.periodLen),
    };
  }

  /* Hauptrechnung: aktueller Stand + Vorhersagen + Kalender-Markierungen */
  function predict(state, today) {
    today = today || todayStr();
    const days = state.days || {};
    const settings = state.settings || {};
    const cyc = cycles(days, today);
    const st = stats(cyc, settings);
    const out = { today, cycles: cyc, stats: st, cal: {}, upcoming: [] };
    if (!cyc.length) { out.noData = true; return out; }

    const cur = cyc[cyc.length - 1];
    const len = Math.round(st.cycleLen);
    out.cycleDay = diff(cur.start, today) + 1;
    out.current = cur;

    // Nächste Periode: nach erkanntem Eisprung über die Lutealphase, sonst über die Zykluslänge
    let nextStart, range;
    if (cur.ovu) {
      nextStart = cur.ovu.day + st.luteal;
      range = st.lutealLearned ? 1 : 2;
      out.nextBasis = cur.ovu.confirmed ? 'temp' : 'lh';
    } else {
      nextStart = toNum(cur.start) + len;
      range = st.cycleSd !== null ? Math.max(1, Math.min(7, Math.round(st.cycleSd))) : 3;
      out.nextBasis = st.n ? 'zyklen' : 'standard';
    }
    out.nextStart = toStr(nextStart);
    out.nextRange = range;
    out.late = Math.max(0, toNum(today) - nextStart);

    const ovuDay = cur.ovu ? cur.ovu.day : nextStart - st.luteal;
    out.ovu = { day: toStr(ovuDay), method: cur.ovu ? cur.ovu.method : 'kalender', confirmed: !!(cur.ovu && cur.ovu.confirmed) };
    out.fertileStart = toStr(ovuDay - 5);
    out.fertileEnd = toStr(ovuDay + 1);
    out.testDay = toStr(Math.max(nextStart, ovuDay + 14));

    // Kalender markieren
    const mark = (n, k, v) => { const s = toStr(n); (out.cal[s] = out.cal[s] || {})[k] = v === undefined ? true : v; };
    const markWindow = (ovu, kind) => {
      for (let o = -5; o <= 1; o++) mark(ovu + o, 'fertile', o);
      mark(ovu, 'ovu', kind);
    };
    // vergangene Zyklen: erkannter oder rückgerechneter Eisprung
    for (const c of cyc) {
      if (c === cur) continue;
      if (c.ovu) markWindow(c.ovu.day, c.ovu.confirmed ? 'bestätigt' : 'lh');
      else if (c.next) markWindow(toNum(c.next) - st.luteal, 'geschätzt');
    }
    markWindow(ovuDay, cur.ovu ? (cur.ovu.confirmed ? 'bestätigt' : 'lh') : 'geschätzt');

    // Zukunft: 6 Zyklen voraus
    let s = nextStart;
    for (let k = 0; k < 6; k++) {
      markWindow(s + len - st.luteal, 'geschätzt');
      for (let i = 0; i < st.periodLen; i++) mark(s + i, 'predPeriod');
      out.upcoming.push({ start: toStr(s), end: toStr(s + st.periodLen - 1),
        ovu: toStr(s + len - st.luteal), fertileStart: toStr(s + len - st.luteal - 5), fertileEnd: toStr(s + len - st.luteal + 1) });
      s += len;
    }
    // erster Eintrag der Liste: aktuelles Fenster statt dem des Folgezyklus
    out.upcoming.unshift({ start: null, ovu: out.ovu.day, fertileStart: out.fertileStart, fertileEnd: out.fertileEnd });
    return out;
  }

  // Chance für einen Tag (Abstand zum Eisprung)
  function chance(offset) {
    if (offset === undefined || offset === null) return null;
    if (offset >= -2 && offset <= 0) return { level: 'hoch', pct: WILCOX[String(offset)] };
    if (offset >= -5 && offset <= -3) return { level: 'mittel', pct: WILCOX[String(offset)] };
    if (offset === 1) return { level: 'gering', pct: null };
    return null;
  }

  // Schwangerschaft: Gestationsalter und Termin (Naegele, um Zykluslänge korrigiert)
  function pregnancy(lmp, cycleLen, today) {
    today = today || todayStr();
    const d = diff(lmp, today);
    const due = toStr(toNum(lmp) + 280 + Math.round((cycleLen || 28) - 28));
    return { weeks: Math.floor(d / 7), days: d % 7, ssw: Math.floor(d / 7) + 1, due, toDue: diff(today, due),
      trimester: d < 14 * 7 ? 1 : d < 28 * 7 ? 2 : 3 };
  }

  // Hinweise, wann ärztlicher Rat sinnvoll ist
  function hints(state, p) {
    const h = [];
    const s = state.settings || {};
    if (p.stats.n >= 3) {
      if (p.stats.minLen < 21) h.push('Ein Zyklus war kürzer als 21 Tage. Das ist mit der Frauenärztin besprechenswert.');
      if (p.stats.maxLen > 35) h.push('Ein Zyklus war länger als 35 Tage. Lange Zyklen können den Eisprung verschieben, das kann man abklären.');
      if (p.stats.maxLen - p.stats.minLen > 9) h.push('Die Zykluslänge schwankt stark (über 9 Tage). Vorhersagen sind dann unsicher; LH-Tests helfen mehr als der Kalender.');
    }
    if (p.cycles.some((c) => c.periodLen > 7)) h.push('Eine Blutung dauerte länger als 7 Tage. Bitte ärztlich abklären lassen.');
    if (s.goal === 'kinderwunsch' && s.ttcSince) {
      const months = diff(s.ttcSince, p.today) / 30.4;
      const limit = s.age && s.age >= 35 ? 6 : 12;
      if (months >= limit) h.push(`Ihr versucht es seit über ${limit} Monaten. Ab hier wird eine Abklärung bei Frauenärztin oder Kinderwunschzentrum empfohlen, für beide Partner.`);
    }
    return h;
  }

  // Kalenderdatei (.ics) für den Partner
  function ics(p, opts) {
    opts = opts || {};
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zyklus//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Zyklus'];
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ev = (start, endIncl, title, i) => {
      lines.push('BEGIN:VEVENT', `UID:zyklus-${start}-${i}@lokal`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(endIncl, 1).replace(/-/g, '')}`,
        `SUMMARY:${title}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
    };
    p.upcoming.forEach((u, i) => {
      if (toNum(u.fertileEnd) >= toNum(p.today)) ev(u.fertileStart, u.fertileEnd, opts.fertileTitle || 'Fruchtbare Tage', i);
      if (toNum(u.ovu) >= toNum(p.today)) ev(u.ovu, u.ovu, opts.ovuTitle || 'Eisprung (geschätzt)', i + 100);
      if (u.start && opts.period !== false) ev(u.start, u.end, 'Periode erwartet', i + 200);
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  const api = { toNum, toStr, todayStr, addDays, diff, periodStarts, periodLength, detectOvulation, cycles, stats, predict, chance, pregnancy, hints, ics, WILCOX, DEFAULTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logik = api;
})(typeof window !== 'undefined' ? window : globalThis);
