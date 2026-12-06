// Scarica partite e risultati reali (gratis) e, se c'è la chiave, le quote.
// Fonti: ESPN (NBA, ATP, WTA), API pubblica EuroLeague, The Odds API (opzionale).
// Uso: node scripts/update-data.mjs   (env: ODDS_API_KEY, ODDS_MAX_CREDITS, FORCE_ODDS)
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../data.json', import.meta.url);
const KEEP_PAST = 75, AHEAD = 7;           // giorni di storico / futuro tenuti
const DAY = 864e5;
const now = Date.now();
const ymd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const iso = t => new Date(t).toISOString().slice(0, 10);

async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'quotalab-data/1.0', accept: 'application/json' } });
      if (r.ok) return { json: await r.json(), headers: r.headers };
      if (r.status === 404 || r.status === 401 || r.status === 422) return { json: null, status: r.status, headers: r.headers };
    } catch (e) { /* riprova */ }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return { json: null };
}

let old = { events: [], odds: {}, oddsInfo: {} };
try { old = JSON.parse(await readFile(FILE, 'utf8')); } catch { }
const firstRun = !old.events?.length;
const events = new Map((old.events || []).map(e => [e.id, e]));
const put = e => events.set(e.id, e);
const log = (...a) => console.log(...a);

// ---------- NBA (ESPN, un giorno per volta) ----------
async function nba() {
  const from = firstRun ? -KEEP_PAST : -3;
  let n = 0;
  for (let d = from; d <= AHEAD; d++) {
    const { json } = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymd(now + d * DAY)}`);
    for (const ev of json?.events || []) {
      const c = ev.competitions?.[0]; if (!c) continue;
      const H = c.competitors.find(x => x.homeAway === 'home'), A = c.competitors.find(x => x.homeAway === 'away');
      const st = ev.status?.type || {};
      put({
        id: 'nba-' + ev.id, sport: 'basket', lg: 'NBA', t: ev.date, st: st.state || 'pre', det: st.shortDetail || '',
        h: H.team.displayName, a: A.team.displayName, ha: H.team.abbreviation, aa: A.team.abbreviation,
        hs: st.state === 'pre' ? null : +H.score, as: st.state === 'pre' ? null : +A.score,
        q: st.state === 'post' ? [H.linescores?.map(x => x.value), A.linescores?.map(x => x.value)] : undefined,
      }); n++;
    }
  }
  log('NBA', n);
}

// ---------- EuroLeague (API pubblica, intera stagione in una chiamata) ----------
async function euroleague() {
  const d = new Date(now), y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const { json } = await getJSON(`https://api-live.euroleague.net/v2/competitions/E/seasons/E${y}/games`);
  let n = 0;
  for (const g of json?.data || []) {
    const t = Date.parse(g.utcDate);
    if (!(t > now - KEEP_PAST * DAY && t < now + AHEAD * DAY)) continue;
    const live = !g.played && t < now && now - t < 3 * 3600e3;
    const st = g.played ? 'post' : live ? 'in' : 'pre';
    const P = s => { const p = s.partials || {}; return [p.partials1, p.partials2, p.partials3, p.partials4].filter(v => v != null); };
    put({
      id: 'el-' + g.identifier, sport: 'basket', lg: 'EuroLeague', t: g.utcDate, st,
      det: g.played ? 'Finale' : live ? 'In corso' : (g.roundAlias || ''),
      h: g.local.club.name, a: g.road.club.name, ha: g.local.club.tvCode || g.local.club.code, aa: g.road.club.tvCode || g.road.club.code,
      hs: st === 'pre' ? null : g.local.score, as: st === 'pre' ? null : g.road.score,
      q: g.played ? [P(g.local), P(g.road)] : undefined,
    }); n++;
  }
  log('EuroLeague', n);
}

