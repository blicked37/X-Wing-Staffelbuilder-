'use strict';
const VERSION = 'Version 2';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Speichern fehlgeschlagen'); } }
};
let C = null, SETS = [];          // Kartendaten, Sets
let coll = LS.get('xw_coll', { sets: {}, extra: {} });
let squads = LS.get('xw_squads', []);
let cur = LS.get('xw_cur', null);
let opt = LS.get('xw_opt', { onlyColl: true });
let play = LS.get('xw_play', { round: 1, ph: 0, a: '', b: '', first: 'Rot', done: [], atk: 3, def: 2 });
let gen = LS.get('xw_gen', { n: 6, edge: 2, gap: 1, src: 'coll', zones: ['klassisch'], scen: ['luftkampf'], res: null });

const FAC = { rebelalliance: 'Rebellenallianz', galacticempire: 'Galaktisches Imperium', scumandvillainy: 'Abschaum & Kriminelle', resistance: 'Widerstand', firstorder: 'Erste Ordnung', separatistalliance: 'Separatistenallianz', galacticrepublic: 'Galaktische Republik' };
const FMT = { s: 'Standard', w: 'Wild Space', e: 'Epic' };
const SLOT_DE = { Talent: 'Talent', Crew: 'Crew', Gunner: 'Bordschütze', Astromech: 'Astromech', Torpedo: 'Torpedo', Missile: 'Rakete', Cannon: 'Kanone', Modification: 'Modifikation', Configuration: 'Konfiguration', Sensor: 'Sensor', Tech: 'Technik', Illicit: 'Illegal', Title: 'Titel', Hardpoint: 'Waffenaufh.', Cargo: 'Fracht', Team: 'Team', Command: 'Kommando', 'Force Power': 'Machtkraft', 'Tactical Relay': 'Relais', Hyperdrive: 'Hyperantrieb', Device: 'Gerät', Turret: 'Turm' };
const sde = s => SLOT_DE[s] || s;

function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2200); }
const imgUrl = u => u ? (u.startsWith('~') ? C.gh + u.slice(1) : u) : '';
const thumb = (u, cls = 'thumb') => u ? `<img class="${cls}" loading="lazy" src="${esc(imgUrl(u))}" alt="" onerror="this.style.visibility='hidden'">` : `<div class="${cls}"></div>`;

/* ---------- Stichworte ---------- */
let KW_TOK = {}, KW_RE = null, KW_MAP = {};
function initGlossar() {
  const words = [];
  for (const g of window.GLOSSAR) for (const k of g.k) { KW_TOK[k.toLowerCase()] = g; KW_MAP[k.toLowerCase()] = g; words.push(k); }
  words.sort((a, b) => b.length - a.length);
  KW_RE = new RegExp('\\b(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s')).join('|') + ')\\b', 'gi');
}
function rich(text) {
  if (!text) return '';
  // [Token] → Chip; danach Begriffe im Fließtext markieren (nicht innerhalb von Tags)
  const parts = String(text).split(/(\[[^\]]*\])/);
  return parts.map(p => {
    const m = p.match(/^\[([^\]]*)\]$/);
    if (m) {
      const g = KW_TOK[m[1].toLowerCase()];
      return `<span class="tok" data-k="${esc(m[1])}">${esc(g ? g.t : m[1])}</span>`;
    }
    return esc(p).replace(KW_RE, w => `<span class="kw" data-k="${esc(w)}">${w}</span>`);
  }).join('');
}
function showTip(k) {
  const g = KW_MAP[k.toLowerCase().replace(/\s+/g, ' ')];
  const tip = $('#tip');
  if (!g) { tip.innerHTML = `<b>${esc(k)}</b>Schlüsselwort der Karte. Andere Karten können sich darauf beziehen.`; }
  else tip.innerHTML = `<b>${esc(g.t)}</b>${esc(g.d)}`;
  tip.hidden = false;
  clearTimeout(showTip.t); showTip.t = setTimeout(() => tip.hidden = true, 9000);
}
document.addEventListener('click', e => {
  const k = e.target.closest('[data-k]');
  if (k) { e.stopPropagation(); showTip(k.dataset.k); return; }
  if (!e.target.closest('#tip')) $('#tip').hidden = true;
}, true);

/* ---------- Sammlung ---------- */
function ownedCounts() {
  const o = { ship: {}, pilot: {}, upgrade: {}, obst: {} };
  for (const s of SETS) {
    const n = coll.sets[s.n] || 0; if (!n) continue;
    for (const t of ['ship', 'pilot', 'upgrade', 'obst']) for (const [x, c] of Object.entries(s[t] || {})) o[t][x] = (o[t][x] || 0) + c * n;
  }
  for (const [x, c] of Object.entries(coll.extra || {})) o.ship[x] = (o.ship[x] || 0) + c;
  return o;
}
// Karten, die in keinem Set vorkommen, gelten als vorhanden (unbekannte Quelle)
let KNOWN = { pilot: new Set(), upgrade: new Set(), ship: new Set() };
function collOn() { return Object.values(coll.sets).some(v => v > 0) || Object.values(coll.extra).some(v => v > 0); }

