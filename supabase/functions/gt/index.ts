/* ═══════════════════════════════════════════════════════════════════════════
   BTG GT marketplace — Supabase Edge Function

   POST { action: 'gt3', op: 'state' | '<engine action>', token, ...payload }

   The function authenticates the dashboard session token, maps it to the GT
   identity, loads the serialised GT state row, runs the shared engine action
   and writes the state back with an optimistic version check.
   ═══════════════════════════════════════════════════════════════════════════ */

import {
  actions as gt3Actions,
  publicDb as gt3PublicDb,
  ensureDailyListings as gt3Daily,
  renewOwnedCosts as gt3Renew,
  payTeamSalaries as gt3Payroll,
  applyPendingTeamNames as gt3Names,
  settleTeamAuctions as gt3Auctions
} from './gt3.ts';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || 'https://jocmjietuviegelluiev.supabase.co').replace(/\/+$/, '');
const BASE = SUPABASE_URL + '/rest/v1/';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS }
  });
}

async function pg(method: string, table: string, params?: Record<string, string>, body?: unknown) {
  const qs = params ? Object.keys(params).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])) : [];
  const res = await fetch(BASE + encodeURIComponent(table) + (qs.length ? '?' + qs.join('&') : ''), {
    method,
    headers: {
      apikey: KEY,
      Authorization: 'Bearer ' + KEY,
      'Content-Type': 'application/json'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (res.status === 204) return [];
  const text = await res.text();
  let parsed: any = [];
  try { parsed = text ? JSON.parse(text) : []; } catch (_) { parsed = []; }
  if (res.status >= 400) {
    const err: any = new Error((parsed && (parsed.message || parsed.error)) || 'http_' + res.status);
    err.httpStatus = res.status;
    throw err;
  }
  return parsed;
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const res = await fetch(BASE + 'rpc/' + fn, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {})
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = text ? JSON.parse(text) : null; } catch (_) { parsed = null; }
  if (res.status >= 400) {
    const err: any = new Error((parsed && (parsed.message || parsed.error)) || 'rpc_' + res.status);
    err.httpStatus = res.status;
    throw err;
  }
  return parsed;
}

async function sessionUser(token: string) {
  if (!token) return null;
  const rows = await pg('GET', 'btg_sessions', { token: 'eq.' + token, select: '*' });
  const row = rows[0];
  if (!row || row.revoked) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
  const users = await pg('GET', 'Users', { username: 'eq.' + String(row.username), select: '*' });
  return users[0] || null;
}

async function actorFor(token: string) {
  const u = await sessionUser(token);
  if (!u) return null;
  const role = String(u.role || '').toLowerCase();
  let name = String(u.username || '');
  if (role === 'driver') {
    const rows = u.driver_id != null
      ? await pg('GET', 'Drivers', { driver_id: 'eq.' + u.driver_id, select: 'full_name' })
      : await pg('GET', 'Drivers', { full_name: 'eq.' + String(u.driver_name || ''), select: 'full_name' });
    if (rows[0] && rows[0].full_name) name = String(rows[0].full_name);
    else if (u.driver_name) name = String(u.driver_name);
  } else if (role === 'tp') {
    const tps = await pg('GET', 'Team Principals', { tp_id: 'eq.' + u.tp_id, select: 'name' });
    if (tps[0] && tps[0].name) name = String(tps[0].name);
  }
  return { role, name, username: String(u.username || '') };
}

async function stateRow() {
  const rows = await pg('GET', 'gt3_state', { id: 'eq.default', select: '*' });
  return rows[0] || null;
}

function savedVersion(out: any): number | null {
  if (out == null) return null;
  if (Array.isArray(out)) {
    if (!out.length) return null;
    const v = out[0];
    return typeof v === 'object' && v !== null ? Number(Object.values(v)[0]) : Number(v);
  }
  if (typeof out === 'object') return Number(Object.values(out)[0]);
  return Number(out);
}

function owns(db: any, identityId: string, type: string, id: string) {
  if (type === 'team') return (db.teams || []).some((t: any) => t.id === id && t.ownerId === identityId);
  return id === identityId;
}

function guard(db: any, op: string, p: any, who: { identityId: string; role: string }) {
  const mine = (type: string, id: string) => owns(db, who.identityId, type, id);
  if (p.ownerType && p.ownerId && !mine(p.ownerType, p.ownerId)) return 'forbidden';
  if (p.teamId && !mine('team', p.teamId)) return 'forbidden';
  if (p.ownedCarId) {
    const car = (db.ownedCars || []).find((c: any) => c.id === p.ownedCarId);
    if (!car || !mine(car.ownerType, car.ownerId)) return 'forbidden';
  }
  if (p.carId) {
    const car = (db.ownedCars || []).find((c: any) => c.id === p.carId);
    if (!car || !mine(car.ownerType, car.ownerId)) return 'forbidden';
  }
  if (p.garageId) {
    const g = (db.ownedGarages || []).find((x: any) => x.id === p.garageId);
    if (!g || !mine(g.ownerType, g.ownerId)) return 'forbidden';
  }
  if (p.entryId) {
    const e = (db.entries || []).find((x: any) => x.id === p.entryId);
    if (!e || !mine(e.entrantType === 'team' ? 'team' : 'driver', e.entrantId)) return 'forbidden';
  }
  if (op === 'enterRace') {
    if (p.entrantType === 'team') { if (!mine('team', p.entrantId)) return 'forbidden'; }
    else if (p.entrantId !== who.identityId) return 'forbidden';
  }
  if (op === 'requestPermission' && p.driverId !== who.identityId) return 'forbidden';
  if (op === 'decidePermission' || op === 'decideAllPermissions') {
    if (who.role !== 'admin' && who.role !== 'tp') {
      // A driver account that owns a GT team acts as its TP (the engine still
      // checks that the request belongs to one of the team's drivers).
      const ownsTeam = (db.teams || []).some((t: any) => t && t.ownerId === who.identityId);
      if (who.role !== 'driver' || !ownsTeam) return 'forbidden';
    }
  }
  if (op === 'setDriverDiscount' && who.role !== 'admin') return 'forbidden';
  return null;
}

function moneyKey(name: unknown) {
  return String(name || '').trim().toLowerCase();
}

async function loadMoney() {
  const drivers = await pg('GET', 'Driver Finances', { select: 'driver_name,amount' });
  const tps = await pg('GET', 'TP Finances', { select: 'tp_name,amount' });
  const dMap = new Map<string, number>();
  const tMap = new Map<string, number>();
  drivers.forEach((r: any) => dMap.set(moneyKey(r.driver_name), Number(r.amount) || 0));
  tps.forEach((r: any) => tMap.set(moneyKey(r.tp_name), Number(r.amount) || 0));
  return { dMap, tMap };
}

/*
 * GT uses the money that already exists in the database. Drivers are synced
 * from Driver Finances and team principals from TP Finances; no separate GT
 * wallet is handed out.
 */
function applyMoney(db: any, money: any) {
  let changed = false;
  (db.drivers || []).forEach((d: any) => {
    const key = moneyKey(d.name);
    let amount = 0;
    if (money.tMap.has(key)) amount = money.tMap.get(key);
    else if (money.dMap.has(key)) amount = money.dMap.get(key);
    if (Number(d.wallet) !== amount) {
      d.wallet = amount;
      changed = true;
    }
  });
  return changed;
}

function moneyDeltas(db: any, money: any) {
  const out: any[] = [];
  (db.drivers || []).forEach((d: any) => {
    const key = moneyKey(d.name);
    if (key === 'test principal') return;
    const isTp = money.tMap.has(key);
    const before = isTp ? money.tMap.get(key) : (money.dMap.has(key) ? money.dMap.get(key) : null);
    if (before === null) return;
    const after = Number(d.wallet) || 0;
    if (Number(before) === after) return;
    out.push({ kind: isTp ? 'tp' : 'driver', name: d.name, amount: after });
  });
  return out;
}

async function loadGt3Extras(db: any) {
  try {
    const [drivers, contracts, teams, series, races, seasons] = await Promise.all([
      pg('GET', 'Drivers', { select: 'driver_id,gt3_permission' }),
      pg('GET', 'Contracts', { select: 'driver_id,team_id,loan_from_team_id,amount,from_year,till_year,contract_role,seat' }),
      pg('GET', 'Teams', { select: 'team_id,team_key,team_name,series' }),
      pg('GET', 'series', { select: 'series_id,sort_order' }),
      pg('GET', 'races', { select: 'season_id,name,race_date' }),
      pg('GET', 'race_seasons', { select: 'season_id,series_id,year' })
    ]);
    const year = Number(String((db.meta && db.meta.currentDate) || '2024').slice(0, 4)) || 2024;
    const rank: Record<string, number> = {};
    series.forEach((s: any) => { rank[s.series_id] = Number(s.sort_order) || 999; });
    const gtRank = rank.GT3 || 55;
    const teamById: Record<string, any> = {};
    teams.forEach((t: any) => { teamById[String(t.team_id)] = t; });
    const permission: Record<string, string> = {};
    drivers.forEach((d: any) => { if (d.driver_id != null) permission[String(d.driver_id)] = String(d.gt3_permission || ''); });
    const seasonById: Record<string, any> = {};
    seasons.forEach((r: any) => { seasonById[String(r.season_id)] = r; });
    const mainRaces: Record<string, any[]> = {};
    races.forEach((r: any) => {
      const season = seasonById[String(r.season_id)];
      if (!season) return;
      const sid = String(season.series_id);
      (mainRaces[sid] = mainRaces[sid] || []).push({ date: String(r.race_date || '').slice(0, 10), name: String(r.name || '') });
    });
    const raceCount: Record<string, number> = {};
    seasons.forEach((r: any) => {
      if (Number(r.year) !== year) return;
      const sid = String(r.series_id);
      raceCount[sid] = (raceCount[sid] || 0) + races.filter((x: any) => String(x.season_id) === String(r.season_id)).length;
    });

    const best: Record<string, any> = {};
    contracts.forEach((c: any) => {
      if (c.driver_id == null) return;
      const from = c.from_year == null ? null : Number(c.from_year);
      const till = c.till_year == null ? null : Number(c.till_year);
      if (from != null && from > year) return;
      if (till != null && till < year) return;
      const team = teamById[String(c.team_id)];
      const parent = teamById[String(c.loan_from_team_id)];
      const teamRank = team ? (rank[team.series] || 999) : 999;
      const parentRank = parent ? (rank[parent.series] || 999) : 999;
      if (teamRank >= gtRank && parentRank >= gtRank) return;
      const key = String(c.driver_id);
      const controlling = parentRank < teamRank ? parent : team;
      const controllingRank = Math.min(teamRank, parentRank);
      const current = best[key];
      if (current && current.rank <= controllingRank) return;
      const seriesId = controlling ? String(controlling.series || '') : '';
      best[key] = {
        rank: controllingRank,
        controlled: true,
        permissionTeam: controlling ? String(controlling.team_key || controlling.team_name || '') : '',
        series: seriesId,
        seriesList: [team && team.series, parent && parent.series].filter(Boolean),
        salaryAnnual: Number(c.amount) || 0,
        seriesRaces: raceCount[seriesId] || 0
      };
    });

    const out: any = { gt3Permissions: permission, gt3Controlled: {}, gt3PermissionTeams: {}, gt3DriverSeries: {}, gt3DriverCosts: {}, mainRaces };
    Object.keys(best).forEach((key) => {
      const b = best[key];
      out.gt3Controlled[key] = !!b.controlled;
      out.gt3PermissionTeams[key] = b.permissionTeam;
      out.gt3DriverSeries[key] = b.seriesList;
      const perRace = b.salaryAnnual > 0 && b.seriesRaces > 0 ? b.salaryAnnual / b.seriesRaces : 0;
      out.gt3DriverCosts[key] = { salaryAnnual: b.salaryAnnual, series: b.series, seriesRaces: b.seriesRaces, perRace };
    });
    return out;
  } catch (e) {
    console.error('gt3 extras', e && (e as any).message);
    return {};
  }
}

function redactState(state: any, identityId: string, role: string) {
  if (!state || role === 'admin') return state;
  const ownedTeams: Record<string, boolean> = {};
  (state.teams || []).forEach((t: any) => { if (String(t.ownerId) === String(identityId)) ownedTeams[String(t.id)] = true; });
  const allowed: Record<string, boolean> = { [String(identityId)]: true };
  (state.teams || []).forEach((t: any) => {
    if (!ownedTeams[String(t.id)]) return;
    (t.driverIds || []).concat(t.juniorIds || []).forEach((id: string) => { allowed[String(id)] = true; });
  });
  const mine = (type: string, id: string) => type === 'team' ? !!ownedTeams[String(id)] : String(id) === String(identityId);

  state.drivers = (state.drivers || []).map((d: any) => String(d.id) === String(identityId) ? d : Object.assign({}, d, { wallet: null }));
  state.users = (state.users || []).map((u: any) => String(u.id) === String(identityId) ? u : Object.assign({}, u, { wallet: null }));
  state.teams = (state.teams || []).map((t: any) => ownedTeams[String(t.id)] ? t : Object.assign({}, t, {
    budget: null, racingIncome: null, salaryAnnual: null, salaryMonthly: null, soldFor: null
  }));
  state.ownedCars = (state.ownedCars || []).map((c: any) => mine(c.ownerType, c.ownerId) ? c : Object.assign({}, c, {
    price: null, basePrice: null, shippingCost: null, runningCostAnnual: null, runningCostBaseAnnual: null,
    runningCosts: null, transit: c.transit ? Object.assign({}, c.transit, { cost: null }) : c.transit
  }));
  state.ownedGarages = (state.ownedGarages || []).map((g: any) => mine(g.ownerType, g.ownerId) ? g : Object.assign({}, g, {
    price: null, unitPrice: null, rentMonthly: null, runningCostAnnual: null, runningCosts: null
  }));
  state.entries = (state.entries || []).map((e: any) => mine(e.entrantType === 'team' ? 'team' : 'driver', e.entrantId) ? e : Object.assign({}, e, {
    entryFee: null, supportCost: null, total: null,
    transport: e.transport ? Object.assign({}, e.transport, { cost: null, baseCost: null }) : e.transport
  }));
  state.seasonEntries = (state.seasonEntries || []).map((e: any) => {
    const type = e.ownerType || e.entrantType || 'driver';
    const id = e.ownerId || e.entrantId;
    return mine(type, id) ? e : Object.assign({}, e, { price: null });
  });
  state.gt3Contracts = (state.gt3Contracts || []).map((c: any) => ownedTeams[String(c.teamId)] ? c : Object.assign({}, c, {
    seatFee: null, minimumSeatFee: null, costBasis: null
  }));
  state.transactions = (state.transactions || []).filter((t: any) => mine(t.ownerType, t.ownerId));

  Object.keys(state.gt3DriverCosts || {}).forEach((k) => {
    if (allowed[k]) return;
    state.gt3DriverCosts[k] = Object.assign({}, state.gt3DriverCosts[k], { salaryAnnual: null });
  });
  ['gt3Permissions', 'gt3Controlled', 'gt3PermissionTeams', 'gt3DriverSeries'].forEach((mapKey) => {
    const src = state[mapKey] || {};
    const out: any = {};
    Object.keys(src).forEach((k) => { if (allowed[k]) out[k] = src[k]; });
    state[mapKey] = out;
  });
  return state;
}

async function run(p: any) {
  const actor = await actorFor(String(p.token || ''));
  if (!actor) return { ok: false, error: 'unauthorized' };

  const op = String(p.op || 'state');
  const kind = actor.role === 'tp' ? 'tp' : 'driver';

  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await stateRow();
    if (!row) return { ok: false, error: 'gt3_state_missing' };

    const db = structuredClone(row.data);
    Object.assign(db, await loadGt3Extras(db));
    let dirty = false;
    const money = await loadMoney();

    try {
      if (gt3Daily(db)) dirty = true;
      if (gt3Renew(db)) dirty = true;
      if (gt3Payroll(db)) dirty = true;
      if (gt3Names(db)) dirty = true;
      if (gt3Auctions(db)) dirty = true;
    } catch (e) {
      console.error('gt3 maintenance', e && e.message);
    }

    const before = (db.drivers || []).length;
    const ident = gt3Actions.ensureIdentity(db, { kind, name: actor.name });
    if ((db.drivers || []).length !== before) dirty = true;
    // Re-apply after identity creation so a new TP never gets the seed wallet.
    if (applyMoney(db, money)) dirty = true;
    const identityId = ident.identityId;

    let result: any = {};
    if (op !== 'state' && op !== 'ensureIdentity') {
      const fn = (gt3Actions as any)[op];
      if (!fn) return { ok: false, error: 'unknown_action' };
      const denied = guard(db, op, p, { identityId, role: actor.role });
      if (denied) return { ok: false, error: denied };
      try {
        result = await fn(db, Object.assign({}, p, { identityId }));
      } catch (e) {
        return { ok: false, error: (e && e.code) || 'action_failed', message: (e && e.message) || '' };
      }
      dirty = true;
    } else if (op === 'ensureIdentity') {
      result = ident;
    }

    if (dirty) {
      db.updatedAt = new Date().toISOString();
      const deltas = moneyDeltas(db, money);
      const saved = savedVersion(await rpc('gt3_commit', { p_data: db, p_version: row.version, p_money: deltas }));
      if (saved != null && !Number.isNaN(saved)) {
        return { ok: true, result, state: redactState(gt3PublicDb(db), identityId, actor.role), identityId, version: saved };
      }
      continue;
    }
    return { ok: true, result, state: redactState(gt3PublicDb(db), identityId, actor.role), identityId, version: row.version };
  }
  return { ok: false, error: 'gt3_busy' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  let body: any;
  try { body = await req.json(); } catch (_) { return json({ ok: false, error: 'invalid_json' }, 400); }
  if (body && body.action && body.action !== 'gt3') return json({ ok: false, error: 'unknown_action' }, 400);
  if (!KEY) return json({ ok: false, error: 'service_key_missing' }, 500);
  try {
    return json(await run(body || {}), 200);
  } catch (e) {
    console.error('gt3 function error', e && e.message);
    return json({ ok: false, error: 'internal_error' }, 500);
  }
});
