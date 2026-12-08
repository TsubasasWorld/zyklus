/* Zyklus – Oberfläche. Alle Daten bleiben im Browser dieses Geräts (localStorage). */
(function () {
  'use strict';
  const L = window.Logik;
  const PLAIN = 'zyklus_v1';
  const ENC = 'zyklus_enc_v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const FLOW = [['0', 'keine'], ['1', 'Schmier'], ['2', 'leicht'], ['3', 'mittel'], ['4', 'stark']];
  const MUCUS = [['trocken', 'trocken'], ['feucht', 'feucht'], ['cremig', 'cremig'], ['eiweiss', 'spinnbar / eiweißartig']];
  const SYMPT = ['Krämpfe', 'Kopfweh', 'Brustspannen', 'Blähbauch', 'Rückenweh', 'Müdigkeit', 'Übelkeit', 'Unreine Haut', 'Heißhunger', 'Mittelschmerz'];
  const MOOD = ['gut', 'energiegeladen', 'ruhig', 'gereizt', 'traurig', 'ängstlich', 'gestresst'];

  const fresh = () => ({ version: 1, settings: { goal: 'kinderwunsch', cycleLen: 28, periodLen: 5, luteal: 14, showPct: false, folic: true, ttcSince: null, age: null }, days: {}, pregnancy: null });

  let state = fresh();
  let cryptoKey = null, cryptoSalt = null;
  let tab = 'heute';
  let calMonth = null; // 'YYYY-MM'
  let chartCycle = null;

  /* ---------- Speichern / Verschlüsseln ---------- */
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hasCrypto = !!(window.crypto && crypto.subtle);

  async function deriveKey(pin, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, new TextEncoder().encode(JSON.stringify(obj)));
    return JSON.stringify({ salt: b64(cryptoSalt), iv: b64(iv), ct: b64(new Uint8Array(ct)) });
  }
  async function decrypt(raw, pin) {
    const o = JSON.parse(raw);
    const salt = unb64(o.salt);
    const key = await deriveKey(pin, salt);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct));
    cryptoKey = key; cryptoSalt = salt;
    return JSON.parse(new TextDecoder().decode(pt));
  }

  let saveChain = Promise.resolve();
  function save() {
    saveChain = saveChain.then(async () => {
      try {
        if (cryptoKey) { localStorage.setItem(ENC, await encrypt(state)); localStorage.removeItem(PLAIN); }
        else { localStorage.setItem(PLAIN, JSON.stringify(state)); localStorage.removeItem(ENC); }
      } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message); }
    });
    return saveChain;
  }
  function normalize(s) {
    const f = fresh();
    s = s && typeof s === 'object' ? s : {};
    return { version: 1, settings: Object.assign(f.settings, s.settings || {}), days: s.days || {}, pregnancy: s.pregnancy || null };
  }

  /* ---------- Hilfen ---------- */
  function fmt(s, opt) {
    if (!s) return '–';
    const n = L.toNum(s), d = new Date(n * 86400000);
    const wd = WT[d.getUTCDay()], day = d.getUTCDate(), mo = d.getUTCMonth();
    if (opt === 'kurz') return `${day}. ${MONATE[mo].slice(0, 3)}.`;
    return `${wd}, ${day}. ${MONATE[mo]}`;
  }
  function relDays(n) { return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n > 0 ? `in ${n} Tagen` : `vor ${-n} Tagen`; }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }
  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      navigator.share({ files: [file], title: name }).catch(() => {});
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const entry = (d) => state.days[d] || {};
  function setEntry(d, e) {
    const clean = {};
    for (const [k, v] of Object.entries(e)) {
      if (v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length) || (k === 'flow' && v === 0)) continue;
      clean[k] = v;
    }
    if (Object.keys(clean).length) state.days[d] = clean; else delete state.days[d];
  }

  /* ---------- Rendern ---------- */
  function render() {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const p = L.predict(state, L.todayStr());
    const v = $('#view');
    v.innerHTML = tab === 'heute' ? viewHeute(p) : tab === 'kalender' ? viewKalender(p) : tab === 'verlauf' ? viewVerlauf(p) : viewMehr(p);
    bindView(p);
  }

  function ring(day, len, color) {
    const r = 92, c = 2 * Math.PI * r;
    const frac = Math.max(0, Math.min(1, day / len));
    return `<svg viewBox="0 0 210 210" aria-hidden="true"><circle cx="105" cy="105" r="${r}" fill="none" stroke="var(--line)" stroke-width="14"/>
      <circle cx="105" cy="105" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}"/></svg>`;
  }

  function viewOnboarding() {
    const t = L.todayStr();
    return `<h1>Willkommen</h1>
    <div class="card"><p>Diese App rechnet Periode, fruchtbare Tage und Eisprung aus. <b>Alle Daten bleiben auf diesem Handy</b>: kein Konto, kein Server, keine Werbung.</p></div>
    <div class="card">
      <div class="field"><span class="fl">Wann hat die letzte Periode begonnen?</span><input type="date" id="ob-start" max="${t}" value="${L.addDays(t, -10)}"></div>
      <div class="field"><span class="fl">Wie viele Tage dauert die Periode meistens?</span><input type="number" id="ob-plen" min="2" max="10" value="5"></div>
      <div class="field"><span class="fl">Wie lang ist der Zyklus ungefähr? (Tage von Periode zu Periode)</span><input type="number" id="ob-clen" min="20" max="45" value="28"></div>
      <div class="field"><span class="fl">Ziel</span><div class="chips" id="ob-goal">
        <button class="chip on f" data-v="kinderwunsch">Wir wünschen uns ein Kind</button>
        <button class="chip" data-v="zyklus">Nur Zyklus beobachten</button></div></div>
      <button class="btn full" id="ob-go">Los geht's</button>
      <p class="small muted" style="margin-top:12px">Frühere Perioden kannst du danach im Kalender nachtragen. Je mehr Zyklen eingetragen sind, desto genauer wird die Vorhersage.</p>
    </div>`;
  }

  function statusFor(p) {
    const t = p.today, e = entry(t), cd = p.cycleDay;
    const inPeriod = (cd <= p.current.periodLen && (L.toNum(t) - L.toNum(p.current.start)) < p.current.periodLen) || (e.flow >= 2);
    const cal = p.cal[t] || {};
    const kw = state.settings.goal === 'kinderwunsch';
    if (inPeriod && cd <= 10) return { cls: 'p', color: 'var(--period)', text: `Periode · Tag ${cd}`, sub: kw ? 'Guter Zeitpunkt für Folsäure-Routine und Ruhe.' : '' };
    if (p.late > 0) return { cls: 'w', color: 'var(--warn)', text: `Periode ${p.late} ${p.late === 1 ? 'Tag' : 'Tage'} später als erwartet`, sub: kw ? 'Ein Schwangerschaftstest ist jetzt aussagekräftig. Morgenurin nehmen.' : 'Kleine Verschiebungen sind normal (Stress, Krankheit, Reisen).' };
    if (cal.fertile !== undefined && L.toNum(t) <= L.toNum(p.fertileEnd)) {
      const ch = L.chance(cal.fertile);
      const pct = state.settings.showPct && ch && ch.pct ? ` (ca. ${ch.pct} %)` : '';
      const head = cal.fertile === 0 ? 'Eisprung heute' + (p.ovu.method === 'kalender' ? ' (geschätzt)' : '') : 'Fruchtbare Tage';
      return { cls: 'f', color: 'var(--fertile)', text: head, sub: ch ? `Empfängnis-Chance heute: ${ch.level}${pct}` : '' };
    }
    const toF = L.diff(t, p.fertileStart);
    if (toF > 0) return { cls: '', color: 'var(--accent)', text: `Fruchtbare Tage ${relDays(toF)}`, sub: `Periode erwartet ${relDays(L.diff(t, p.nextStart))}` };
    const toP = L.diff(t, p.nextStart);
    return { cls: '', color: 'var(--accent)', text: `Periode ${relDays(toP)}`, sub: p.ovu.confirmed ? 'Eisprung durch Temperatur bestätigt.' : kw ? `Test ab ${fmt(p.testDay, 'kurz')} sinnvoll, falls die Periode ausbleibt.` : '' };
  }

  function ovuBadge(m) {
    return m === 'temp' ? '<span class="badge ok">Temperatur bestätigt</span>' : m === 'lh' ? '<span class="badge ok">nach LH-Test</span>' : '<span class="badge">geschätzt</span>';
  }

  function viewHeute(p) {
    if (state.pregnancy) return viewSchwanger(p);
    if (p.noData) return viewOnboarding();
    const t = p.today, s = statusFor(p), len = Math.max(p.cycleDay, Math.round(p.stats.cycleLen));
    const kw = state.settings.goal === 'kinderwunsch';
    const e = entry(t);
    const hints = L.hints(state, p);
    let html = `<div class="card hero"><div class="ring">${ring(p.cycleDay, len, s.color)}
      <div class="c"><div class="big">${p.cycleDay}</div><div class="lbl">Zyklustag</div></div></div>
      <div class="status ${s.cls}">${esc(s.text)}</div>${s.sub ? `<div class="sub">${esc(s.sub)}</div>` : ''}</div>
    <div class="quick">
      <button class="btn" data-act="edit" data-d="${t}">＋ Heute eintragen</button>
      ${e.flow >= 2 ? `<button class="btn sec" data-act="edit" data-d="${t}">Blutung: ${FLOW[e.flow][1]}</button>` : `<button class="btn p" data-act="periodStart">Periode hat begonnen</button>`}
    </div>
    <div class="grid2">
      <div class="card"><div class="kpi-l">Nächste Periode</div><div class="kpi">${fmt(p.nextStart, 'kurz')}</div><div class="small muted">± ${p.nextRange} ${p.nextRange === 1 ? 'Tag' : 'Tage'} · ${relDays(L.diff(t, p.nextStart))}</div></div>
      <div class="card"><div class="kpi-l">Eisprung</div><div class="kpi">${fmt(p.ovu.day, 'kurz')}</div><div class="small">${ovuBadge(p.ovu.method)}</div></div>
    </div>
    <div class="card" style="margin-top:12px"><div class="kpi-l">Fruchtbares Fenster</div>
      <div class="kpi">${fmt(p.fertileStart, 'kurz')} – ${fmt(p.fertileEnd, 'kurz')}</div>
      ${kw ? `<p class="small muted" style="margin-top:6px">Beste Tage: ${fmt(L.addDays(p.ovu.day, -2), 'kurz')} bis ${fmt(p.ovu.day, 'kurz')} Alle 1–2 Tage Sex im Fenster reicht, Spermien überleben bis zu 5 Tage.</p>` : ''}
    </div>`;
    if (kw) {
      html += `<h3>Kinderwunsch</h3><div class="card">
        ${state.settings.folic ? `<label class="row check"><input type="checkbox" id="folic" ${e.folic ? 'checked' : ''}><span><b>Folsäure heute genommen</b><br><span class="small muted">400 µg täglich, schon vor der Empfängnis</span></span></label>` : ''}
        <div class="row"><span>Schwangerschaftstest sinnvoll ab</span><b>${fmt(p.testDay, 'kurz')}</b></div>
        <div class="row"><span>Eisprung genauer bestimmen</span><span><button class="btn sec" data-act="lh" style="min-height:38px;padding:6px 12px">LH positiv</button></span></div>
      </div>
      <div class="card tip small">${tipFor(p)}</div>`;
    }
    if (hints.length) html += `<h3>Hinweise</h3>` + hints.map((h) => `<div class="card hint small"><b>Hinweis:</b> ${esc(h)}</div>`).join('');
    html += `<p class="small muted" style="text-align:center;margin-top:18px">Vorhersagen sind Schätzungen, kein Verhütungsmittel und keine ärztliche Diagnose.</p>`;
    return html;
  }

  function tipFor(p) {
    const st = p.stats;
    if (p.ovu.method === 'kalender' && !st.lutealLearned) return '<b>Tipp:</b> Eisprung-Tests (LH) ab ca. 3 Tagen vor dem Fenster machen. Ein positiver Test verschiebt die Vorhersage automatisch auf den richtigen Tag.';
    if (p.ovu.method === 'lh') return '<b>Tipp:</b> Morgens vor dem Aufstehen Temperatur messen. Steigt sie 3 Tage über die 6 Werte davor, bestätigt die App den Eisprung.';
    if (p.ovu.confirmed) return 'Eisprung in diesem Zyklus bestätigt. Die Periode wird über deine eigene Lutealphase berechnet' + (st.lutealLearned ? ` (${st.luteal} Tage, gelernt).` : '.');
    return `<b>Tipp:</b> Spinnbarer, eiweißartiger Zervixschleim zeigt die fruchtbarsten Tage an. Eintragen hilft beim nächsten Zyklus.`;
  }

  function viewSchwanger(p) {
    const pr = L.pregnancy(state.pregnancy.lmp, p.noData ? 28 : p.stats.cycleLen, L.todayStr());
    const steps = [
      [6, 'Ersttermin bei der Frauenärztin ausmachen (Herzschlag meist ab SSW 6–7 sichtbar).'],
      [16, 'Eltern-Kind-Pass: erste Untersuchung bis Ende der 16. SSW.'],
      [12, 'Ende des ersten Drittels. Folsäure kann nach ärztlicher Rücksprache enden.'],
      [28, 'Beginn des letzten Drittels.'],
      [40, 'Errechneter Geburtstermin.'],
    ].sort((a, b) => a[0] - b[0]).filter((x) => x[0] >= pr.ssw - 1).slice(0, 3);
    return `<h1>Schwanger</h1>
      <div class="card preg"><div class="big">${pr.weeks}+${pr.days}</div><div class="muted">${pr.ssw}. Schwangerschaftswoche · ${pr.trimester}. Drittel</div>
      <div class="status" style="margin-top:12px">Termin: ${fmt(pr.due)} ${pr.due.slice(0, 4)}</div><div class="sub">noch ${pr.toDue} Tage (nach Naegele, die Ärztin legt ihn per Ultraschall fest)</div></div>
      <h3>Als Nächstes</h3>${steps.map((s) => `<div class="card small"><b>SSW ${s[0]}:</b> ${esc(s[1])}</div>`).join('')}
      <p class="small muted">Beendest du den Modus unter „Mehr“, läuft der Zyklus-Tracker normal weiter.</p>`;
  }

  /* Kalender */
  function viewKalender(p) {
    const t = L.todayStr();
    if (!calMonth) calMonth = t.slice(0, 7);
    const [y, m] = calMonth.split('-').map(Number);
    const first = `${calMonth}-01`;
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    let cells = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < lead; i++) cells += '<div class="d out"></div>';
    for (let i = 0; i < dim; i++) {
      const d = L.addDays(first, i), e = entry(d), c = p.cal[d] || {};
      const cls = ['d'];
      const future = L.toNum(d) > L.toNum(t);
      if (e.flow >= 2) cls.push('per');
      else if (e.flow === 1) cls.push('spot');
      else if (c.predPeriod && future && !state.pregnancy) cls.push('pp');
      if (!cls.includes('per') && !state.pregnancy) {
        if (c.ovu) cls.push('ovu', c.ovu === 'geschätzt' ? 'est' : 'ok');
        else if (c.fertile !== undefined) cls.push('fer');
      }
      if (d === t) cls.push('today');
      const dots = [];
      if (e.sex) dots.push('<i title="Sex"></i>');
      if (e.lh === 'pos' || e.test) dots.push('<i style="background:var(--warn)"></i>');
      if (e.temp) dots.push('<i style="background:var(--muted)"></i>');
      cells += `<button class="${cls.join(' ')}" data-act="edit" data-d="${d}" aria-label="${fmt(d)}">${i + 1}${dots.length ? `<span class="dots">${dots.join('')}</span>` : ''}</button>`;
    }
    return `<h1>Kalender</h1><div class="card">
      <div class="calnav"><button data-act="mon" data-v="-1" aria-label="Voriger Monat">‹</button><span class="m">${MONATE[m - 1]} ${y}</span><button data-act="mon" data-v="1" aria-label="Nächster Monat">›</button></div>
      <div class="cal">${cells}</div>
      <div class="legend"><span class="lg-p">Periode</span><span class="lg-pp">erwartet</span><span class="lg-f">fruchtbar</span><span class="lg-o">Eisprung</span><span class="lg-x">Eintrag</span></div>
    </div>
    <p class="small muted">Tippe auf einen Tag zum Eintragen oder Nachtragen. Eisprung mit Rand = geschätzt, voll = per LH-Test oder Temperatur.</p>
    ${calMonth !== t.slice(0, 7) ? '<button class="btn ghost full" data-act="mon" data-v="0">Zu heute</button>' : ''}`;
  }

  /* Verlauf */
  function viewVerlauf(p) {
    if (p.noData) return `<h1>Verlauf</h1><div class="card">Noch keine Periode eingetragen.</div>`;
    const st = p.stats, cyc = p.cycles.slice().reverse();
    const r = (x) => (x == null ? '–' : Math.round(x * 10) / 10).toString().replace('.', ',');
    let reg = 'Noch zu wenige Zyklen für eine Aussage (ab 3).';
    if (st.cycleSd !== null) reg = st.maxLen - st.minLen <= 7 ? `Regelmäßig: ${st.minLen}–${st.maxLen} Tage.` : `Unregelmäßig: ${st.minLen}–${st.maxLen} Tage. LH-Tests sind hier verlässlicher als der Kalender.`;
    if (chartCycle === null || chartCycle >= p.cycles.length) chartCycle = p.cycles.length - 1;
    const rows = cyc.map((c) => `<tr><td>${fmt(c.start, 'kurz')}</td><td>${c.length || `<span class="muted">läuft</span>`}</td><td>${c.periodLen}</td>
      <td>${c.ovu ? `ZT ${L.diff(c.start, L.toStr(c.ovu.day)) + 1} ${c.ovu.confirmed ? 'Temp.' : 'LH'}` : '–'}</td><td>${c.luteal || '–'}</td></tr>`).join('');
    const opts = p.cycles.map((c, i) => `<option value="${i}" ${i === chartCycle ? 'selected' : ''}>Zyklus ab ${fmt(c.start, 'kurz')}</option>`).reverse().join('');
    return `<h1>Verlauf</h1>
      <div class="grid2">
        <div class="card"><div class="kpi-l">Ø Zykluslänge</div><div class="kpi">${st.n ? r(st.cycleLen) + ' T' : '–'}</div><div class="small muted">${st.n} ${st.n === 1 ? 'Zyklus' : 'Zyklen'}</div></div>
        <div class="card"><div class="kpi-l">Ø Periode</div><div class="kpi">${st.periodLen} T</div></div>
        <div class="card"><div class="kpi-l">Lutealphase</div><div class="kpi">${st.luteal} T</div><div class="small muted">${st.lutealLearned ? 'gelernt' : 'Standardwert'}</div></div>
        <div class="card"><div class="kpi-l">Schwankung</div><div class="kpi">${st.cycleSd !== null ? '± ' + r(st.cycleSd) + ' T' : '–'}</div></div>
      </div>
      <div class="card small" style="margin-top:12px">${esc(reg)}</div>
      <h3>Temperaturkurve</h3>
      <div class="card"><select id="chartsel">${opts}</select><div id="chart" style="margin-top:12px">${tempChart(p, p.cycles[chartCycle])}</div></div>
      <h3>Zyklen</h3>
      <div class="card"><table><tr><th>Beginn</th><th>Länge</th><th>Periode</th><th>Eisprung</th><th>Luteal</th></tr>${rows}</table></div>`;
  }

  function tempChart(p, c) {
    if (!c) return '';
    const end = c.next ? L.addDays(c.next, -1) : p.today;
    const n = L.diff(c.start, end) + 1;
    const pts = [];
    for (let i = 0; i < n; i++) { const d = L.addDays(c.start, i), e = entry(d); if (typeof e.temp === 'number') pts.push([i, e.temp, e]); }
    if (pts.length < 2) return '<p class="small muted">Noch keine Temperaturwerte in diesem Zyklus. Morgens direkt nach dem Aufwachen messen, immer gleich (Mund oder vaginal), dann eintragen.</p>';
    const W = 340, H = 180, pl = 34, pr = 8, pt = 10, pb = 24;
    const temps = pts.map((x) => x[1]);
    const lo = Math.floor((Math.min(...temps) - 0.1) * 10) / 10, hi = Math.ceil((Math.max(...temps) + 0.1) * 10) / 10;
    const X = (i) => pl + (i / Math.max(1, n - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - lo) / (hi - lo || 1)) * (H - pt - pb);
    let g = '';
    for (let v = lo; v <= hi + 1e-9; v += 0.1) {
      const yy = Y(v).toFixed(1);
      g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-width="1"/>`;
      if (Math.round(v * 10) % 2 === 0) g += `<text x="${pl - 4}" y="${+yy + 3}" font-size="9" text-anchor="end" fill="var(--muted)">${v.toFixed(1).replace('.', ',')}</text>`;
    }
    for (let i = 0; i < n; i += 5) g += `<text x="${X(i).toFixed(1)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="var(--muted)">${i + 1}</text>`;
    if (c.ovu && c.ovu.coverline) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(c.ovu.coverline).toFixed(1)}" y2="${Y(c.ovu.coverline).toFixed(1)}" stroke="var(--fertile)" stroke-dasharray="4 3"/>`;
    if (c.ovu) { const ox = X(c.ovu.day - L.toNum(c.start)); g += `<line x1="${ox.toFixed(1)}" x2="${ox.toFixed(1)}" y1="${pt}" y2="${H - pb}" stroke="var(--fertile)" stroke-width="2" opacity=".5"/>`; }
    const path = pts.map((x, k) => `${k ? 'L' : 'M'}${X(x[0]).toFixed(1)},${Y(x[1]).toFixed(1)}`).join(' ');
    g += `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2"/>`;
    g += pts.map((x) => `<circle cx="${X(x[0]).toFixed(1)}" cy="${Y(x[1]).toFixed(1)}" r="3" fill="${x[2].flow >= 2 ? 'var(--period)' : 'var(--accent)'}"/>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Temperaturkurve">${g}</svg>
      <p class="small muted">${c.ovu && c.ovu.confirmed ? `Hochlage erkannt, Eisprung um ZT ${c.ovu.day - L.toNum(c.start) + 1}. Gestrichelt: Hilfslinie (höchster der 6 Werte davor).` : 'Noch kein Temperaturanstieg nach der 3-über-6-Regel.'}</p>`;
  }

  /* Mehr / Einstellungen */
  function viewMehr(p) {
    const s = state.settings;
    const pinOn = !!cryptoKey;
    return `<h1>Mehr</h1>
    <h3>Ziel</h3><div class="card">
      <div class="chips" id="goal"><button class="chip ${s.goal === 'kinderwunsch' ? 'on f' : ''}" data-v="kinderwunsch">Kinderwunsch</button><button class="chip ${s.goal !== 'kinderwunsch' ? 'on' : ''}" data-v="zyklus">Nur Zyklus</button></div>
      ${s.goal === 'kinderwunsch' ? `
      <div class="field"><span class="fl">Wir versuchen es seit</span><input type="date" id="ttc" value="${s.ttcSince || ''}" max="${p.today}"></div>
      <div class="field"><span class="fl">Alter (für den Arzt-Hinweis: ab 35 nach 6 statt 12 Monaten)</span><input type="number" id="age" min="15" max="55" value="${s.age || ''}"></div>
      <label class="row"><span>Folsäure-Erinnerung auf „Heute“</span><input type="checkbox" class="switch" id="folicset" ${s.folic ? 'checked' : ''}></label>
      <label class="row"><span>Prozent-Chancen anzeigen<br><span class="small muted">Aus = Ruhemodus, nur „hoch/mittel“</span></span><input type="checkbox" class="switch" id="pct" ${s.showPct ? 'checked' : ''}></label>` : ''}
    </div>
    <h3>Schwangerschaft</h3><div class="card">
      ${state.pregnancy ? `<p>Modus aktiv seit Periode vom ${fmt(state.pregnancy.lmp)}.</p><button class="btn ghost full" data-act="pregEnd">Schwangerschaftsmodus beenden</button>`
        : `<p class="small muted">Nach einem positiven Test: SSW und Geburtstermin statt Zyklus.</p><button class="btn sec full" data-act="pregStart" ${p.noData ? 'disabled' : ''}>Schwangerschaftsmodus starten</button>`}
    </div>
    <h3>Standardwerte (bis genug Zyklen da sind)</h3><div class="card">
      <div class="grid2" style="gap:10px"><div class="field" style="margin:0"><span class="fl">Zykluslänge</span><input type="number" id="clen" min="20" max="45" value="${s.cycleLen}"></div>
      <div class="field" style="margin:0"><span class="fl">Periodenlänge</span><input type="number" id="plen" min="2" max="10" value="${s.periodLen}"></div></div>
    </div>
    <h3>Partner-Kalender</h3><div class="card">
      <p class="small">Kalenderdatei mit fruchtbaren Tagen, Eisprung und erwarteter Periode für die nächsten 6 Zyklen. Aufs Handy des Partners schicken und öffnen.</p>
      <label class="row"><span>Periode mit exportieren</span><input type="checkbox" class="switch" id="icsP" checked></label>
      <label class="row"><span>Neutrale Titel („💚“ statt „Fruchtbare Tage“)</span><input type="checkbox" class="switch" id="icsN"></label>
      <button class="btn f full" data-act="ics" ${p.noData ? 'disabled' : ''}>Kalenderdatei (.ics) erstellen</button>
      <p class="small muted" style="margin-top:8px">Achtung: was im Google- oder iCloud-Kalender landet, liegt dort auf deren Servern.</p>
    </div>
    <h3>Datenschutz</h3><div class="card">
      ${hasCrypto ? (pinOn
        ? `<p class="small">PIN aktiv, Daten sind verschlüsselt (AES-256).</p><div class="quick" style="margin:0"><button class="btn sec" data-act="lockNow">Jetzt sperren</button><button class="btn ghost" data-act="pinOff">PIN entfernen</button></div>`
        : `<p class="small">Optional: PIN setzen. Die Daten werden dann verschlüsselt gespeichert. <b>PIN vergessen = Daten weg</b> (außer Backup).</p><button class="btn sec full" data-act="pinOn">PIN festlegen</button>`)
        : '<p class="small muted">Verschlüsselung braucht eine https-Adresse.</p>'}
    </div>
    <h3>Backup</h3><div class="card">
      <p class="small">Daten liegen nur auf diesem Gerät. Ab und zu ein Backup machen, z. B. vor einem Handywechsel.</p>
      <div class="quick" style="margin:0"><button class="btn sec" data-act="export">Backup speichern</button><button class="btn ghost" data-act="import">Backup laden</button></div>
      <input type="file" id="importfile" accept=".json,application/json" hidden>
      <p class="small muted" style="margin-top:8px">${Object.keys(state.days).length} Tage eingetragen.</p>
    </div>
    <h3>Über</h3><div class="card small">
      <p><b>Zyklus</b> rechnet mit Kalender, LH-Tests und Basaltemperatur (vereinfachte 3-über-6-Regel). Chancen je Tag nach Wilcox et al. (NEJM 1995), Geburtstermin nach Naegele.</p>
      <p class="muted">Kein Verhütungsmittel, kein Medizinprodukt. Bei Fragen zur Fruchtbarkeit: Frauenärztin.</p>
    </div>
    <button class="btn danger full" data-act="wipe" style="margin-top:8px">Alle Daten löschen</button>`;
  }

  /* Tages-Editor */
  function openEditor(d) {
    const e = Object.assign({}, entry(d));
    const kw = state.settings.goal === 'kinderwunsch';
    const chipRow = (key, list, cls) => `<div class="chips" data-key="${key}">${list.map(([v, l]) => `<button class="chip ${String(e[key] ?? (key === 'flow' ? '0' : '')) === v ? 'on ' + (v && v !== '0' ? cls : 'none') : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const multi = (key, list) => `<div class="chips" data-multi="${key}">${list.map((v) => `<button class="chip ${(e[key] || []).includes(v) ? 'on' : ''}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>`;
    const sh = $('#sheet');
    sh.innerHTML = `<div class="in" role="dialog" aria-label="Tag eintragen"><div class="hd"><h2>${fmt(d)}</h2><button class="x" data-close aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>
      <div class="field"><span class="fl">Blutung</span>${chipRow('flow', FLOW, 'p')}</div>
      <div class="field"><span class="fl">Basaltemperatur (°C, morgens vor dem Aufstehen)</span><input type="text" id="ed-temp" inputmode="decimal" autocomplete="off" placeholder="z. B. 36,45" value="${e.temp != null ? String(e.temp).replace(".", ",") : "" }"></div>
      <div class="field"><span class="fl">Eisprungtest (LH)</span>${chipRow('lh', [['', '–'], ['neg', 'negativ'], ['pos', 'positiv']], 'f')}</div>
      <div class="field"><span class="fl">Zervixschleim</span>${chipRow('mucus', [['', '–'], ...MUCUS], 'f')}</div>
      <label class="row check"><input type="checkbox" id="ed-sex" ${e.sex ? 'checked' : ''}><span>Sex</span></label>
      ${kw ? `<label class="row check"><input type="checkbox" id="ed-folic" ${e.folic ? 'checked' : ''}><span>Folsäure genommen</span></label>
      <div class="field"><span class="fl">Schwangerschaftstest</span>${chipRow('test', [['', '–'], ['neg', 'negativ'], ['pos', 'positiv']], 'f')}</div>` : ''}
      <div class="field"><span class="fl">Körper</span>${multi('symptoms', SYMPT)}</div>
      <div class="field"><span class="fl">Stimmung</span>${multi('mood', MOOD)}</div>
      <div class="field"><span class="fl">Notiz</span><textarea id="ed-note" maxlength="500">${esc(e.note || '')}</textarea></div>
      <button class="btn full" id="ed-save">Speichern</button>
      ${state.days[d] ? '<button class="btn danger full" id="ed-del" style="margin-top:8px">Eintrag löschen</button>' : ''}
    </div>`;
    sh.hidden = false;
    sh.querySelectorAll('[data-key]').forEach((row) => row.addEventListener('click', (ev) => {
      const b = ev.target.closest('.chip'); if (!b) return;
      const key = row.dataset.key, cls = key === 'flow' ? 'p' : 'f';
      row.querySelectorAll('.chip').forEach((c) => c.classList.remove('on', 'p', 'f', 'none'));
      b.classList.add('on', b.dataset.v && b.dataset.v !== '0' ? cls : 'none');
      e[key] = key === 'flow' ? Number(b.dataset.v) : b.dataset.v || null;
    }));
    sh.querySelectorAll('[data-multi]').forEach((row) => row.addEventListener('click', (ev) => {
      const b = ev.target.closest('.chip'); if (!b) return;
      const key = row.dataset.multi, v = b.dataset.v;
      const set = new Set(e[key] || []);
      set.has(v) ? set.delete(v) : set.add(v);
      e[key] = [...set]; b.classList.toggle('on');
    }));
    $('#ed-save').onclick = () => {
      const tv = $('#ed-temp').value.replace(',', '.');
      if (tv) {
        const t = parseFloat(tv);
        if (!(t >= 35 && t <= 38.5)) { toast('Temperatur bitte zwischen 35 und 38,5 °C'); return; }
        e.temp = Math.round(t * 100) / 100;
      } else e.temp = null;
      e.sex = $('#ed-sex').checked;
      if ($('#ed-folic')) e.folic = $('#ed-folic').checked;
      e.note = $('#ed-note').value.trim();
      const wasPos = entry(d).test === 'pos';
      setEntry(d, e);
      save(); closeSheet(); render(); toast('Gespeichert');
      if (e.test === 'pos' && !wasPos && !state.pregnancy) setTimeout(() => {
        if (confirm('Positiver Test – herzlichen Glückwunsch! Schwangerschaftsmodus starten?')) startPregnancy();
      }, 300);
    };
    const del = $('#ed-del');
    if (del) del.onclick = () => { if (confirm('Eintrag für diesen Tag löschen?')) { delete state.days[d]; save(); closeSheet(); render(); } };
    sh.querySelector('[data-close]').onclick = closeSheet;
    sh.onclick = (ev) => { if (ev.target === sh) closeSheet(); };
  }
  function closeSheet() { const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; }

  function startPregnancy() {
    const p = L.predict(state, L.todayStr());
    if (p.noData) return;
    state.pregnancy = { lmp: p.current.start };
    save(); tab = 'heute'; render();
  }

  /* PIN-Dialoge */
  function pinSheet(title, onOk) {
    const sh = $('#sheet');
    sh.innerHTML = `<div class="in"><div class="hd"><h2>${esc(title)}</h2><button class="x" data-close><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>
      <div class="field"><span class="fl">PIN (mind. 4 Ziffern)</span><input type="password" inputmode="numeric" id="pin1" autocomplete="new-password"></div>
      <div class="field"><span class="fl">PIN wiederholen</span><input type="password" inputmode="numeric" id="pin2" autocomplete="new-password"></div>
      <div class="err" id="pinerr"></div><button class="btn full" id="pinok">Festlegen</button></div>`;
    sh.hidden = false;
    sh.querySelector('[data-close]').onclick = closeSheet;
    $('#pinok').onclick = async () => {
      const a = $('#pin1').value, b = $('#pin2').value;
      if (a.length < 4) { $('#pinerr').textContent = 'Mindestens 4 Zeichen.'; return; }
      if (a !== b) { $('#pinerr').textContent = 'Die PINs stimmen nicht überein.'; return; }
      $('#pinok').disabled = true;
      await onOk(a); closeSheet();
    };
  }

  function showLock() {
    const lk = $('#lock');
    lk.innerHTML = `<div class="box"><div><svg class="i xl" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></div><h2>Zyklus ist gesperrt</h2>
      <input type="password" inputmode="numeric" id="unpin" autocomplete="current-password" aria-label="PIN">
      <div class="err" id="unerr"></div><button class="btn full" id="unok">Entsperren</button>
      <button class="btn ghost full" id="unreset" style="margin-top:28px">PIN vergessen? Alles zurücksetzen</button></div>`;
    lk.hidden = false;
    $('#view').innerHTML = ''; $('#tabs').hidden = true;
    const go = async () => {
      $('#unok').disabled = true;
      try { state = normalize(await decrypt(localStorage.getItem(ENC), $('#unpin').value)); lk.hidden = true; lk.innerHTML = ''; $('#tabs').hidden = false; render(); }
      catch (e) { $('#unerr').textContent = 'Falsche PIN.'; $('#unok').disabled = false; $('#unpin').select(); }
    };
    $('#unok').onclick = go;
    $('#unpin').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $('#unreset').onclick = () => {
      if (confirm('Alle Daten auf diesem Gerät endgültig löschen? Das geht nicht rückgängig. Ein Backup kannst du danach wieder laden.')) {
        localStorage.removeItem(ENC); localStorage.removeItem(PLAIN); location.reload();
      }
    };
    setTimeout(() => $('#unpin').focus(), 50);
  }

  /* ---------- Ereignisse ---------- */
  function bindView(p) {
    const v = $('#view');
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act, t = L.todayStr();
      if (act === 'edit') openEditor(b.dataset.d);
      else if (act === 'periodStart') {
        setEntry(t, Object.assign({}, entry(t), { flow: Math.max(3, entry(t).flow || 0) }));
        // Rest der erwarteten Periode bleibt offen: Tage werden einzeln eingetragen
        save(); render(); toast('Periode eingetragen. Tippe die nächsten Tage im Kalender an.');
      } else if (act === 'lh') {
        setEntry(t, Object.assign({}, entry(t), { lh: 'pos' })); save(); render(); toast('LH positiv: Eisprung wahrscheinlich morgen.');
      } else if (act === 'mon') {
        const dv = Number(b.dataset.v);
        if (dv === 0) calMonth = t.slice(0, 7);
        else { const [y, m] = calMonth.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + dv, 1)); calMonth = d.toISOString().slice(0, 7); }
        render();
      } else if (act === 'pregStart') { if (confirm(`Schwangerschaftsmodus mit Periodenbeginn ${fmt(p.current.start)} starten?`)) startPregnancy(); }
      else if (act === 'pregEnd') { if (confirm('Schwangerschaftsmodus beenden?')) { state.pregnancy = null; save(); render(); } }
      else if (act === 'ics') {
        const neutral = $('#icsN').checked;
        download('zyklus.ics', L.ics(p, { period: $('#icsP').checked, fertileTitle: neutral ? '💚' : 'Fruchtbare Tage', ovuTitle: neutral ? '💚💚' : 'Eisprung (geschätzt)' }), 'text/calendar');
      } else if (act === 'export') download(`zyklus-backup-${t}.json`, JSON.stringify(state, null, 1), 'application/json');
      else if (act === 'import') $('#importfile').click();
      else if (act === 'pinOn') pinSheet('PIN festlegen', async (pin) => {
        cryptoSalt = crypto.getRandomValues(new Uint8Array(16)); cryptoKey = await deriveKey(pin, cryptoSalt);
        await save(); render(); toast('PIN aktiv, Daten verschlüsselt');
      });
      else if (act === 'pinOff') { if (confirm('PIN entfernen? Die Daten liegen dann unverschlüsselt im Browser.')) { cryptoKey = null; cryptoSalt = null; await save(); render(); } }
      else if (act === 'lockNow') { cryptoKey = null; state = fresh(); showLock(); }
      else if (act === 'wipe') {
        if (confirm('Wirklich ALLE Einträge löschen? Das geht nicht rückgängig.') && confirm('Letzte Sicherheitsfrage: alles löschen?')) {
          state = fresh(); cryptoKey = null; localStorage.removeItem(ENC); localStorage.removeItem(PLAIN); render(); toast('Alles gelöscht');
        }
      }
    };
    // Onboarding
    const og = $('#ob-goal');
    if (og) {
      og.onclick = (ev) => { const b = ev.target.closest('.chip'); if (!b) return; og.querySelectorAll('.chip').forEach((c) => c.classList.remove('on', 'f')); b.classList.add('on', b.dataset.v === 'kinderwunsch' ? 'f' : 'x'); };
      $('#ob-go').onclick = () => {
        const st = $('#ob-start').value, pl = Math.min(10, Math.max(2, parseInt($('#ob-plen').value, 10) || 5));
        const cl = Math.min(45, Math.max(20, parseInt($('#ob-clen').value, 10) || 28));
        if (!st) { toast('Bitte Datum wählen'); return; }
        if (L.toNum(st) > L.toNum(L.todayStr())) { toast('Das Datum liegt in der Zukunft'); return; }
        state.settings.goal = og.querySelector('.chip.on').dataset.v;
        state.settings.cycleLen = cl; state.settings.periodLen = pl;
        for (let i = 0; i < pl && L.toNum(L.addDays(st, i)) <= L.toNum(L.todayStr()); i++) setEntry(L.addDays(st, i), { flow: i === 0 || i === 1 ? 3 : 2 });
        save(); render();
      };
    }
    // Einstellungen
    const on = (id, fn, evn = 'change') => { const el = $('#' + id); if (el) el.addEventListener(evn, fn); };
    const goal = $('#goal');
    if (goal) goal.onclick = (ev) => { const b = ev.target.closest('.chip'); if (!b) return; state.settings.goal = b.dataset.v; save(); render(); };
    on('ttc', (e) => { state.settings.ttcSince = e.target.value || null; save(); });
    on('age', (e) => { state.settings.age = parseInt(e.target.value, 10) || null; save(); });
    on('folicset', (e) => { state.settings.folic = e.target.checked; save(); });
    on('pct', (e) => { state.settings.showPct = e.target.checked; save(); });
    on('clen', (e) => { const n = parseInt(e.target.value, 10); if (n >= 20 && n <= 45) { state.settings.cycleLen = n; save(); } });
    on('plen', (e) => { const n = parseInt(e.target.value, 10); if (n >= 2 && n <= 10) { state.settings.periodLen = n; save(); } });
    on('folic', (e) => { const t = L.todayStr(); setEntry(t, Object.assign({}, entry(t), { folic: e.target.checked })); save(); toast(e.target.checked ? 'Folsäure abgehakt' : 'Folsäure zurückgesetzt'); });
    on('chartsel', (e) => { chartCycle = Number(e.target.value); $('#chart').innerHTML = tempChart(p, p.cycles[chartCycle]); });
    on('importfile', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data || typeof data.days !== 'object') throw new Error('keine Zyklus-Datei');
        if (!confirm(`Backup mit ${Object.keys(data.days).length} Tagen laden? Die aktuellen Daten werden ersetzt.`)) return;
        state = normalize(data); await save(); render(); toast('Backup geladen');
      } catch (err) { toast('Datei nicht lesbar: ' + err.message); }
    });
  }

  document.getElementById('tabs').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    tab = b.dataset.tab; window.scrollTo(0, 0); render();
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  // Beim Zurückkommen am nächsten Tag neu rechnen
  let lastDay = L.todayStr();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && L.todayStr() !== lastDay && $('#lock').hidden) { lastDay = L.todayStr(); render(); }
  });

  /* ---------- Start ---------- */
  try {
    if (localStorage.getItem(ENC)) showLock();
    else { const raw = localStorage.getItem(PLAIN); if (raw) state = normalize(JSON.parse(raw)); render(); }
  } catch (e) { render(); toast('Speicher nicht verfügbar – im privaten Modus werden keine Daten behalten.'); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