/* ---------- Staffel-Logik ---------- */
const sq = () => squads.find(s => s.id === cur);
function save() { LS.set('xw_squads', squads); LS.set('xw_cur', cur); }
const P = x => C.pilots[x], U = x => C.upgrades[x];
const shipOf = p => C.ships[p.s];
function pStats(p) { return p.st || shipOf(p).st; }
function pActs(p) { return p.a || shipOf(p).a; }
function upgCost(u, p) {
  if (u.c == null) return 0;
  if (typeof u.c === 'number') return u.c;
  const sh = shipOf(p);
  const key = u.c.v === 'initiative' ? String(p.i) : u.c.v === 'agility' ? String(pStats(p).agility ?? 0) : sh.sz;
  return u.c.m[key] ?? 0;
}
function shipCost(e) {
  const p = P(e.p); if (!p) return 0;
  let c = p.c || 0;
  if (!p.sld) for (const x of e.u || []) { const u = U(x); if (u) c += upgCost(u, p); }
  return c;
}
const total = s => s.ships.reduce((a, e) => a + shipCost(e), 0);
// Slots verteilen: Pilot-Slots + gewährte Slots, Aufwertungen belegen der Reihe nach
function slotsOf(e) {
  const p = P(e.p);
  const ups = p.sld ? p.sld : (e.u || []);
  const pool = (p.sl || []).map(t => ({ t, x: null, part: false }));
  for (const x of ups) { const u = U(x); if (!u) continue; for (const g of u.sd[0].gr || []) if (g.type === 'slot') for (let i = 0; i < (g.amount || 1); i++) pool.push({ t: g.value, x: null, part: false, gr: x }); }
  const loose = [];
  for (const x of ups) {
    const u = U(x); if (!u) continue;
    const need = u.sd[0].sl || []; let first = true, ok = true; const took = [];
    for (const t of need) { const s = pool.find(q => q.t === t && !q.x); if (s) { s.x = x; s.part = !first; first = false; took.push(s); } else ok = false; }
    if (!ok && !took.length) loose.push(x);
  }
  return { pool, loose, fixed: !!p.sld };
}
function freeTypes(e) { return slotsOf(e).pool.filter(s => !s.x).map(s => s.t); }
function restrictOk(u, p, e, s) {
  const sh = shipOf(p), st = pStats(p), ac = pActs(p);
  const eq = (e.u || []).map(U).filter(Boolean);
  for (const r of u.r || []) {
    let pass = false; const keys = Object.keys(r);
    for (const k of keys) {
      const v = r[k];
      if (k === 'factions' && v.includes(sh.f)) pass = true;
      else if (k === 'ships' && v.includes(sh.x)) pass = true;
      else if (k === 'sizes' && v.includes(sh.sz)) pass = true;
      else if (k === 'action' && (ac.some(a => a[0] === v.type && (!v.difficulty || a[1] === v.difficulty[0])) || eq.some(q => (q.sd[0].gr || []).some(g => g.type === 'action' && g.value.type === v.type)))) pass = true;
      else if (k === 'keywords' && (p.kw || []).some(w => v.includes(w))) pass = true;
      else if (k === 'names' && s.ships.some(o => o !== e && v.includes(P(o.p)?.n))) pass = true;
      else if (k === 'non-limited' && !p.l) pass = true;
      else if (k === 'shipAbility' && p.sa && v.includes(p.sa[0])) pass = true;
      else if (k === 'agility' && v.includes(st.agility)) pass = true;
      else if (k === 'arcs' && (st.atk || []).some(a => v.includes(a[0]))) pass = true;
      else if (k === 'initiative' && (v.max == null || p.i <= v.max) && (v.min == null || p.i >= v.min)) pass = true;
      else if (k === 'equipped' && eq.some(q => v.some(t => (q.sd[0].sl || []).includes(t)))) pass = true;
      else if (k === 'force_side' && (!p.fo || !p.fo[2] || v.some(x => p.fo[2].includes(x)))) pass = true;
      else if (k === 'standardized' || k === 'solitary') pass = true;
    }
    if (!pass) return false;
  }
  return true;
}
function usage(s) {
  const u = { ship: {}, pilot: {}, upgrade: {} };
  for (const e of s.ships) {
    const p = P(e.p); if (!p) continue;
    const sx = shipOf(p).x; u.ship[sx] = (u.ship[sx] || 0) + 1; u.pilot[e.p] = (u.pilot[e.p] || 0) + 1;
    if (!p.sld) for (const x of e.u || []) u.upgrade[x] = (u.upgrade[x] || 0) + 1;
  }
  return u;
}
function avail(type, x, s) {
  if (!collOn()) return 99;
  if (type !== 'ship' && !KNOWN[type].has(x)) return 99;
  const o = ownedCounts()[type][x] || 0; const used = usage(s)[type][x] || 0;
  return o - used;
}
function problems(s) {
  const out = []; const t = total(s);
  if (t > s.max) out.push(['bad', `Zu viele Punkte: ${t} von ${s.max}.`]);
  const names = {};
  for (const e of s.ships) {
    const p = P(e.p); if (!p) continue;
    if (p.l) names[p.n] = (names[p.n] || []).concat([p.l]);
    if (!p.leg.includes(s.fmt)) out.push(['bad', `${p.n} ist im Format ${FMT[s.fmt]} nicht erlaubt.`]);
    const ups = p.sld ? [] : (e.u || []);
    for (const x of ups) { const u = U(x); if (!u) continue; if (u.l) names[u.n] = (names[u.n] || []).concat([u.l]); if (!u.leg.includes(s.fmt)) out.push(['bad', `${u.n} ist im Format ${FMT[s.fmt]} nicht erlaubt.`]); }
    const sl = slotsOf(e); for (const x of sl.loose) out.push(['bad', `${U(x).n} passt bei ${p.n} in keinen freien Slot.`]);
  }
  for (const [n, l] of Object.entries(names)) if (l.length > Math.max(...l)) out.push(['bad', `„${n}“ ist begrenzt (•) und kommt ${l.length}× vor.`]);
  // Solitär / Standardisiert
  const sol = s.ships.filter(e => !P(e.p)?.sld && (e.u || []).some(x => (U(x)?.r || []).some(r => r.solitary)));
  if (sol.length > 1) out.push(['bad', 'Mehr als ein Schiff trägt eine Solitär-Aufwertung.']);
  for (const e of s.ships) for (const x of (P(e.p)?.sld ? [] : e.u || [])) {
    const u = U(x); if (!(u?.r || []).some(r => r.standardized)) continue;
    const sx = shipOf(P(e.p)).x;
    const others = s.ships.filter(o => o !== e && shipOf(P(o.p)).x === sx && !(o.u || []).includes(x));
    if (others.length) out.push(['warn', `${u.n} ist standardisiert: alle ${shipOf(P(e.p)).n} der Staffel sollten sie tragen.`]);
  }
  if (collOn()) {
    const own = ownedCounts(), us = usage(s);
    for (const [x, n] of Object.entries(us.ship)) if ((own.ship[x] || 0) < n) { const sh = Object.values(C.ships).find(q => q.x === x); out.push(['warn', `Sammlung: ${n}× ${sh?.n || x} benötigt, ${own.ship[x] || 0} vorhanden.`]); }
    for (const [x, n] of Object.entries(us.pilot)) if (KNOWN.pilot.has(x) && (own.pilot[x] || 0) < n) out.push(['warn', `Sammlung: Pilotenkarte ${P(x).n} fehlt (${own.pilot[x] || 0} vorhanden).`]);
    for (const [x, n] of Object.entries(us.upgrade)) if (KNOWN.upgrade.has(x) && (own.upgrade[x] || 0) < n) out.push(['warn', `Sammlung: Karte ${U(x).n} nur ${own.upgrade[x] || 0}× vorhanden.`]);
  }
  return out;
}

/* ---------- Sheet / Zurück-Geste ---------- */
let sheetOpen = false;
function openSheet(title, html, onBind) {
  $('#sh-t').textContent = title; $('#sh-b').innerHTML = html; $('#sh-b').scrollTop = 0;
  $('#sheet').hidden = false;
  if (!sheetOpen) { history.pushState({ sheet: 1 }, ''); sheetOpen = true; }
  onBind && onBind($('#sh-b'));
}
function closeSheet(fromPop) {
  if (!sheetOpen) return; $('#sheet').hidden = true; sheetOpen = false; $('#tip').hidden = true;
  if (!fromPop) { ignorePop = true; history.back(); }
}
let ignorePop = false;
$('#sh-x').onclick = () => closeSheet();
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
let lastBack = 0;
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  if (sheetOpen) { closeSheet(true); return; }
  if (tab === 'squad' && cur) { cur = null; save(); renderSquad(); history.pushState({ base: 1 }, ''); return; }
  if (tab !== 'squad') { setTab('squad'); history.pushState({ base: 1 }, ''); return; }
  const now = Date.now();
  if (now - lastBack < 2000) { history.back(); return; }
  lastBack = now; toast('Nochmal zurück zum Beenden'); history.pushState({ base: 1 }, '');
});

/* ---------- Tabs ---------- */
let tab = 'squad';
function setTab(t) {
  tab = t;
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  for (const v of ['squad', 'play', 'coll', 'gen']) $('#v-' + v).hidden = v !== t;
  $('#hpts').hidden = true; $('#title').textContent = 'X-Wing Staffelbuilder';
  if (t === 'squad') renderSquad(); else if (t === 'coll') renderColl(); else if (t === 'play') renderPlay(); else renderGen();
  window.scrollTo(0, 0);
}
document.querySelectorAll('nav.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

/* ---------- Staffeln: Liste ---------- */
function renderSquad() {
  const v = $('#v-squad'); const s = sq();
  if (!s) {
    $('#hpts').hidden = true; $('#title').textContent = 'X-Wing Staffelbuilder';
    v.innerHTML = `<div class="row" style="margin-bottom:12px"><button class="btn pri grow" id="new">+ Neue Staffel</button></div>
      ${squads.length ? '' : '<div class="empty">Noch keine Staffel. Leg los mit „Neue Staffel“.</div>'}
      <div class="list">${squads.map(q => `<button class="item" data-id="${q.id}"><div class="grow"><b>${esc(q.name)}</b><br><span class="small mu">${FAC[q.faction]} · ${FMT[q.fmt]} · ${q.ships.length} Schiffe</span></div><span class="pts ${total(q) > q.max ? 'over' : ''}">${total(q)}/${q.max}</span></button>`).join('')}</div>`;
    $('#new', v).onclick = newSquad;
    v.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { cur = b.dataset.id; save(); renderSquad(); window.scrollTo(0, 0); });
    return;
  }
  renderEditor(v, s);
}
function newSquad() {
  openSheet('Neue Staffel – Fraktion wählen', `<div class="list">${Object.entries(FAC).map(([k, n]) => `<button class="item" data-f="${k}"><b class="grow">${n}</b></button>`).join('')}</div>`, b => {
    b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => {
      const s = { id: 's' + Date.now().toString(36), name: FAC[x.dataset.f] + ' ' + (squads.filter(q => q.faction === x.dataset.f).length + 1), faction: x.dataset.f, fmt: 's', max: 200, ships: [] };
      squads.unshift(s); cur = s.id; save(); closeSheet(); renderSquad();
    });
  });
}