// ---------- Tennis ATP/WTA (ESPN: un evento per torneo, partite nei groupings) ----------
async function tennis(tour) {
  const days = firstRun ? Array.from({ length: Math.ceil(KEEP_PAST / 6) }, (_, i) => -i * 6) : [-1, 0, 3];
  const seen = new Set(); let n = 0;
  for (const d of days) {
    const { json } = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/tennis/${tour}/scoreboard?dates=${ymd(now + d * DAY)}`);
    for (const ev of json?.events || []) {
      for (const g of ev.groupings || []) {
        if (!/singles/i.test(g.grouping?.slug || g.grouping?.displayName || '')) continue;
        for (const c of g.competitions || []) {
          if (seen.has(c.id)) continue; seen.add(c.id);
          const t = Date.parse(c.date); if (!(t > now - KEEP_PAST * DAY && t < now + AHEAD * DAY)) continue;
          const [p1, p2] = c.competitors || []; if (!p1?.athlete || !p2?.athlete) continue;
          const st = c.status?.type || {};
          const sets = (p1.linescores || []).map((s, i) => [s.value, p2.linescores?.[i]?.value]);
          const w1 = (p1.linescores || []).filter(s => s.winner).length, w2 = (p2.linescores || []).filter(s => s.winner).length;
          put({
            id: tour + '-' + c.id, sport: 'tennis', lg: tour.toUpperCase(), t: c.date, st: st.state || 'pre',
            det: st.state === 'post' ? (st.shortDetail || 'Finale') : st.state === 'in' ? 'In corso' : (c.round?.displayName || ''),
            trn: ev.name, rd: c.round?.displayName || '',
            h: p1.athlete.displayName, a: p2.athlete.displayName,
            ha: (p1.athlete.flag?.alt || ''), aa: (p2.athlete.flag?.alt || ''),
            hs: st.state === 'pre' ? null : w1, as: st.state === 'pre' ? null : w2,
            sets: sets.length ? sets : undefined,
            win: st.state === 'post' ? (p1.winner ? 'h' : p2.winner ? 'a' : null) : undefined,
          }); n++;
        }
      }
    }
  }
  log(tour, n);
}

// ---------- Quote (The Odds API, opzionale e a budget) ----------
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const toks = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !['the', 'club', 'basket', 'basketball', 'bet', 'mozzart'].includes(w)));
const sim = (a, b) => { const A = toks(a), B = toks(b); let k = 0; for (const w of A) if (B.has(w)) k++; return k / Math.max(1, Math.min(A.size, B.size)); };
const last = s => norm(s).split(' ').pop();

function matchEvent(o, lgs) {
  const t = Date.parse(o.commence_time); let best = null, bs = 0;
  for (const e of events.values()) {
    if (!lgs.includes(e.lg) || e.st !== 'pre' || Math.abs(Date.parse(e.t) - t) > 36 * 3600e3) continue;
    let s;
    if (e.sport === 'tennis') {
      const a = new Set([last(e.h), last(e.a)]);
      s = (a.has(last(o.home_team)) ? 1 : 0) + (a.has(last(o.away_team)) ? 1 : 0);
      if (s < 2) continue;
    } else {
      const s1 = sim(e.h, o.home_team) + sim(e.a, o.away_team), s2 = sim(e.h, o.away_team) + sim(e.a, o.home_team);
      s = Math.max(s1, s2); if (s < 1) continue;
    }
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

async function odds(odds, info) {
  const key = process.env.ODDS_API_KEY;
  if (!key) { log('Quote: nessuna chiave ODDS_API_KEY, salto'); return; }
  const today = iso(now);
  if (info.day === today && !process.env.FORCE_ODDS) { log('Quote: già scaricate oggi'); return; }
  let budget = +(process.env.ODDS_MAX_CREDITS || 6);
  const { json: sports } = await getJSON(`https://api.the-odds-api.com/v4/sports/?apiKey=${key}`); // gratis
  if (!sports) { log('Quote: errore lista sport'); return; }
  const active = new Set(sports.filter(s => s.active).map(s => s.key));
  const plan = [['basketball_nba', 'h2h,totals', ['NBA']], ['basketball_euroleague', 'h2h,totals', ['EuroLeague']]];
  for (const s of sports) if (s.active && /^tennis_(atp|wta)_/.test(s.key)) plan.push([s.key, 'h2h', [s.key.includes('_atp_') ? 'ATP' : 'WTA']]);
  // rimuove quote vecchie (partite già iniziate)
  for (const id of Object.keys(odds)) { const e = events.get(id); if (!e || e.st !== 'pre') delete odds[id]; }
  let used = 0, n = 0;
  for (const [sk, mk, lgs] of plan) {
    const cost = mk.split(',').length;
    if (!active.has(sk) || budget < cost) continue;
    const { json, headers } = await getJSON(`https://api.the-odds-api.com/v4/sports/${sk}/odds/?apiKey=${key}&regions=eu&markets=${mk}&oddsFormat=decimal`);
    budget -= cost; used += cost;
    if (headers?.get('x-requests-remaining')) info.remaining = +headers.get('x-requests-remaining');
    for (const o of json || []) {
      const e = matchEvent(o, lgs); if (!e) continue;
      const swap = e.sport === 'tennis' ? last(o.home_team) !== last(e.h) : sim(e.h, o.home_team) < sim(e.h, o.away_team);
      const books = [];
      for (const b of o.bookmakers || []) {
        const row = { b: b.title };
        for (const m of b.markets || []) {
          if (m.key === 'h2h') {
            const ph = m.outcomes.find(x => x.name === (swap ? o.away_team : o.home_team)), pa = m.outcomes.find(x => x.name === (swap ? o.home_team : o.away_team));
            if (ph && pa) { row.h = ph.price; row.a = pa.price; }
          } else if (m.key === 'totals') {
            const ov = m.outcomes.find(x => x.name === 'Over'), un = m.outcomes.find(x => x.name === 'Under');
            if (ov && un && ov.point === un.point) { row.l = ov.point; row.o = ov.price; row.u = un.price; }
          }
        }
        if (row.h || row.l) books.push(row);
      }
      if (books.length) { odds[e.id] = { at: new Date(now).toISOString(), books }; n++; }
    }
  }
  info.day = today; info.used = used; info.at = new Date(now).toISOString();
  log('Quote: crediti usati', used, 'partite con quote', n, 'rimasti', info.remaining);
}

await Promise.all([nba(), euroleague(), tennis('atp'), tennis('wta')]);
for (const [id, e] of events) if (Date.parse(e.t) < now - KEEP_PAST * DAY) events.delete(id);
const oddsMap = old.odds || {}, oddsInfo = old.oddsInfo || {};
await odds(oddsMap, oddsInfo);

const list = [...events.values()].sort((a, b) => a.t.localeCompare(b.t) || a.id.localeCompare(b.id));
const body = { events: list, odds: oddsMap, oddsInfo };
const sameAsOld = JSON.stringify({ events: old.events, odds: old.odds, oddsInfo: old.oddsInfo }) === JSON.stringify(body);
if (sameAsOld && !firstRun) { log('Nessuna novità: data.json invariato'); }
else {
  await writeFile(FILE, JSON.stringify({ updated: new Date(now).toISOString(), ...body }));
  log('Scritto data.json:', list.length, 'partite');
}