/* ---------- Staffel-Editor ---------- */
function renderEditor(v, s) {
  const t = total(s); const over = t > s.max;
  $('#title').textContent = s.name; const hp = $('#hpts'); hp.hidden = false; hp.textContent = `${t}/${s.max}`; hp.className = 'pts' + (over ? ' over' : '');
  const probs = problems(s);
  v.innerHTML = `
  <div class="row" style="margin-bottom:10px"><button class="btn sm" id="back">‹ Alle Staffeln</button><span class="grow"></span><button class="btn sm" id="exp">Teilen</button><button class="btn sm" id="more">⋯</button></div>
  <div class="card">
    <input type="text" id="nm" value="${esc(s.name)}" aria-label="Name der Staffel">
    <div class="small mu" style="margin:8px 0 4px">${FAC[s.faction]}</div>
    <div class="seg" id="fmt">${Object.entries(FMT).map(([k, n]) => `<button data-f="${k}" class="${s.fmt === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><span class="small mu">Max. Punkte</span><span class="grow"></span>
      <div class="cnt"><button id="pm">−</button><input type="number" id="max" value="${s.max}" style="width:80px;text-align:center" inputmode="numeric"><button id="pp">+</button></div></div>
    <div class="row small" style="margin-top:6px">${[100, 150, 200, 300].map(n => `<button class="btn sm" data-max="${n}">${n}</button>`).join('')}</div>
    <div class="bar ${over ? 'over' : ''}"><i style="width:${Math.min(100, s.max ? t / s.max * 100 : 0)}%"></i></div>
    <div class="row small" style="margin-top:4px"><span class="mu">${t} von ${s.max} Punkten</span><span class="grow"></span><span class="${over ? '' : 'mu'}">${over ? (t - s.max) + ' zu viel' : (s.max - t) + ' frei'}</span></div>
  </div>
  ${probs.map(p => `<div class="warn ${p[0] === 'bad' ? 'bad' : ''}">${esc(p[1])}</div>`).join('')}
  <div id="ships">${s.ships.map((e, i) => shipHtml(e, i, s)).join('')}</div>
  ${s.ships.length ? '' : '<div class="empty">Noch keine Schiffe in dieser Staffel.</div>'}
  <button class="btn pri" style="width:100%" id="add">+ Schiff hinzufügen</button>
  <label class="chk small mu" style="margin-top:8px"><input type="checkbox" id="oc" ${opt.onlyColl ? 'checked' : ''}> Nur Schiffe und Karten aus meiner Sammlung anbieten${collOn() ? '' : ' (Sammlung noch leer – zeigt alles)'}</label>`;
  $('#back', v).onclick = () => { cur = null; save(); renderSquad(); };
  $('#nm', v).onchange = e => { s.name = e.target.value.trim() || 'Staffel'; save(); $('#title').textContent = s.name; };
  v.querySelectorAll('#fmt button').forEach(b => b.onclick = () => { s.fmt = b.dataset.f; save(); renderSquad(); });
  const setMax = n => { s.max = Math.max(0, Math.min(1000, n | 0)); save(); renderSquad(); };
  $('#pm', v).onclick = () => setMax(s.max - 5); $('#pp', v).onclick = () => setMax(s.max + 5);
  $('#max', v).onchange = e => setMax(+e.target.value);
  v.querySelectorAll('[data-max]').forEach(b => b.onclick = () => setMax(+b.dataset.max));
  $('#add', v).onclick = () => pickShip(s);
  $('#oc', v).onchange = e => { opt.onlyColl = e.target.checked; LS.set('xw_opt', opt); };
  $('#exp', v).onclick = () => exportSquad(s);
  $('#more', v).onclick = () => squadMenu(s);
  v.querySelectorAll('[data-pilot]').forEach(b => b.onclick = () => showPilot(P(s.ships[+b.dataset.pilot].p)));
  v.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.slot.split(':').map(Number); pickUpgrade(s, i, j); });
  v.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const [a, i] = b.dataset.act.split(':'); const n = +i;
    if (a === 'del') { s.ships.splice(n, 1); }
    if (a === 'dup') { s.ships.splice(n + 1, 0, JSON.parse(JSON.stringify(s.ships[n]))); }
    if (a === 'up' && n > 0) { [s.ships[n - 1], s.ships[n]] = [s.ships[n], s.ships[n - 1]]; }
    save(); renderSquad();
  });
}
function shipHtml(e, i, s) {
  const p = P(e.p); if (!p) return `<div class="warn bad">Unbekannter Pilot (${esc(e.p)}) <button class="btn sm" data-act="del:${i}">Entfernen</button></div>`;
  const sh = shipOf(p); const sl = slotsOf(e);
  const slots = sl.pool.map((q, j) => {
    if (q.part) return `<span class="slot full lock"><small>${sde(q.t)}</small>↳ belegt</span>`;
    if (q.x) { const u = U(q.x); return `<button class="slot full ${sl.fixed ? 'lock' : ''}" data-slot="${i}:${j}"><small>${sde(q.t)}${sl.fixed ? '' : ' · ' + upgCost(u, p)}</small>${u.l ? '• ' : ''}${esc(u.n)}</button>`; }
    return `<button class="slot" data-slot="${i}:${j}"><small>${sde(q.t)}</small>+ frei</button>`;
  }).join('');
  return `<div class="ship"><div class="top">
    <button style="border:0;background:none;padding:0" data-pilot="${i}" aria-label="Karte ansehen">${thumb(p.img)}</button>
    <div class="grow"><div class="row" style="gap:4px"><span class="ini">${p.i}</span><span class="nm grow">${p.l ? '• ' : ''}${esc(p.n)}</span><span class="cost">${shipCost(e)}</span></div>
      <div class="small mu">${esc(sh.n)}${p.cap ? ' · ' + esc(p.cap) : ''}</div>
      ${statHtml(p)}
      <div class="row" style="gap:6px;margin-top:4px"><button class="btn sm" data-pilot="${i}">Karte</button><button class="btn sm" data-act="dup:${i}">Kopie</button>${i ? `<button class="btn sm" data-act="up:${i}">▲</button>` : ''}<button class="btn sm" data-act="del:${i}">Entfernen</button></div>
    </div></div>
    ${sl.fixed ? '<div class="small mu" style="padding:0 10px 4px">Feste Ausrüstung (im Pilotenpreis enthalten)</div>' : ''}
    <div class="slots">${slots || '<span class="small mu">Keine Aufwertungs-Slots</span>'}</div></div>`;
}
function statHtml(p) {
  const st = pStats(p); const o = [];
  for (const a of st.atk || []) o.push(`<span class="st a" title="${esc(a[0])}">${a[1]}${a[0] === 'Front Arc' ? '' : a[0] === 'Rear Arc' ? '↓' : a[0].includes('Turret') ? '⟳' : a[0].includes('Bullseye') ? '◎' : '*'}</span>`);
  if (st.agility != null) o.push(`<span class="st g">${st.agility}</span>`);
  if (st.hull != null) o.push(`<span class="st h">${st.hull}</span>`);
  if (st.shields) o.push(`<span class="st s">${st.shields}</span>`);
  if (p.fo) o.push(`<span class="st f">${p.fo[0]}</span>`);
  if (p.ch) o.push(`<span class="st c">${p.ch[0]}${p.ch[1] ? '↻' : ''}</span>`);
  return `<div class="stats">${o.join('')}</div>`;
}
const ACT_DE = { Focus: 'Fokus', Evade: 'Ausweichen', Lock: 'Zielerfassung', 'Barrel Roll': 'Fassrolle', Boost: 'Schub', Calculate: 'Berechnen', Reinforce: 'Verstärken', Coordinate: 'Koordinieren', Jam: 'Stören', Reload: 'Nachladen', Slam: 'SLAM', SLAM: 'SLAM', Cloak: 'Tarnen', 'Rotate Arc': 'Winkel drehen' };
function actHtml(acts) {
  return acts.map(a => {
    const one = (t, d) => `<span class="tok" data-k="${esc(t)}" style="${d === 'R' ? 'color:var(--bad);border-color:var(--bad)' : d === 'P' ? 'color:#a855f7' : ''}">${esc(ACT_DE[t] || t)}</span>`;
    return one(a[0], a[1]) + (a[2] ? ' ▸ ' + one(a[2], a[3]) : '');
  }).join(' ');
}
function showPilot(p) {
  const sh = shipOf(p);
  openSheet(p.n, `${p.img ? `<img class="bigcard" src="${esc(imgUrl(p.img))}" alt="Karte ${esc(p.n)}" onerror="this.remove()">` : ''}
    <div class="abil"><div class="row"><span class="ini">${p.i}</span><b class="grow">${p.l ? '• ' : ''}${esc(p.n)}</b><span class="cost">${p.c} Pkt.</span></div>
    <div class="small mu">${esc(sh.n)} · ${esc(FAC[sh.f])}${p.cap ? ' · „' + esc(p.cap) + '“' : ''}</div>${statHtml(p)}
    <div style="margin:6px 0">${actHtml(pActs(p))}</div>
    ${p.ab ? `<p>${rich(p.ab)}</p>` : ''}${p.tx ? `<p class="mu small"><i>${esc(p.tx)}</i></p>` : ''}
    ${p.sa ? `<p><b>${esc(p.sa[0])}:</b> ${rich(p.sa[1])}</p>` : ''}
    ${p.kw ? `<div>${p.kw.map(k => `<span class="badge kw" data-k="${esc(k)}">${esc(k)}</span>`).join('')}</div>` : ''}
    ${p.sl?.length ? `<div class="small mu" style="margin-top:6px">Slots: ${p.sl.map(t => `<span class="kw" data-k="${esc(t)}">${sde(t)}</span>`).join(', ')}</div>` : ''}
    ${p.sld ? `<div class="small" style="margin-top:6px"><b>Feste Ausrüstung:</b> ${p.sld.map(x => esc(U(x)?.n || x)).join(', ')}</div>` : ''}
    <div class="small mu" style="margin-top:6px">Erlaubt in: ${p.leg.split('').map(c => FMT[c]).join(', ') || '–'}</div></div>
    <p class="small mu">Tipp: Unterstrichene Begriffe antippen für eine Erklärung.</p>`);
}
function showUpgrade(u, p, onAdd) {
  openSheet(u.n, u.sd.map(sd => `${sd.img ? `<img class="bigcard" src="${esc(imgUrl(sd.img))}" alt="Karte ${esc(sd.t)}" onerror="this.remove()">` : ''}
    <div class="abil"><div class="row"><b class="grow">${u.l ? '• ' : ''}${esc(sd.t)}</b><span class="cost">${p ? upgCost(u, p) : (typeof u.c === 'number' ? u.c : 'variabel')} Pkt.</span></div>
    <div class="small mu">${(sd.sl || []).map(t => `<span class="kw" data-k="${esc(t)}">${sde(t)}</span>`).join(' + ')}</div>
    ${sd.atk ? `<div class="stats"><span class="st a">${sd.atk.value}</span><span class="small mu">Reichweite ${sd.atk.minrange}–${sd.atk.maxrange}${sd.atk.ordnance ? ' · <span class="kw" data-k="Ordnance">Ordnance</span>' : ''}</span></div>` : ''}
    ${sd.ch ? `<div class="stats"><span class="st c">${sd.ch[0]}${sd.ch[1] ? '↻' : ''}</span><span class="small mu kw" data-k="Charge">Ladungen</span></div>` : ''}
    ${sd.ab ? `<p>${rich(sd.ab)}</p>` : ''}${sd.tx ? `<p class="small mu"><i>${esc(sd.tx)}</i></p>` : ''}
    ${sd.sa ? `<p><b>${esc(sd.sa[0])}:</b> ${rich(sd.sa[1])}</p>` : ''}
    ${sd.dev ? `<p><b>${esc(sd.dev.n)}</b> (${esc(sd.dev.ty)}): ${rich(sd.dev.e)}</p>` : ''}
    ${typeof u.c === 'object' && u.c ? `<div class="small mu">Kosten je ${u.c.v === 'initiative' ? 'Initiative' : u.c.v === 'agility' ? 'Wendigkeit' : 'Größe'}: ${Object.entries(u.c.m).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>` : ''}
    </div>`).join('') + (onAdd ? `<button class="btn pri" style="width:100%" id="addu">Ausrüsten</button>` : ''), b => { if (onAdd) $('#addu', b).onclick = onAdd; });
}

/* ---------- Auswahl: Schiff & Pilot ---------- */
function pickShip(s) {
  const ships = Object.entries(C.ships).filter(([id, sh]) => sh.f === s.faction);
  const rows = ships.map(([id, sh]) => {
    const pil = Object.entries(C.pilots).filter(([x, p]) => p.s === id && p.leg.includes(s.fmt));
    if (!pil.length) return null;
    const a = avail('ship', sh.x, s); const na = opt.onlyColl && a <= 0;
    const min = Math.min(...pil.map(([, p]) => p.c));
    return { id, sh, n: pil.length, a, na, min };
  }).filter(Boolean).sort((a, b) => a.na - b.na || a.sh.n.localeCompare(b.sh.n));
  openSheet('Schiff wählen', `<input type="search" id="q" placeholder="Suchen …" style="margin-bottom:10px">
    <div class="list">${rows.map(r => `<button class="item ${r.na ? 'na' : ''}" data-s="${r.id}" data-q="${esc(r.sh.n.toLowerCase())}"><div class="grow"><b>${esc(r.sh.n)}</b><br><span class="small mu">${r.n} Piloten · ab ${r.min} Pkt. · ${({ Small: 'klein', Medium: 'mittel', Large: 'groß', Huge: 'riesig' })[r.sh.sz] || r.sh.sz}</span></div>
    ${collOn() ? `<span class="badge ${r.a > 0 ? 'ok' : 'bad'}">${r.a > 0 ? r.a + ' frei' : 'keins frei'}</span>` : ''}</button>`).join('') || '<div class="empty">Keine Schiffe für dieses Format.</div>'}</div>`, b => {
    $('#q', b).oninput = e => { const q = e.target.value.toLowerCase(); b.querySelectorAll('[data-q]').forEach(x => x.hidden = !x.dataset.q.includes(q)); };
    b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => pickPilot(s, x.dataset.s));
  });
}
function pickPilot(s, sid) {
  const sh = C.ships[sid];
  const pil = Object.entries(C.pilots).filter(([x, p]) => p.s === sid && p.leg.includes(s.fmt)).sort((a, b) => b[1].i - a[1].i || b[1].c - a[1].c);
  openSheet(sh.n, `<div class="small mu" style="margin-bottom:8px">${actHtml(sh.a)}</div><div class="list">${pil.map(([x, p]) => {
    const a = avail('pilot', x, s); const na = opt.onlyColl && collOn() && (a <= 0 || avail('ship', sh.x, s) <= 0);
    return `<div class="item ${na ? 'na' : ''}" style="cursor:default">
      <button style="border:0;background:none;padding:0" data-v="${x}">${thumb(p.img)}</button>
      <button style="border:0;background:none;padding:0;text-align:left;flex:1;color:inherit" data-p="${x}"><div class="row" style="gap:4px"><span class="ini">${p.i}</span><b class="grow">${p.l ? '• ' : ''}${esc(p.n)}</b><span class="cost">${p.c}</span></div>
      <div class="small mu">${p.cap ? esc(p.cap) : ''}${p.sld ? ' · feste Ausrüstung' : ''}</div>
      <div class="small">${(p.ab || p.tx || '').slice(0, 110).replace(/\[([^\]]*)\]/g, '$1')}${(p.ab || p.tx || '').length > 110 ? '…' : ''}</div>
      ${na ? '<span class="badge bad">nicht in der Sammlung frei</span>' : ''}</button></div>`;
  }).join('')}</div>`, b => {
    b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => showPilot(P(x.dataset.v)));
    b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { s.ships.push({ p: x.dataset.p, u: [] }); save(); closeSheet(); renderSquad(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50); });
  });
}

/* ---------- Auswahl: Aufwertung ---------- */
function pickUpgrade(s, i, j) {
  const e = s.ships[i]; const p = P(e.p); const sl = slotsOf(e); const slot = sl.pool[j];
  if (sl.fixed) { showUpgrade(U(slot.x), p); return; }
  const curX = slot.x;
  const base = { ...e, u: (e.u || []).filter(x => x !== curX) };
  const free = freeTypes(base);
  const list = Object.entries(C.upgrades).filter(([x, u]) => {
    const need = u.sd[0].sl || []; if (!need.includes(slot.t)) return false;
    if (!u.leg.includes(s.fmt) || u.slo) return false;
    const f = free.slice(); for (const t of need) { const k = f.indexOf(t); if (k < 0) return false; f.splice(k, 1); }
    return restrictOk(u, p, base, s);
  }).map(([x, u]) => ({ x, u, c: upgCost(u, p), a: avail('upgrade', x, s) + (x === curX ? 1 : 0) }))
    .sort((a, b) => a.u.n.localeCompare(b.u.n));
  const html = `${curX ? `<div class="item" style="cursor:default"><div class="grow"><b>Ausgerüstet:</b> ${esc(U(curX).n)}</div><button class="btn sm" id="rm">Entfernen</button></div><div style="height:8px"></div>` : ''}
    <input type="search" id="q" placeholder="Suchen …" style="margin-bottom:10px">
    <div class="list">${list.map(r => {
      const na = opt.onlyColl && collOn() && r.a <= 0;
      return `<div class="item ${na ? 'na' : ''}" data-q="${esc((r.u.n + ' ' + (r.u.sd[0].ab || '')).toLowerCase())}" style="cursor:default">
      <button style="border:0;background:none;padding:0" data-v="${r.x}">${thumb(r.u.sd[0].img)}</button>
      <button style="border:0;background:none;padding:0;text-align:left;flex:1;color:inherit" data-u="${r.x}"><div class="row"><b class="grow">${r.u.l ? '• ' : ''}${esc(r.u.n)}</b><span class="cost">${r.c}</span></div>
      <div class="small">${(r.u.sd[0].ab || r.u.sd[0].tx || '').slice(0, 100).replace(/\[([^\]]*)\]/g, '$1')}${(r.u.sd[0].ab || '').length > 100 ? '…' : ''}</div>
      ${(r.u.sd[0].sl || []).length > 1 ? `<span class="badge">belegt ${(r.u.sd[0].sl).map(sde).join(' + ')}</span>` : ''}${na ? '<span class="badge bad">nicht in der Sammlung frei</span>' : ''}</button></div>`;
    }).join('') || '<div class="empty">Keine passende Karte für diesen Slot.</div>'}</div>`;
  openSheet(`${sde(slot.t)} für ${p.n}`, html, b => {
    const rm = $('#rm', b); if (rm) rm.onclick = () => { e.u = base.u; save(); closeSheet(); renderSquad(); };
    $('#q', b).oninput = ev => { const q = ev.target.value.toLowerCase(); b.querySelectorAll('[data-q]').forEach(x => x.hidden = !x.dataset.q.includes(q)); };
    const equip = x => { e.u = base.u.concat([x]); save(); closeSheet(); renderSquad(); };
    b.querySelectorAll('[data-u]').forEach(x => x.onclick = () => equip(x.dataset.u));
    b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => showUpgrade(U(x.dataset.v), p, () => equip(x.dataset.v)));
  });
}

/* ---------- Teilen / Menü ---------- */
function squadText(s) {
  const lines = [`${s.name} – ${FAC[s.faction]} (${FMT[s.fmt]}) – ${total(s)}/${s.max} Punkte`];
  for (const e of s.ships) {
    const p = P(e.p); if (!p) continue;
    const ups = (p.sld || e.u || []).map(x => U(x)?.n).filter(Boolean);
    lines.push(`• ${p.n} (${shipOf(p).n}) – ${shipCost(e)}${ups.length ? '\n   ' + ups.join(', ') : ''}`);
  }
  return lines.join('\n');
}
function squadXws(s) {
  const slotKey = t => t.toLowerCase().replace(/\s+/g, '');
  return JSON.stringify({
    name: s.name, faction: s.faction, points: total(s), version: '2.0.0', format: FMT[s.fmt],
    pilots: s.ships.map(e => {
      const p = P(e.p); const ups = {};
      for (const x of (p.sld ? [] : e.u || [])) { const u = U(x); if (!u) continue; const k = slotKey(u.sd[0].sl[0] || 'other'); (ups[k] = ups[k] || []).push(x); }
      return { id: e.p, ship: shipOf(p).x, upgrades: ups };
    }),
    vendor: { 'x-wing-staffelbuilder': { builder: 'X-Wing Staffelbuilder' } }
  });
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Kopiert'); } catch (e) { prompt('Zum Kopieren:', t); } }
function exportSquad(s) {
  openSheet('Staffel teilen', `<textarea style="width:100%;min-height:180px;background:var(--card2);color:inherit;border:1px solid var(--bd);border-radius:10px;padding:10px;font:14px/1.4 monospace" readonly>${esc(squadText(s))}</textarea>
    <div class="row" style="margin-top:8px"><button class="btn pri grow" id="ct">Text kopieren</button>${navigator.share ? '<button class="btn grow" id="sh">Teilen …</button>' : ''}</div>
    <h3>Für andere Squadbuilder</h3><p class="small mu">XWS-Format – kann z. B. in YASB oder anderen Buildern importiert werden.</p>
    <button class="btn" style="width:100%" id="cx">XWS kopieren</button>`, b => {
    $('#ct', b).onclick = () => copy(squadText(s));
    $('#cx', b).onclick = () => copy(squadXws(s));
    const sh = $('#sh', b); if (sh) sh.onclick = () => navigator.share({ title: s.name, text: squadText(s) }).catch(() => { });
  });
}
function squadMenu(s) {
  openSheet('Staffel', `<div class="list">
    <button class="item" id="dupS"><b class="grow">Staffel kopieren</b></button>
    <button class="item" id="clr"><b class="grow">Alle Schiffe entfernen</b></button>
    <button class="item" id="delS"><b class="grow" style="color:var(--bad)">Staffel löschen</b></button></div>`, b => {
    $('#dupS', b).onclick = () => { const c = JSON.parse(JSON.stringify(s)); c.id = 's' + Date.now().toString(36); c.name += ' (Kopie)'; squads.unshift(c); cur = c.id; save(); closeSheet(); renderSquad(); };
    $('#clr', b).onclick = () => { if (confirm('Alle Schiffe aus dieser Staffel entfernen?')) { s.ships = []; save(); closeSheet(); renderSquad(); } };
    $('#delS', b).onclick = () => { if (confirm(`„${s.name}“ wirklich löschen?`)) { squads = squads.filter(q => q !== s); cur = null; save(); closeSheet(); renderSquad(); } };
  });
}


/* ---------- Spielen ---------- */
const FACE_A = ['hit', 'hit', 'hit', 'crit', 'focus', 'focus', 'blank', 'blank'];
const FACE_D = ['evade', 'evade', 'evade', 'focus', 'focus', 'blank', 'blank', 'blank'];
const FACE_DE = { hit: ['✹', 'Treffer'], crit: ['✷', 'Kritisch'], focus: ['◉', 'Fokus'], evade: ['↯', 'Ausweichen'], blank: ['·', 'leer'] };
let lastRoll = null;
function orderList(ph) {
  const rows = [];
  for (const [side, id] of [['Rot', play.a], ['Blau', play.b]]) {
    const s = squads.find(q => q.id === id); if (!s) continue;
    s.ships.forEach((e, i) => { const p = P(e.p); if (p) rows.push({ side, p, key: side + i }); });
  }
  const f = r => r.side === play.first ? 0 : 1;
  if (ph.o === 'auf') rows.sort((x, y) => x.p.i - y.p.i || f(x) - f(y));
  else rows.sort((x, y) => y.p.i - x.p.i || f(x) - f(y));
  return rows;
}
function renderPlay() {
  const v = $('#v-play'); const ph = PHASEN[play.ph];
  const opts = id => `<option value="">– keine –</option>` + squads.map(q => `<option value="${q.id}" ${q.id === id ? 'selected' : ''}>${esc(q.name)} (${total(q)})</option>`).join('');
  const rows = ph.o ? orderList(ph) : [];
  const devs = Object.entries(C.upgrades).filter(([x, u]) => u.sd.some(sd => sd.dev));
  const sec = r => {
    let h = r.h;
    if (h === 'AKTIONEN') h = '<div class="list">' + GLOSSAR.slice(0, 13).map(g => `<div class="abil"><b>${esc(g.t)}</b> <span class="small mu">(${esc(g.k[0])})</span><br><span class="small">${esc(g.d)}</span></div>`).join('') + '</div><p class="small mu">Rot umrandete Aktionen auf der Karte sind schwer: danach bekommst du 1 Stress. Verknüpfte Aktionen (▸) darfst du direkt im Anschluss durchführen.</p>';
    if (h === 'MARKER') h = MARKER.map(g => `<h3>${esc(g.g)}</h3><div class="row">${g.l.map(m => `<button class="btn sm" data-k="${esc(m.k)}" style="display:flex;align-items:center;gap:6px"><span style="display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:${m.f};color:#fff;font-weight:700">${m.s}</span>${esc(m.n)}</button>`).join('')}</div>`).join('') + '<p class="small mu">Marker antippen für die Erklärung.</p>';
    if (h === 'GERAETE') h = `<p><b>Bomben</b> werden abgeworfen (meist mit der 1er-Geradeaus-Schablone nach hinten) und detonieren in der nächsten Systemphase. <b>Minen</b> bleiben liegen und detonieren, sobald ein Schiff sie überlappt oder hindurchfliegt. <b>Fernsteuerungen</b> sind eigene kleine Objekte mit eigenen Werten. Abwerfen kostet meist eine Ladung; welche Schablone und wann, steht auf der Karte.</p>
      <div class="list">${devs.map(([x, u]) => { const sd = u.sd.find(q => q.dev); return `<div class="item" style="cursor:default;align-items:flex-start"><button style="border:0;background:none;padding:0" data-dv="${x}">${thumb(sd.img)}</button><div class="grow"><b>${esc(sd.dev.n || u.n)}</b> <span class="badge">${({ Bomb: 'Bombe', Mine: 'Mine', Remote: 'Fernsteuerung', Obstacle: 'Hindernis' })[sd.dev.ty] || esc(sd.dev.ty)}</span><div class="small mu">Karte: ${esc(u.n)} · ${(sd.sl || []).map(sde).join(' + ')}</div><div class="small">${rich(sd.dev.e || sd.ab || '')}</div></div></div>`; }).join('')}</div><p class="small mu">Effekttexte englisch wie auf den Karten. Bild antippen für die ganze Karte.</p>`;
    if (h === 'ZUSTAENDE') h = '<p class="small">Zustandskarten werden durch bestimmte Piloten oder Aufwertungen ins Spiel gebracht und an ein Schiff gelegt.</p>' + Object.values(C.conditions).map(c => `<div class="abil"><b>${esc(c.n)}</b><div class="small">${rich(c.ab)}</div></div>`).join('');
    return `<details class="grp"><summary>${esc(r.n)}</summary>${h}</details>`;
  };
  v.innerHTML = `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Runde</h2><div class="cnt"><button id="rm">−</button><span style="font-size:20px">${play.round}</span><button id="rp">+</button></div></div>
    <div class="seg" style="margin-top:10px">${PHASEN.map((p, i) => `<button data-ph="${i}" class="${i === play.ph ? 'on' : ''}" style="font-size:12px;padding:8px 2px">${['Planung', 'System', 'Aktivierung', 'Kampf', 'Ende'][i]}</button>`).join('')}</div>
    <h3>${esc(ph.n)}${ph.o ? ` <span class="small mu">(Initiative ${ph.o === 'auf' ? 'aufsteigend' : 'absteigend'})</span>` : ''}</h3>
    <p>${rich(ph.d)}</p><ul class="small">${ph.t.map(t => `<li>${rich(t)}</li>`).join('')}</ul>
    ${ph.o ? (rows.length ? `<div class="list">${rows.map(r => `<button class="item" data-done="${r.key}" style="${play.done.includes(r.key) ? 'opacity:.4;text-decoration:line-through' : ''}"><span class="ini" style="background:${r.side === 'Rot' ? '#dc2626' : '#2563eb'}">${r.p.i}</span><span class="grow">${esc(r.p.n)} <span class="small mu">${esc(shipOf(r.p).n)}</span></span><span class="small mu">${play.done.includes(r.key) ? 'erledigt' : r.side}</span></button>`).join('')}</div><p class="small mu">Antippen = erledigt. Gleiche Initiative: ${play.first} zuerst.</p>` : '<p class="small mu">Wähle unten die Staffeln, dann zeige ich hier die Reihenfolge.</p>') : ''}
    <button class="btn pri" style="width:100%;margin-top:10px" id="next">${play.ph === PHASEN.length - 1 ? 'Runde beenden ▶' : 'Nächste Phase ▶'}</button>
    <div class="row" style="margin-top:12px"><span class="small" style="color:#dc2626;width:42px">Rot</span><select id="sa" class="grow" style="width:auto">${opts(play.a)}</select></div>
    <div class="row" style="margin-top:6px"><span class="small" style="color:#2563eb;width:42px">Blau</span><select id="sb" class="grow" style="width:auto">${opts(play.b)}</select></div>
    <div class="row" style="margin-top:8px"><span class="small grow">Erster Spieler</span><div class="seg">${['Rot', 'Blau'].map(x => `<button data-first="${x}" class="${play.first === x ? 'on' : ''}" style="padding:6px 14px">${x}</button>`).join('')}</div></div>
    <button class="btn sm" style="margin-top:10px" id="newgame">Neues Spiel (Runde 1)</button></div>
  <div class="card"><h2>Würfeln</h2>
    <div class="row"><span class="grow">Angriff <span class="small mu">(rot)</span></span><div class="cnt"><button data-atk="-1">−</button><span>${play.atk}</span><button data-atk="1">+</button></div></div>
    <div class="row"><span class="grow">Verteidigung <span class="small mu">(grün)</span></span><div class="cnt"><button data-def="-1">−</button><span>${play.def}</span><button data-def="1">+</button></div></div>
    <div class="row" style="margin-top:8px"><button class="btn pri grow" id="ra">Angriff werfen</button><button class="btn grow" id="rd" style="background:#16a34a;border-color:#16a34a;color:#fff;font-weight:600">Verteidigung</button></div>
    <div id="roll" style="margin-top:10px">${lastRoll || ''}</div></div>
  <p class="small mu">Kurzfassung für den Spieltisch. Im Zweifel gilt die offizielle XWA-Regelreferenz für 2.0 Legacy.</p>
  ${REGELN.map(sec).join('')}`;
  const sv = () => { LS.set('xw_play', play); const y = window.scrollY; renderPlay(); window.scrollTo(0, y); };
  $('#rm', v).onclick = () => { play.round = Math.max(1, play.round - 1); sv(); };
  $('#rp', v).onclick = () => { play.round++; sv(); };
  v.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => { play.ph = +b.dataset.ph; play.done = []; sv(); });
  $('#next', v).onclick = () => { play.done = []; if (play.ph === PHASEN.length - 1) { play.ph = 0; play.round++; toast(`Runde ${play.round}`); } else play.ph++; sv(); };
  v.querySelectorAll('[data-done]').forEach(b => b.onclick = () => { const k = b.dataset.done; play.done = play.done.includes(k) ? play.done.filter(x => x !== k) : play.done.concat([k]); sv(); });
  $('#sa', v).onchange = e => { play.a = e.target.value; play.done = []; sv(); };
  $('#sb', v).onchange = e => { play.b = e.target.value; play.done = []; sv(); };
  v.querySelectorAll('[data-first]').forEach(b => b.onclick = () => { play.first = b.dataset.first; sv(); });
  $('#newgame', v).onclick = () => { play.round = 1; play.ph = 0; play.done = []; sv(); };
  v.querySelectorAll('[data-atk]').forEach(b => b.onclick = () => { play.atk = Math.max(0, Math.min(10, play.atk + +b.dataset.atk)); sv(); });
  v.querySelectorAll('[data-def]').forEach(b => b.onclick = () => { play.def = Math.max(0, Math.min(10, play.def + +b.dataset.def)); sv(); });
  const roll = (n, faces, col) => {
    const r = Array.from({ length: n }, () => faces[Math.floor(Math.random() * 8)]);
    const cnt = {}; r.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    lastRoll = `<div class="row">${r.map(x => `<span title="${FACE_DE[x][1]}" style="display:inline-grid;place-items:center;width:44px;height:44px;border-radius:10px;background:${col};color:#fff;font-size:22px;font-weight:700">${FACE_DE[x][0]}</span>`).join('')}</div>
      <p class="small">${Object.entries(cnt).map(([k, c]) => `${c}× ${FACE_DE[k][1]}`).join(' · ') || 'Keine Würfel'}</p>`;
    $('#roll', v).innerHTML = lastRoll;
  };
  $('#ra', v).onclick = () => roll(play.atk, FACE_A, '#dc2626');
  $('#rd', v).onclick = () => roll(play.def, FACE_D, '#16a34a');
  v.querySelectorAll('[data-dv]').forEach(b => b.onclick = () => showUpgrade(U(b.dataset.dv)));
}

/* ---------- Sammlung ---------- */
function renderColl() {
  const v = $('#v-coll'); const own = ownedCounts();
  const groups = ['Grundspiel & Battle Packs', 'Konvertierungssets', 'Erweiterungen', 'Erste Edition'];
  const shipModels = {}; for (const sh of Object.values(C.ships)) shipModels[sh.x] = shipModels[sh.x] || sh.n;
  const setRow = st => `<div class="set" data-q="${esc(st.n.toLowerCase())}"><span class="nm">${esc(st.n)}</span><div class="cnt"><button data-set="${esc(st.n)}" data-d="-1">−</button><span>${coll.sets[st.n] || 0}</span><button data-set="${esc(st.n)}" data-d="1">+</button></div></div>`;
  const nShips = Object.values(own.ship).reduce((a, b) => a + b, 0);
  v.innerHTML = `<div class="card"><h2>Deine Sammlung</h2>
    <p class="small mu">Trag ein, welche Packs ihr habt (und wie oft). Der Builder bietet dann nur an, was wirklich da ist. Modelle aus der 1. Edition, die über Konvertierungssets spielbar sind, trägst du unten bei „Einzelmodelle“ ein.</p>
    <div class="row small"><b>${nShips}</b>&nbsp;Schiffsmodelle · <b>${Object.keys(own.pilot).length}</b>&nbsp;verschiedene Pilotenkarten · <b>${Object.keys(own.upgrade).length}</b>&nbsp;Aufwertungen</div>
    <div class="row" style="margin-top:10px"><button class="btn sm" id="all">Komplette Sammlung</button><button class="btn sm" id="none">Alles auf 0</button></div>
    <input type="search" id="cq" placeholder="Set oder Schiff suchen …" style="margin-top:10px"></div>
    ${groups.map(g => { const sets = SETS.filter(st => st.g === g); return `<details class="grp" ${g !== 'Erste Edition' ? 'open' : ''}><summary>${g} (${sets.filter(st => coll.sets[st.n]).length}/${sets.length})</summary>${sets.map(setRow).join('')}</details>`; }).join('')}
    <details class="grp" open><summary>Einzelmodelle</summary><p class="small mu">Zusätzliche Modelle, die in keinem Pack oben stecken (z. B. alte 1.-Edition-Schiffe). Links steht, wie viele über deine Packs schon da sind.</p>
    ${Object.entries(shipModels).sort((a, b) => a[1].localeCompare(b[1])).map(([x, n]) => { const fromSets = (own.ship[x] || 0) - (coll.extra[x] || 0); return `<div class="set" data-q="${esc(n.toLowerCase())}"><span class="nm">${esc(n)} <span class="mu small">(${fromSets} aus Packs)</span></span><div class="cnt"><button data-ex="${x}" data-d="-1">−</button><span>${coll.extra[x] || 0}</span><button data-ex="${x}" data-d="1">+</button></div></div>`; }).join('')}</details>`;
  const upd = () => { LS.set('xw_coll', coll); const y = window.scrollY; renderColl(); window.scrollTo(0, y); };
  v.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { const n = b.dataset.set; coll.sets[n] = Math.max(0, (coll.sets[n] || 0) + +b.dataset.d); if (!coll.sets[n]) delete coll.sets[n]; upd(); });
  v.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { const n = b.dataset.ex; coll.extra[n] = Math.max(0, (coll.extra[n] || 0) + +b.dataset.d); if (!coll.extra[n]) delete coll.extra[n]; upd(); });
  $('#all', v).onclick = () => {
    if (!confirm('Alle Packs der 2. Edition je 1× eintragen und die üblichen Einzelmodelle ergänzen? Danach kannst du einzelne Sachen wieder herausnehmen.')) return;
    coll = { sets: {}, extra: {} };
    for (const st of SETS) if (st.g !== 'Erste Edition' && st.g !== 'Einzelmodelle') coll.sets[st.n] = 1;
    const loose = SETS.find(st => st.g === 'Einzelmodelle'); if (loose) coll.extra = { ...loose.ship };
    upd();
  };
  $('#none', v).onclick = () => { if (confirm('Sammlung komplett leeren?')) { coll = { sets: {}, extra: {} }; upd(); } };
  $('#cq', v).oninput = e => { const q = e.target.value.toLowerCase(); v.querySelectorAll('.set').forEach(x => x.hidden = q && !x.dataset.q.includes(q)); if (q) v.querySelectorAll('details').forEach(d => d.open = true); };
}

/* ---------- Generator ---------- */
const MAT = 914; // 3 × 3 Fuß in mm
const R = 100;    // Reichweite 1 = 10 cm
function rnd(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function hash(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function obstType(id) { return /gas/i.test(id) ? 'gas' : /debris/i.test(id) ? 'debris' : 'asteroid'; }
const OB_DE = { asteroid: 'Asteroid', debris: 'Trümmerwolke', gas: 'Gaswolke' };
function obstShape(id) {
  const r = rnd(hash(id)); const t = obstType(id);
  const rad = t === 'gas' ? 42 + r() * 10 : t === 'debris' ? 38 + r() * 8 : 32 + r() * 14;
  const n = t === 'asteroid' ? 9 : t === 'debris' ? 12 : 14; const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const k = t === 'debris' ? (i % 2 ? .55 : 1) * (0.85 + r() * .3) : t === 'gas' ? 0.8 + r() * .25 : 0.75 + r() * .3; pts.push([Math.cos(a) * rad * k, Math.sin(a) * rad * k]); }
  return { t, rad, pts };
}
function obstPool() {
  if (gen.src === 'coll' && collOn()) {
    const o = ownedCounts().obst; const ids = [];
    for (const [x, c] of Object.entries(o)) for (let i = 0; i < c; i++) ids.push(x + (i ? '#' + i : ''));
    if (ids.length) return ids;
  }
  const ids = new Set(); for (const st of SETS) for (const x of Object.keys(st.obst || {})) ids.add(x);
  return [...ids];
}
const ZONES = {
  klassisch: { n: 'Klassisch', d: 'Beide stellen in Reichweite 1 ihrer eigenen Spielfeldkante auf (gegenüberliegend).' },
  flanke: { n: 'Flankenangriff', d: 'Rot stellt an der unteren Kante auf, Blau an einer seitlichen Kante.' },
  ecken: { n: 'Diagonal', d: 'Beide stellen in gegenüberliegenden Ecken auf (Reichweite 2 um die Ecke).' },
  hinterhalt: { n: 'Hinterhalt', d: 'Rot startet mittig an der unteren Kante (halbe Breite), Blau verteilt auf beide Seitenkanten.' },
};
const SCEN = {
  luftkampf: { n: 'Klassischer Luftkampf', d: 'Keine Missionsziele. Wer am Ende mehr gegnerische Punkte zerstört hat, gewinnt.', m: 0 },
  satelliten: { n: 'Satellitenbergung', d: 'Hausregel: 3 Satelliten auf der Mittellinie. Am Ende jeder Runde bekommt, wer mehr Schiffe in Reichweite 0–1 eines Satelliten hat, 1 Siegpunkt pro Satellit. Zerstörte Schiffe zählen zusätzlich ihre Punkte/20. Erst zu 12 Siegpunkten.', m: 3 },
  funk: { n: 'Funkstörung', d: 'Hausregel: 4 Sender, je einer pro Viertel. Ein Schiff in Reichweite 0 eines Senders kann statt einer Aktion den Sender übernehmen (Marker in deiner Farbe). Am Rundenende 1 Siegpunkt pro eigenem Sender. Erst zu 10.', m: 4 },
  kopfgeld: { n: 'Kopfgeld', d: 'Hausregel: Vor Spielbeginn bestimmt jeder verdeckt ein gegnerisches Schiff als Kopfgeldziel (die App würfelt die Nummer der Staffelposition). Zerstörst du es, zählt es doppelt.', m: 0, bounty: 1 },
  sturm: { n: 'Asteroidensturm', d: 'Hausregel: Am Ende jeder Runde ab Runde 2 wird ein zufälliges Hindernis um Reichweite 1 in eine zufällige Richtung verschoben („Sturm“-Knopf unten).', m: 0, storm: 1 },
  konvoi: { n: 'Konvoi', d: 'Hausregel: Ein Frachtmarker startet in der Mitte. Wer am Ende der Runde mit mehr Schiffen in Reichweite 0–1 ist, darf ihn um Reichweite 1 Richtung eigene Kante ziehen. Erreicht er die Aufstellungszone, gewinnt dieser Spieler sofort.', m: 1 },
};
function rollGen() {
  const r = Math.random; const pool = obstPool();
  const n = Math.min(gen.n, pool.length);
  const shuffled = pool.slice().sort(() => r() - .5);
  let placed = [], best = [];
  for (let tries = 0; tries < 400 && best.length < n; tries++) {
    placed = [];
    for (const id of shuffled.slice(0, n).sort(() => r() - .5)) {
      const sh = obstShape(id.split('#')[0]); let ok = false;
      for (let k = 0; k < 300 && !ok; k++) {
        const m = gen.edge * R + sh.rad; if (m * 2 >= MAT) break;
        const x = m + r() * (MAT - 2 * m), y = m + r() * (MAT - 2 * m);
        if (placed.every(o => Math.hypot(o.x - x, o.y - y) > o.rad + sh.rad + gen.gap * R)) { placed.push({ id, x, y, rot: Math.round(r() * 360), rad: sh.rad, t: sh.t }); ok = true; }
      }
      if (!ok) break;
    }
    if (placed.length > best.length) best = placed;
  }
  placed = best;
  const zones = gen.zones.length ? gen.zones : ['klassisch'];
  const scens = gen.scen.length ? gen.scen : ['luftkampf'];
  const scen = scens[Math.floor(r() * scens.length)];
  const markers = [];
  if (scen === 'satelliten') for (const fx of [.25, .5, .75]) markers.push({ x: MAT * fx, y: MAT / 2 });
  if (scen === 'funk') for (const [fx, fy] of [[.3, .3], [.7, .3], [.3, .7], [.7, .7]]) markers.push({ x: MAT * fx, y: MAT * fy });
  if (scen === 'konvoi') markers.push({ x: MAT / 2, y: MAT / 2 });
  gen.res = { obs: placed, want: n, zone: zones[Math.floor(r() * zones.length)], scen, markers, first: r() < .5 ? 'Rot' : 'Blau', bounty: [1 + Math.floor(r() * 4), 1 + Math.floor(r() * 4)], swap: r() < .5 };
  LS.set('xw_gen', gen); renderGen();
}
function zoneSvg(z, swap) {
  const red = 'rgba(239,68,68,.22)', blue = 'rgba(59,130,246,.22)';
  const rect = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  let s = '';
  if (z === 'klassisch') s = rect(0, MAT - R, MAT, R, red) + rect(0, 0, MAT, R, blue);
  if (z === 'flanke') s = rect(0, MAT - R, MAT, R, red) + (swap ? rect(0, 0, R, MAT, blue) : rect(MAT - R, 0, R, MAT, blue));
  if (z === 'ecken') s = `<path d="M0 ${MAT}h${2 * R}a${2 * R} ${2 * R} 0 0 0 ${-2 * R} ${-2 * R}z" fill="${red}"/><path d="M${MAT} 0h${-2 * R}a${2 * R} ${2 * R} 0 0 0 ${2 * R} ${2 * R}z" fill="${blue}"/>`;
  if (z === 'hinterhalt') s = rect(MAT / 4, MAT - R, MAT / 2, R, red) + rect(0, 0, R, MAT * .6, blue) + rect(MAT - R, 0, R, MAT * .6, blue);
  return s;
}
function matSvg(res) {
  let g = '';
  for (let i = R; i < MAT; i += R) g += `<line x1="${i}" y1="0" x2="${i}" y2="${MAT}"/><line x1="0" y1="${i}" x2="${MAT}" y2="${i}"/>`;
  const obs = res.obs.map((o, k) => {
    const sh = obstShape(o.id.split('#')[0]);
    const fill = o.t === 'gas' ? 'rgba(168,85,247,.55)' : o.t === 'debris' ? '#a16207' : '#78716c';
    return `<g transform="translate(${o.x.toFixed(0)} ${o.y.toFixed(0)}) rotate(${o.rot})"><polygon points="${sh.pts.map(p => p.map(v => v.toFixed(0)).join(',')).join(' ')}" fill="${fill}" stroke="#1c1917" stroke-width="3" ${o.t === 'debris' ? 'stroke-dasharray="10 6"' : ''}/></g><text x="${o.x.toFixed(0)}" y="${(o.y + 14).toFixed(0)}" text-anchor="middle" font-size="42" font-weight="700" fill="#fff" stroke="#000" stroke-width="2" paint-order="stroke">${k + 1}</text>`;
  }).join('');
  const mk = res.markers.map(m => `<circle cx="${m.x}" cy="${m.y}" r="22" fill="#facc15" stroke="#000" stroke-width="3"/><circle cx="${m.x}" cy="${m.y}" r="${R + 22}" fill="none" stroke="#facc15" stroke-dasharray="8 8" stroke-width="3"/>`).join('');
  return `<svg class="mat" viewBox="-10 -10 ${MAT + 20} ${MAT + 70}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Spielfeld von oben">
    <rect x="-10" y="-10" width="${MAT + 20}" height="${MAT + 70}" fill="#0b1020"/>
    <rect width="${MAT}" height="${MAT}" fill="#111a33" stroke="#475569" stroke-width="4"/>
    ${zoneSvg(res.zone, res.swap)}<g stroke="rgba(255,255,255,.07)" stroke-width="2">${g}</g>${mk}${obs}
    <text x="${MAT / 2}" y="${MAT + 45}" text-anchor="middle" font-size="34" fill="#f87171">▼ Rot: deine Kante (unten)</text>
    <text x="${MAT / 2}" y="35" text-anchor="middle" font-size="28" fill="#93c5fd">Blau</text></svg>`;
}
function renderGen() {
  const v = $('#v-gen'); const res = gen.res;
  const chk = (grp, obj) => Object.entries(obj).map(([k, o]) => `<label class="chk"><input type="checkbox" data-g="${grp}" value="${k}" ${gen[grp].includes(k) ? 'checked' : ''}><span><b>${o.n}</b><br><span class="small mu">${o.d}</span></span></label>`).join('');
  v.innerHTML = `<div class="card"><h2>Aufstellung & Gelände</h2>
    <button class="btn pri" style="width:100%" id="roll">🎲 Neues Spielfeld würfeln</button></div>
    ${res ? `<div class="card">${matSvg(res)}
      <div class="small mu" style="margin-top:6px">Raster = Reichweite 1 (10 cm). Spielfeld 91,4 × 91,4 cm. Farbige Flächen = Aufstellungszonen.</div>
      ${res.obs.length < res.want ? `<div class="warn">Nur ${res.obs.length} von ${res.want} Hindernissen passten mit diesen Abständen aufs Feld.</div>` : ''}
      <h3>${esc(SCEN[res.scen].n)}</h3><p class="small">${esc(SCEN[res.scen].d)}</p>
      ${SCEN[res.scen].bounty ? `<p class="small"><b>Kopfgeld:</b> Rot jagt Blaus Schiff Nr. ${res.bounty[0]}, Blau jagt Rots Schiff Nr. ${res.bounty[1]} (Reihenfolge der Staffelliste, notfalls weiterzählen).</p>` : ''}
      <h3>Aufstellung: ${esc(ZONES[res.zone].n)}</h3><p class="small">${esc(ZONES[res.zone].d)} <b>${res.first}</b> beginnt mit dem Aufstellen.</p>
      <table class="obs"><tr><th>Nr.</th><th>Hindernis</th><th>von links</th><th>von unten</th><th>Drehung</th></tr>
      ${res.obs.map((o, k) => `<tr><td><b>${k + 1}</b></td><td>${OB_DE[o.t]}</td><td>${(o.x / 10).toFixed(0)} cm</td><td>${((MAT - o.y) / 10).toFixed(0)} cm</td><td>${o.rot}°</td></tr>`).join('')}</table>
      <p class="small mu">Maße bis zur Mitte des Hindernisses, gemessen von der linken bzw. deiner (unteren) Kante.</p>
      ${SCEN[res.scen].storm ? '<button class="btn" style="width:100%" id="storm">🌪 Sturm: ein Hindernis verschieben</button><div id="stormres" class="small" style="margin-top:6px"></div>' : ''}
    </div>` : '<div class="empty">Tippe auf „Neues Spielfeld würfeln“.</div>'}
    <div class="card"><h2>Einstellungen</h2>
      <div class="row"><span class="grow">Anzahl Hindernisse</span><div class="cnt"><button data-n="-1">−</button><span>${gen.n}</span><button data-n="1">+</button></div></div>
      <div class="row"><span class="grow">Abstand zum Rand (Reichweite)</span><div class="cnt"><button data-e="-1">−</button><span>${gen.edge}</span><button data-e="1">+</button></div></div>
      <div class="row"><span class="grow">Abstand untereinander (Reichweite)</span><div class="cnt"><button data-gap="-1">−</button><span>${gen.gap}</span><button data-gap="1">+</button></div></div>
      <div class="seg" style="margin-top:8px"><button data-src="coll" class="${gen.src === 'coll' ? 'on' : ''}">Hindernisse aus Sammlung</button><button data-src="all" class="${gen.src === 'all' ? 'on' : ''}">Alle Typen</button></div>
      <h3>Aufstellungszonen (zufällig aus)</h3>${chk('zones', ZONES)}
      <h3>Szenarien (zufällig aus)</h3>${chk('scen', SCEN)}
      <p class="small mu">„Hausregel“-Szenarien sind eigene Ideen für mehr Abwechslung, keine offiziellen Missionen.</p></div>`;
  const sv = () => { LS.set('xw_gen', gen); renderGen(); };
  $('#roll', v).onclick = rollGen;
  v.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { gen.n = Math.max(0, Math.min(12, gen.n + +b.dataset.n)); sv(); });
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { gen.edge = Math.max(0, Math.min(3, gen.edge + +b.dataset.e)); sv(); });
  v.querySelectorAll('[data-gap]').forEach(b => b.onclick = () => { gen.gap = Math.max(0, Math.min(3, gen.gap + +b.dataset.gap)); sv(); });
  v.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { gen.src = b.dataset.src; sv(); });
  v.querySelectorAll('[data-g]').forEach(b => b.onchange = () => { const g = b.dataset.g; gen[g] = [...v.querySelectorAll(`[data-g="${g}"]:checked`)].map(x => x.value); LS.set('xw_gen', gen); });
  const st = $('#storm', v);
  if (st) st.onclick = () => {
    const o = res.obs; if (!o.length) return; const k = Math.floor(Math.random() * o.length);
    const dirs = [['nach oben', 0, -1], ['nach unten', 0, 1], ['nach links', -1, 0], ['nach rechts', 1, 0]]; const d = dirs[Math.floor(Math.random() * 4)];
    o[k].x = Math.max(o[k].rad, Math.min(MAT - o[k].rad, o[k].x + d[1] * R)); o[k].y = Math.max(o[k].rad, Math.min(MAT - o[k].rad, o[k].y + d[2] * R));
    LS.set('xw_gen', gen); renderGen(); $('#stormres').textContent = `Hindernis ${k + 1} wird um Reichweite 1 ${d[0]} geschoben.`;
  };
}

/* ---------- Start ---------- */
async function boot() {
  $('#ver').textContent = VERSION;
  initGlossar();
  $('#v-squad').innerHTML = '<div class="empty">Lade Kartendaten …</div>';
  try {
    const [c, s] = await Promise.all([fetch('data/cards.json?v=1').then(r => r.json()), fetch('data/sets.json?v=1').then(r => r.json())]);
    C = c; SETS = s;
  } catch (e) { $('#v-squad').innerHTML = '<div class="warn bad">Kartendaten konnten nicht geladen werden. Bitte mit Internet neu öffnen.</div>'; return; }
  for (const st of SETS) for (const t of ['pilot', 'upgrade', 'ship']) for (const x of Object.keys(st[t] || {})) KNOWN[t].add(x);
  if (cur && !sq()) cur = null;
  history.replaceState({ base: 0 }, ''); history.pushState({ base: 1 }, '');
  setTab('squad');
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
  const hadCtl = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !reloaded) { reloaded = true; location.reload(); } });
}
boot();
