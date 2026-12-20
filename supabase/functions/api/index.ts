/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   BeTheGrid â€” Supabase Edge Function (server-side gateway)

   This replaces the browser-side PostgREST client. The browser POSTs
   { action, ...payload } here; this function holds the service_role key
   in an environment variable and is the ONLY thing allowed to touch the
   database. Row Level Security is re-enabled, so the publishable key
   (which is public anyway on GitHub Pages) is inert.

   Deploy:
     supabase link --project-ref jocmjietuviegelluiev
     supabase secrets set SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
     supabase functions deploy api --no-verify-jwt
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */


const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || 'https://jocmjietuviegelluiev.supabase.co').replace(/\/+$/, '');
const BASE = SUPABASE_URL + '/rest/v1/';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json' }, CORS)
  });
}

/* â”€â”€ low-level PostgREST â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function pg(method, table, params, body) {
  var qs = [];
  if (params) {
    Object.keys(params).forEach(function (k) {
      qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
  }
  var url = BASE + encodeURIComponent(table) + (qs.length ? '?' + qs.join('&') : '');
  const headers = {
    'apikey': KEY,
    'Authorization': 'Bearer ' + KEY,
    'Content-Type': 'application/json'
  };
  if (method === 'POST' || method === 'PATCH') headers['Prefer'] = 'return=representation';

  const res = await fetch(url, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 204) return [];
  const text = await res.text();
  let j;
  try { j = text ? JSON.parse(text) : []; } catch (e) { j = null; }
  if (res.status >= 400) {
    const msg = (j && (j.message || j.error)) || ('http_' + res.status);
    const err = new Error(msg);
    err.httpStatus = res.status;
    throw err;
  }
  return j == null ? [] : j;
}

/** Call a PostgREST RPC (returns an array of rows, or []). */
async function rpc(fn, args) {
  const url = BASE + 'rpc/' + fn;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args || {})
  });
  const text = await res.text();
  let j;
  try { j = text ? JSON.parse(text) : []; } catch (e) { j = null; }
  if (res.status >= 400) {
    const msg = (j && (j.message || j.error)) || ('http_' + res.status);
    const err = new Error(msg);
    err.httpStatus = res.status;
    throw err;
  }
  if (j == null) return [];
  return Array.isArray(j) ? j : [j];
}

/** POST with upsert semantics (merge duplicates on the primary key). */
async function pgUpsert(table, body) {
  const url = BASE + encodeURIComponent(table);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify(body)
  });
  if (res.status === 204) return [];
  const text = await res.text();
  let j;
  try { j = text ? JSON.parse(text) : []; } catch (e) { j = null; }
  if (res.status >= 400) {
    const msg = (j && (j.message || j.error)) || ('http_' + res.status);
    const err = new Error(msg);
    err.httpStatus = res.status;
    throw err;
  }
  return j == null ? [] : j;
}

/** POST with upsert semantics on a NON-primary unique key (PostgREST
 *  ?on_conflict=<col>). Used for app_state, whose real key is `series` — the
 *  league row is id 1 and every extra series needs its own row. */
async function pgUpsertOn(table, onConflict, body) {
  const url = BASE + encodeURIComponent(table) + '?on_conflict=' + encodeURIComponent(onConflict);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify(body)
  });
  if (res.status === 204) return [];
  const text = await res.text();
  let j;
  try { j = text ? JSON.parse(text) : []; } catch (e) { j = null; }
  if (res.status >= 400) {
    const msg = (j && (j.message || j.error)) || ('http_' + res.status);
    const err = new Error(msg);
    err.httpStatus = res.status;
    throw err;
  }
  return j == null ? [] : j;
}

function eq(params) {
  var out = {};
  Object.keys(params || {}).forEach(function (k) {
    out[k] = 'eq.' + params[k];
  });
  return out;
}

/** Convert a row's value; helper to read text columns safely. */
function str(v) { return v == null ? '' : String(v).trim(); }
function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
function posOrNull(v) { var n = num(v); return n > 0 ? n : null; }

/* â”€â”€ admin audit logging â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
function logId() {
  try { return crypto.randomUUID(); }
  catch (e) { return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10); }
}
async function logAdmin(ctx, what) {
  try {
    await pg('POST', 'Logs', null, {
      log_id: logId(),
      log_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
      who: ctx && ctx.user ? str(ctx.user.username) : 'system',
      what: str(what)
    });
  } catch (e) {
    console.error('logAdmin failed', e && e.message);
  }
}

/* â”€â”€ shared helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const SKILL_WEIGHTS = {
  cornering: 0.20, braking: 0.18, accuracy: 0.15, control: 0.14,
  reactions: 0.11, overtaking: 0.08, defending: 0.07, smoothness: 0.05,
  adaptability: 0.02
};
const SKILL_KEYS = ['cornering', 'braking', 'reactions', 'accuracy', 'control',
  'smoothness', 'overtaking', 'defending', 'adaptability'];

function weightedOvr(d) {
  var w = 0;
  SKILL_KEYS.forEach(function (k) { w += num(d[k]) * SKILL_WEIGHTS[k]; });
  return Math.max(0, Math.min(99, Math.round(w)));
}

/** Live average driver profile per tier, used as the new-driver baseline. */
function driverStartingRatingOptions(drivers, teams, seriesRows) {
  var seriesById = {}, teamById = {}, tiers = {};
  (seriesRows || []).forEach(function (s) {
    var id = str(s.series_id);
    if (id && s.tier != null) seriesById[id] = { id: id, name: str(s.name) || id, tier: num(s.tier) };
  });
  (teams || []).forEach(function (t) { teamById[String(t.team_id)] = t; });
  (drivers || []).forEach(function (d) {
    var team = teamById[String(d.team_id)];
    var series = team && seriesById[str(team.series)];
    if (!series) return;
    var acc = tiers[series.id] || (tiers[series.id] = { series: series, drivers: [] });
    acc.drivers.push(d);
  });
  var activeTiers = Object.keys(tiers).map(function (k) { return tiers[k].series.tier; });
  var minTier = Math.min.apply(null, activeTiers);
  if (!Number.isFinite(minTier)) return [];
  function median(values) {
    values = values.filter(function (v) { return Number.isFinite(v); }).sort(function (a, b) { return a - b; });
    if (!values.length) return 0;
    var middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  }
  return Object.keys(tiers).map(function (id) {
    var acc = tiers[id], series = acc.series, rows = acc.drivers;
    var baselineOvr = median(rows.map(function (d) { return num(d.ovr); }));
    var baselineTargetOvr = median(rows.map(function (d) { return num(d.target_ovr); }));
    var attributes = {};
    SKILL_KEYS.forEach(function (key) { attributes[key] = median(rows.map(function (d) { return num(d[key]); })); });
    // Keep the live median skill shape while aligning its weighted OVR to the
    // actual median OVR shown on the roster (F1 80, XGT 75 in current data).
    var correction = baselineOvr - weightedOvr(attributes);
    SKILL_KEYS.forEach(function (key) { attributes[key] = Math.max(0, Math.min(99, attributes[key] + correction)); });
    return {
      seriesId: series.id, name: series.name, tier: series.tier, drivers: rows.length,
      baselineOvr: baselineOvr, baselineTargetOvr: baselineTargetOvr,
      attributes: attributes, maxOffset: series.tier === minTier ? 10 : 5
    };
  }).filter(Boolean).sort(function (a, b) { return a.tier - b.tier || a.name.localeCompare(b.name); });
}

function hexToRgb(hex) {
  if (!hex) return null;
  var h = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(h)) return parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16);
  if (/^[0-9a-f]{3}$/i.test(h)) return parseInt(h[0] + h[0], 16) + ',' + parseInt(h[1] + h[1], 16) + ',' + parseInt(h[2] + h[2], 16);
  return String(hex).trim(); // already "r,g,b"
}

function salaryFor(annual, month) {
  var m = month || 1;
  var monthly = annual / 12;
  return { annual: annual, monthly: monthly, paidToDate: monthly * m, thisMonth: monthly };
}

function roleSeatRange(role) {
  var r = str(role).toLowerCase();
  if (/reserve/.test(r)) return [3, 5];
  if (/junior/.test(r)) return [6, 16];
  if (/affiliate/.test(r)) return [17, 30];
  return [1, 2];
}

/* â”€â”€ caches (reset per request) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

var _teamsById = null, _teamsByKey = null;
function resetCaches() { _teamsById = null; _teamsByKey = null; }

async function teamsCache() {
  if (_teamsById) return { byId: _teamsById, byKey: _teamsByKey };
  var rows = await pg('GET', 'Teams', { select: '*' });
  _teamsById = {}; _teamsByKey = {};
  rows.forEach(function (t) {
    var o = { id: t.team_id, key: str(t.team_key), name: str(t.team_name), c1: t.color_primary, c2: t.color_secondary, series: str(t.series), car: str(t.car_manufacturer_2024), logo: str(t.logo) };
    _teamsById[o.id] = o;
    if (o.key) _teamsByKey[o.key] = o;
  });
  return { byId: _teamsById, byKey: _teamsByKey };
}
function teamByKey(byKey, key) {
  if (!key) return null;
  if (byKey[key]) return byKey[key];
  var normalise=function(value){return String(value||'').normalize('NFKC').trim().toLowerCase().replace(/[\s_-]+/g,' ');};
  var wanted=normalise(key),matches=Object.keys(byKey).map(function(k){return byKey[k];}).filter(function(t){return normalise(t.key)===wanted||normalise(t.name)===wanted;});
  // Never guess between similarly named teams in different series.
  var unique=matches.filter(function(t,i){return matches.findIndex(function(x){return x.id===t.id;})===i;});
  return unique.length===1?unique[0]:null;
}
function teamById(byId, id) { return id == null ? null : (byId[id] || null); }

async function appState() {
  try {
    var rows = await pg('GET', 'app_state', { select: 'month,year,day', id: 'eq.1' });
    if (rows && rows[0]) return { month: num(rows[0].month) || 1, year: num(rows[0].year) || 2024, day: num(rows[0].day) || 15 };
  } catch (e) {
    var r2 = await pg('GET', 'app_state', { select: 'month,year', id: 'eq.1' });
    if (r2 && r2[0]) return { month: num(r2[0].month) || 1, year: num(r2[0].year) || 2024, day: 15 };
  }
  return { month: 1, year: 2024, day: 15 };
}

/* â”€â”€ row mappers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function driverFromRow(d, byId, hasAccountSet, adminOnly) {
  var team = teamById(byId, d.team_id);
  var o = {
    driver: str(d.full_name),
    nation: str(d.nation),
    number: d.driver_number != null ? String(d.driver_number) : '',
    ovr: num(d.ovr),
    ovrAdjustment: 0,
    targetOvr: num(d.target_ovr),
    attributes: {
      cornering: num(d.cornering), braking: num(d.braking), reactions: num(d.reactions),
      accuracy: num(d.accuracy), control: num(d.control), smoothness: num(d.smoothness),
      overtaking: num(d.overtaking), defending: num(d.defending)
    },
    aggression: d.aggression != null && d.aggression !== '' ? num(d.aggression) : null,
    aggressionLocked: d.aggression != null && d.aggression !== '',
    team: team ? team.key : null,
    affiliation: str(d.affiliation) || null,
    teamColor: team ? hexToRgb(team.c1) : null,
    teamColor2: team ? hexToRgb(team.c2) : null,
    hasAccount: hasAccountSet && hasAccountSet.has
      ? (hasAccountSet.has(String(d.driver_id)) || hasAccountSet.has('n:' + normName(str(d.full_name))))
      : false
  };
  if (adminOnly) {
    o.gameIdentity = str(d['game identity']);
    o.f1mId = str(d.f1m_id);
    o.driverId = d.driver_id;
    o.driverPerk = str(d.driver_perk) || '';
    o.gt3Permission = str(d.gt3_permission) || '';
  }
  return o;
}

function teamFromRow(t) {
  return {
    team: str(t.team_key), teamName: str(t.team_name),
    color1: str(t.color_primary), color2: str(t.color_secondary),
    series: str(t.series), car: str(t.car_manufacturer_2024), logo: str(t.logo)
  };
}

function contractFromRow(c, byId) {
  var team = teamById(byId, c.team_id);
  return {
    row: c.contract_id,
    driver: str(c.driver_name), team: team ? team.key : '',
    salary: num(c.amount), from: str(c.from_year), till: str(c.till_year),
    seat: c.seat != null ? String(c.seat) : '',
    bonus: num(c.signing_bonus) > 0 ? num(c.signing_bonus) : 0,
    promise: (str(c.promise_series) || str(c.promise_by)) ? { series: str(c.promise_series), by: str(c.promise_by) } : null,
    buyoutMultiplier: c.buyout_multiplier == null ? 2 : num(c.buyout_multiplier)
  };
}

async function currentDriverContracts(rows, byId, fallbackYear) {
  var years = {}, active = [];
  for (var i = 0; i < rows.length; i++) {
    var c = rows[i];
    // Unassigned/free-agent contract rows have no paying team and must not be
    // counted in a driver's displayed salary under the fallback F1 clock.
    if (c.team_id == null) continue;
    var team = teamById(byId, c.team_id);
    if (!team) continue;
    var series = team.series || 'F1';
    if (years[series] == null) {
      var today = await partsToday(series);
      years[series] = today ? Number(today.slice(0, 4)) : fallbackYear;
    }
    if (c.from_year != null && c.till_year != null && num(c.from_year) <= years[series] && num(c.till_year) >= years[series]) active.push(c);
  }
  return active;
}

function tpFromRow(t, byId, hasAccountSet) {
  var team = teamById(byId, t.team_id);
  return {
    name: str(t.name), team: team ? team.key : '', contractID: num(t.contractID),
    nation: str(t.nation),
    salary: num(t.salary),
    hasAccount: hasAccountSet && hasAccountSet.has ? hasAccountSet.has(t.tp_id) : false
  };
}

function mailFromRow(m) {
  return { row: m.mail_id, from: str(m.from_user), to: str(m.to_user), message: str(m.message), read: !!m.marked };
}

function sponsorFromRow(s) {
  return { sponsor: str(s.sponsor_name), amount: num(s.amount_usd_million), team: str(s.team_key), season: 'current' };
}

/* â”€â”€ offers (offers + latest counter each) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function listOffers() {
  var offers = await pg('GET', 'Contract Offers', { select: '*' });
  offers.sort(function (a, b) { return num(b.offer_id) - num(a.offer_id); });
  var counters = [];
  try { counters = await pg('GET', 'Counter Offers', { select: '*' }); } catch (e) { counters = []; }
  var latest = {};
  counters.forEach(function (c) {
    var oid = c.offer_id;
    if (!latest[oid] || (num(c.round_number) >= num(latest[oid].round_number))) latest[oid] = c;
  });
  var byId = (await teamsCache()).byId;
  return offers.map(function (o) {
    var team = teamById(byId, o.team_id);
    var teamKey = team ? team.key : str(o.team_key);
    var c = latest[o.offer_id];
    var counter = c ? {
      role: str(c.role), salary: num(c.salary),
      from: str(c.from_year), till: str(c.till_year),
      terms: str(c.extra_terms), message: str(c.message), bySide: str(c.countered_side || 'driver'),
      buyoutMultiplier: c.buyout_multiplier == null ? 2 : num(c.buyout_multiplier), signableOn: str(c.signable_on)
    } : null;
    return {
      row: o.offer_id,
      team: teamKey,
      target: str(o.target_driver_name),
      salary: num(o.offered_salary),
      from: str(o.from_year), till: str(o.till_year),
      role: str(o.role), terms: str(o.extra_terms), message: str(o.message),
      initiatedSide: str(o.initiated_side || 'tp'),
      status: str(o.result),
      buyoutMultiplier: o.buyout_multiplier == null ? 2 : num(o.buyout_multiplier),
      talksStartedOn: str(o.talks_started_on), roleProposedOn: str(o.role_proposed_on),
      signableOn: str(c && c.signable_on || o.signable_on), agreedOn: str(o.agreed_on),
      signedOn: str(o.signed_on), closedOn: str(o.closed_on), closeReason: str(o.last_sign_error),
      revisionCount: num(o.revision_count), leakChance: Math.min(100, 5 + 2 * Math.pow(num(o.revision_count), 2)),
      signingError: str(o.last_sign_error),
      modify: o.modify_contract_id != null,
      hasCounter: !!counter,
      counter: counter,
      bonus: num(o.signing_bonus) > 0 ? num(o.signing_bonus) : 0,
      promise: (str(o.promise_series) || str(o.promise_by)) ? { series: str(o.promise_series), by: str(o.promise_by) } : null,
      parentTeam: str(o.parent_team_key),
      parentCompensation: num(o.parent_compensation),
      paySeat: str(o.pay_for_seat_by) ? { payer: str(o.pay_for_seat_by), amount: num(o.pay_for_seat_amount) } : null,
      offerKind: str(o.offer_kind),
      loanTeam: str(o.loan_team_key),
      loanPercent: num(o.loan_percent),
      driverAccepted: !!o.driver_accepted,
      loanTeamAccepted: !!o.loan_team_accepted,
      parentRole: str(o.parent_role)
    };
  });
}

/* â”€â”€ auto-deny â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function listAutoDeny() {
  var rows = await pg('GET', 'Auto Deny Contract Rules', { select: '*' });
  return rows.map(function (r) {
    return {
      name: str(r.driver_name),
      minLength: num(r.length_less_than_seasons) || null,
      maxLength: num(r.length_more_than_seasons) || null,
      minSalary: num(r.amount_less_than) || null,
      teams: str(r.teams_restriction).split(/[;,]/).map(function (s) { return s.trim(); }).filter(Boolean)
    };
  });
}

function applyAutoDeny(offers, rules) {
  if (!rules.length) return offers;
  offers.forEach(function (o) {
    // An offer that already reached a decision (accepted/declined/expired) is
    // settled: re-running the rules must not overwrite that status.
    if (str(o.status)) return;
    var rule = rules.filter(function (r) { return r.name === o.target; })[0];
    if (!rule) return;
    // Both endpoints are inclusive years, so a 1-year deal is 1 not 0 — a
    // minLength of 1 used to reject every single-season offer.
    var len = (num(o.from) && num(o.till)) ? (num(o.till) - num(o.from) + 1) : 0;
    var salary = num(o.salary);
    var deny = false;
    if (rule.minLength && len < rule.minLength) deny = true;
    if (rule.maxLength && len > rule.maxLength) deny = true;
    if (rule.minSalary && salary < rule.minSalary) deny = true;
    // Team names are stored in mixed styles ("red_bull" vs "Red Bull"), so
    // compare loosely instead of requiring an exact string match.
    if (rule.teams.length && rule.teams.some(function (t) { return teamLoose(t) === teamLoose(o.team); })) deny = true;
    if (deny) o.status = 'Rejected';
  });
  return offers;
}

/* â”€â”€ contract acceptance (single atomic DB transaction) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

/* Contract history helpers â€” the site's timeline of hires / changes / team
 * swaps for drivers and team principals (a TP may swap teams, so each gets a
 * history row per assignment). */
async function logContractHistory(entry) {
  try {
    var entityName = str(entry.entityName);
    var teamKey = str(entry.teamKey) || '';
    var ev = str(entry.event) || 'hire';
    var y0 = entry.fromYear != null ? num(entry.fromYear) : 0;
    var y1 = entry.tillYear != null ? num(entry.tillYear) : 0;
    // A move can re-log the same (entity, team, years, event) tuple as the
    // backfill dedupe key â€” remove any existing row with that key first so the
    // unique index doesn't silently block the fresh current row.
    try {
      var prior = await pg('GET', 'contract_history', {
        entity_name: 'eq.' + entityName, team_key: 'eq.' + teamKey, event: 'eq.' + ev,
        select: 'history_id,from_year,till_year'
      });
      // Sequential awaits: the POST below relies on these deletes having
      // committed, and a fire-and-forget DELETE raced it (a failed one was an
      // unhandled rejection rather than an error we could see).
      for (var pri = 0; pri < prior.length; pri++) {
        var r = prior[pri];
        var a = r.from_year != null ? num(r.from_year) : 0;
        var b = r.till_year != null ? num(r.till_year) : 0;
        if (a === y0 && b === y1) await pg('DELETE', 'contract_history', { history_id: 'eq.' + r.history_id });
      }
    } catch (e) {}
    await pg('POST', 'contract_history', null, {
      entity_type: str(entry.entityType) || 'driver',
      entity_name: entityName,
      series: str(entry.series) || null,
      team_id: entry.teamId != null ? num(entry.teamId) : null,
      team_key: teamKey,
      role: str(entry.role) || null,
      from_year: entry.fromYear != null ? num(entry.fromYear) : null,
      till_year: entry.tillYear != null ? num(entry.tillYear) : null,
      salary: entry.salary != null ? num(entry.salary) : null,
      event: ev,
      is_current: !!entry.isCurrent
    });
  } catch (e) {}
}
async function clearCurrentHistory(entityType, entityName, series) {
  try {
    // Retire only the CURRENT rows for this entity — optionally scoped to one
    // series, so a driver's seat in another series (e.g. XGT racing vs an F1
    // reserve seat) is never wiped when their F1 contract changes.
    var filter = {
      entity_type: 'eq.' + entityType,
      entity_name: 'eq.' + entityName,
      is_current: 'eq.true'
    };
    if (series) filter.series = 'eq.' + series;
    await pg('PATCH', 'contract_history', filter, { is_current: false });
  } catch (e) {}
}

/* â”€â”€ identity / auth helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const SERIES_TIER_NUM = { 'F1': 1, 'XGT': 2, 'GT3': 3, 'GT4': 4, 'F2': 4 };

async function teamTierNum(team) {
  if (!team || !team.series) return null;
  var s = str(team.series).toUpperCase();
  try {
    var rows = await pg('GET', 'series_tiers', { series: 'eq.' + s });
    if (rows[0] && num(rows[0].tier) > 0) return num(rows[0].tier);
  } catch (e) {}
  return SERIES_TIER_NUM[s] != null ? SERIES_TIER_NUM[s] : null;
}

/** Junior and Affiliate feeder-development deals may only be with a team in a
 *  HIGHER tier (lower tier number) than the driver's current team. Reserve
 *  contracts are non-driving roles and can span series tiers. */
function isFeederDevelopmentRole(role) {
  return /^(junior|affiliate)$/i.test(str(role).trim());
}
async function feederTierAllowed(driverName, targetTeam) {
  var d = await findDriver(driverName);
  if (!d) return true;
  var byId = (await teamsCache()).byId;
  var driverTeam = teamById(byId, d.team_id);
  var targetTier = await teamTierNum(targetTeam);
  var driverTier = await teamTierNum(driverTeam);
  if (targetTier == null || driverTier == null) return true;
  return targetTier < driverTier;
}

/** The team where the driver currently holds a DRIVING seat (1-2, or 1-8 GT). */
async function parentDrivingTeam(driverName) {
  try {
    var contracts = await pg('GET', 'Contracts', { driver_name: 'eq.' + driverName });
    var byId = (await teamsCache()).byId;
    var best = null;
    contracts.forEach(function (c) {
      var team = teamById(byId, c.team_id);
      if (!team) return;
      var s = num(c.seat);
      var drivingMax = /^(GT3|GT4)$/i.test(str(team.series)) ? 8 : 2;
      if (s >= 1 && s <= drivingMax) {
        var t = num(c.till_year);
        if (!best || t >= best.till) best = { team: team, till: t };
      }
    });
    return best ? best.team : null;
  } catch (e) { return null; }
}

/** Accept vs On Hold by role:
 *  - Driving: a second overlapping drive â†’ On Hold (admin approval needed).
 *  - Reserve/Junior/Affiliate: a feeder contract with a DIFFERENT team
 *    overlapping â†’ On Hold (admin approval needed). */
async function acceptDecision(driverName, fromYear, tillYear, role, targetTeamId) {
  var isFeeder = /reserve|junior|affiliate/i.test(str(role));
  var f = Number(fromYear), t = Number(tillYear);
  if (isNaN(f) || isNaN(t)) return { result: 'Accepted', parentKey: '' };
  var byId = (await teamsCache()).byId;
  var contracts = await pg('GET', 'Contracts', { driver_name: 'eq.' + driverName });
  var drivingOverlap = false, feederOtherTeam = false;
  for (var i = 0; i < contracts.length; i++) {
    var c = contracts[i];
    var cf = Number(c.from_year), ct = Number(c.till_year);
    if (isNaN(cf) || isNaN(ct)) continue;
    if (f <= ct && cf <= t) {
      // A seat is a driving seat if 1â€“2, or 1â€“8 on a GT team (GT3/GT4).
      var cTeam = teamById(byId, c.team_id);
      var drivingMax = (cTeam && /^(GT3|GT4)$/i.test(str(cTeam.series))) ? 8 : 2;
      var s = num(c.seat);
      if (s >= 1 && s <= drivingMax) drivingOverlap = true;
      else if (String(c.team_id) !== String(targetTeamId)) feederOtherTeam = true;
    }
  }
  if (isFeeder) {
    if (!feederOtherTeam) return { result: 'Accepted', parentKey: '' };
    var parent = await parentDrivingTeam(driverName);
    if (parent) {
      var tier = await teamTierNum(parent);
      if (tier != null && tier >= 2) return { result: 'Parent Approval', parentKey: str(parent.key) };
    }
    return { result: 'On Hold', parentKey: '' };
  }
  return { result: drivingOverlap ? 'On Hold' : 'Accepted', parentKey: '' };
}

/* â”€â”€ minimum-pay tiers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const SERIES_TIER_DEFAULT = { 'F1': 1.0, 'XGT': 0.75, 'GT3': 0.50, 'GT4': 0.40, 'F2': 0.40 };

async function seriesMultiplier(series) {
  var s = str(series).toUpperCase();
  try {
    var rows = await pg('GET', 'series_tiers', { series: 'eq.' + s });
    if (rows[0] && num(rows[0].multiplier) > 0) return num(rows[0].multiplier);
  } catch (e) { /* table may not exist yet */ }
  return SERIES_TIER_DEFAULT[s] != null ? SERIES_TIER_DEFAULT[s] : 1.0;
}

async function lastContractRow(driverName) {
  var rows = await pg('GET', 'Contracts', { driver_name: 'eq.' + driverName, select: '*' });
  if (!rows.length) return null;
  rows.sort(function (a, b) {
    return (num(b.till_year) - num(a.till_year)) || (num(b.contract_id) - num(a.contract_id));
  });
  return rows[0];
}

/** The contract with the driver's HIGHEST salary (ties â†’ newest). Used for the
 *  minimum-pay floor: a driver can't be signed for less than 70% of their best
 *  previous contract (scaled to the target tier). */
async function highestContractRow(driverName) {
  var rows = await pg('GET', 'Contracts', { driver_name: 'eq.' + driverName, select: '*' });
  if (!rows.length) return null;
  var best = null;
  rows.forEach(function (r) {
    var amt = num(r.amount);
    if (!best || amt > num(best.amount) || (amt === num(best.amount) && num(r.contract_id) > num(best.contract_id))) best = r;
  });
  return best;
}

/** Calendar month index (yearÃ—12 + monthâˆ’1) for 'YYYY-MM-DD'. */
function monthIndex(dateStr) {
  var p = String(dateStr || '').split('-').map(Number);
  if (p.length !== 3 || !p[0] || !p[1]) return 0;
  return p[0] * 12 + (p[1] - 1);
}
function atLeastOneMonthLater(a, b) { return monthIndex(b) - monthIndex(a) >= 1; }

/** Lowest free seat in a role's range for a team over a window, ignoring one
 *  contract (the one being modified). */
async function freeSeatForRole(role, teamId, fromYear, tillYear, excludeContractId) {
  var range = roleSeatRange(role);
  var contracts = [];
  try { contracts = await pg('GET', 'Contracts', { team_id: 'eq.' + teamId, select: 'contract_id,seat,from_year,till_year,driver_name' }); } catch (e) { return range[0]; }
  var lo = range[0], hi = range[1];
  var tf = fromYear != null ? fromYear : 0;
  var tt = tillYear != null ? tillYear : 9999;
  for (var s = lo; s <= hi; s++) {
    var occupied = contracts.some(function (x) {
      if (String(x.contract_id) === String(excludeContractId)) return false;
      if (!str(x.driver_name)) return false; // empty-name ghost contract doesn't occupy a seat
      if (num(x.seat) !== s) return false;
      return (num(x.till_year) >= tf) && (num(x.from_year) <= tt);
    });
    if (!occupied) return s;
  }
  return null;
}

/** Minimum pay for a driver signing into a target series tier.
 *  Based on the driver's HIGHEST previous contract, normalized to F1 scale:
 *      min = (best / bestTier) Ã— 0.7 Ã— targetTier Ã— roleMult */
function roleMinMult(role) {
  var r = str(role).toLowerCase();
  if (/reserve/.test(r)) return 0.6;
  if (/junior/.test(r)) return 0.4;
  if (/affiliate/.test(r)) return 0.1;
  return 1.0;
}

async function minPayFor(driverName, series, role) {
  var c = await highestContractRow(driverName);
  if (!c) return 0;
  var amount = num(c.amount);
  if (!(amount > 0)) return 0;
  var byId = (await teamsCache()).byId;
  var team = teamById(byId, c.team_id);
  var lastMult = await seriesMultiplier(team ? team.series : '');
  var targetMult = await seriesMultiplier(series);
  if (!(lastMult > 0)) return 0;
  var base = amount / lastMult; // normalize to tier-1 scale
  return Math.round(base * 0.7 * targetMult * roleMinMult(role));
}

/** Live minimum-pay lookup for the contract forms. */
async function contractMinPay(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  if (!p.team) return { ok: false, error: 'missing_fields' };
  var team0 = teamByKey((await teamsCache()).byKey, p.team);
  if (!team0) return { ok: false, error: 'invalid_team' };
  var driver = p.driver || (ctx.role === 'driver' ? ctx.driverName : null);
  if (!driver) return { ok: false, error: 'missing_fields' };
  var min = await minPayFor(driver, team0.series, p.role);
  return { ok: true, minPay: min, series: team0.series };
}

/** A driver's minimum salary per series â€” shown when they open an offer form. */
async function driverMinPays(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'driver') return { ok: false, error: 'unauthorized' };
  var seriesList = ['F1', 'XGT', 'GT3', 'GT4'];
  var minimums = [];
  for (var i = 0; i < seriesList.length; i++) {
    minimums.push({ series: seriesList[i], minPay: await minPayFor(ctx.driverName, seriesList[i], 'Driving') });
  }
  return { ok: true, driver: ctx.driverName, minimums: minimums };
}

/* â”€â”€ LOGIN â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function login(username, password) {
  var users = await rpc('login_user', { p_username: username, p_password: password });
  if (!users.length) return { ok: false, error: 'unauthorized' };
  var user = users[0];
  var token = await createSession(str(user.username));
  return await sessionPayload(user, token);
}

/** Rebuild the login payload from an already-authenticated user (token path).
 *  Used by tryAutoLogin / refresh so no password ever needs to be stored. */
async function session(p) {
  var user = await sessionUser(str(p && p.token));
  if (!user) return { ok: false, error: 'unauthorized' };
  return await sessionPayload(user, str(p && p.token));
}

/* GT teams live in gt3_state, not in the main Teams / Team Principals tables.
 * Anyone who owns a GT team (a driver or a team principal) gets their teams in
 * the session payload so the dashboard can switch into TP mode for that team. */
async function gtOwnedTeamsFor(identityName) {
  try {
    var wanted = String(identityName || '');
    if (!wanted) return [];
    var gtNorm = function (v) {
      return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').trim();
    };
    var rows = await pg('GET', 'gt3_state', { id: 'eq.default', select: 'data' });
    var db = rows && rows[0] && rows[0].data;
    if (!db || !Array.isArray(db.teams)) return [];
    var gtDrivers = Array.isArray(db.drivers) ? db.drivers : [];
    var wantNorm = gtNorm(wanted);
    var ident = gtDrivers.find(function (d) { return d && gtNorm(d.name) === wantNorm; });
    if (!ident) return [];
    var seasonKey = String((db.meta && db.meta.season) || '2024');
    var out = [];
    db.teams.forEach(function (t) {
      if (!t || !t.id || String(t.ownerId) !== String(ident.id)) return;
      var raw = (t.seriesBySeason && t.seriesBySeason[seasonKey]) || t.series || ['GT3'];
      var list = (Array.isArray(raw) ? raw : String(raw).split(/[+,]/))
        .map(function (x) { return String(x || '').trim().toUpperCase(); })
        .filter(function (x, i, a) { return (x === 'GT3' || x === 'TCR') && a.indexOf(x) === i; });
      if (!list.length) list = ['GT3'];
      out.push({
        key: 'gt3-' + t.id,
        kind: 'gt3',
        id: 'gt3-' + t.id,
        gtTeamId: t.id,
        name: String(t.name || t.id),
        series: list[0],
        seriesList: list,
        logo: t.logo || null,
        colorPrimary: t.colorPrimary || t.color || '#c8102e',
        colorSecondary: t.colorSecondary || '#111111',
        budget: num(t.budget),
        ownerId: ident.id,
        ownerName: String(t.ownerName || ident.name || '')
      });
    });
    return out;
  } catch (e) { return []; }
}

async function sessionPayload(user, token) {
  await processContractWorkflows();
  var role = str(user.role).toLowerCase();
  var username = str(user.username);
  var state = await appState();
  var featureFlags = await siteFeatureFlags();
  var byId = (await teamsCache()).byId, byKey = (await teamsCache()).byKey;
  var importantSenders = [];
  try {
    var impRows = await pg('GET', 'Important Senders', { username: 'eq.' + str(user.username) });
    importantSenders = impRows.map(function (r) { return str(r.sender_name); });
  } catch (e) {}

  if (role === 'admin') {
    var drivers = await pg('GET', 'Drivers', { select: '*' });
    var accountDrivers = await pg('GET', 'Users', { role: 'eq.driver', select: 'driver_id,driver_name' });
    var hasSet = new Set();
    accountDrivers.forEach(function (u) {
      if (u.driver_id != null && u.driver_id !== '') hasSet.add(String(u.driver_id));
      if (u.driver_name) hasSet.add('n:' + normName(u.driver_name));
    });
    var teams = await pg('GET', 'Teams', { select: '*' });
    var ratingSeriesRows = await pg('GET', 'series', { select: 'series_id,name,tier' });
    var ratingSeries = driverStartingRatingOptions(drivers, teams, ratingSeriesRows);
    var tps = await pg('GET', 'Team Principals', { select: '*' });
    var tpAcct = await pg('GET', 'Users', { role: 'eq.tp', select: 'tp_id' });
    var tpSet = new Set();
    tpAcct.forEach(function (u) { if (u.tp_id != null) tpSet.add(u.tp_id); });
    var offers = await listOffers();
    var mail = (await pg('GET', 'Mail', { select: '*' })).map(mailFromRow);
    var contracts = (await pg('GET', 'Contracts', { select: '*' })).map(function (c) { return contractFromRow(c, byId); });
    var sponsors = (await pg('GET', 'Spo', { select: '*' })).map(sponsorFromRow);
    var allUsers = await pg('GET', 'Users', { select: 'username,role,driver_name,driver_id,tp_id,series' });
    // Resolve each account's series so the reset-password tool can group
    // drivers by series (driver series comes from their team, not the user row).
    var seriesByDriverId = {}, seriesByName = {};
    drivers.forEach(function (d) {
      var t = teamById(byId, d.team_id);
      var s = t ? str(t.series) : '';
      if (d.driver_id != null) seriesByDriverId[num(d.driver_id)] = s;
      if (d.full_name) seriesByName[normName(str(d.full_name))] = s;
    });
    var tpNameById = {};
    tps.forEach(function (t) { if (t.tp_id != null) tpNameById[num(t.tp_id)] = str(t.name); });
    var accounts = allUsers.map(function (u) {
      var r = str(u.role).toLowerCase();
      var dn = str(u.driver_name);
      var s = str(u.series);
      if (r === 'driver') s = seriesByDriverId[num(u.driver_id)] || seriesByName[normName(dn)] || s;
      var name = dn;
      if (r === 'tp') name = tpNameById[num(u.tp_id)] || dn || str(u.username);
      return {
        username: str(u.username),
        role: r,
        name: name,
        driver: dn,
        tpId: u.tp_id != null ? num(u.tp_id) : null,
        series: s
      };
    }).filter(function (a) { return a.username; });
    var blocklist = await pg('GET', 'Mail Blocklist', { select: '*' });
    var blockedMap = {};
    blocklist.forEach(function (b) {
      var k = str(b.blocked_by_username); if (!k) return;
      (blockedMap[k] = blockedMap[k] || []).push(str(b.blocked_username));
    });
    return {
      ok: true, role: 'admin', username: str(user.username), token: token,
      drivers: drivers.map(function (d) { return driverFromRow(d, byId, hasSet, true); }),
      teams: teams.map(teamFromRow),
      ratingSeries: ratingSeries,
      usernames: accounts.map(function (a) { return a.username; }),
      accounts: accounts,
      month: state.month, year: state.year,
      featureFlags: featureFlags,
      sponsors: sponsors, contracts: contracts,
      teamPrincipals: tps.map(function (t) { return tpFromRow(t, byId, tpSet); }),
      offers: offers, mail: mail, blockedMap: blockedMap, importantSenders: importantSenders,
      scouting: await scoutingFor('')
    };
  }

  if (role === 'driver') {
    // Discord/login accounts carry a stable driver_id. Prefer that link over
    // the editable display name so a typo or later name change cannot orphan login.
    var all = user.driver_id != null
      ? await pg('GET', 'Drivers', { driver_id: 'eq.' + user.driver_id })
      : await pg('GET', 'Drivers', { full_name: 'eq.' + user.driver_name });
    if (!all.length) return { ok: false, error: 'driver_record_missing' };
    var d = all[0];
    var identity = str(d.full_name);
    var contractRows = await pg('GET', 'Contracts', { driver_name: 'eq.' + identity });
    var contracts = contractRows.map(function (c) { return contractFromRow(c, byId); });
    var chatRooms = [];
    var addRoom = function (key) { if (key && chatRooms.indexOf(key) === -1) chatRooms.push(key); };
    addRoom((teamById(byId, d.team_id) || {}).key);
    var currentContracts = await currentDriverContracts(contractRows, byId, state.year);
    currentContracts.forEach(function (c) {
      addRoom((teamById(byId, c.team_id) || {}).key);
      if (c.loan_from_team_id) addRoom((teamById(byId, c.loan_from_team_id) || {}).key);
    });
    var annual = currentContracts.reduce(function (sum, c) { return sum + num(c.amount); }, 0);
    var bank = 0;
    try { var df = await pg('GET', 'Driver Finances', { driver_name: 'eq.' + identity }); bank = df[0] ? num(df[0].amount) : 0; } catch (e) {}
    var rules = await listAutoDeny();
    var offers = applyAutoDeny((await listOffers()).filter(function (o) { return o.target === identity; }), rules);
    var mail = (await pg('GET', 'Mail', { select: '*' })).map(mailFromRow)
      .filter(function (m) { return m.to === identity || m.to === username || m.from === identity; });
    var gtTeams = await gtOwnedTeamsFor(identity);
    return {
      ok: true, role: 'driver', username: str(user.username), token: token,
      driver: driverFromRow(d, byId, {}, false),
      driverPerk: str(d.driver_perk) || '',
      featureFlags: featureFlags,
      bank: bank, salary: salaryFor(annual, state.month),
      month: state.month, year: state.year,
      gtTeams: gtTeams,
      allDrivers: (await pg('GET', 'Drivers', { select: 'full_name' })).map(function (d) { return str(d.full_name); }),
      teamPrincipals: (await pg('GET', 'Team Principals', { select: '*' })).map(function (t) { var o = tpFromRow(t, byId, {}); o.salary = null; return o; }),
      blocked: await ownBlocked(identity),
      autoDeny: rules.filter(function (r) { return r.name === identity; })[0] || null,
      chatRooms: chatRooms,
      importantSenders: importantSenders,
      contracts: contracts.filter(function (c) { return c.driver === identity; }), offers: offers, mail: mail,
      terminations: await listContractTerminations({ role: 'driver', driverName: identity })
    };
  }

  if (role === 'tp') {
    var tps = await pg('GET', 'Team Principals', { tp_id: 'eq.' + user.tp_id });
    if (!tps.length) return { ok: false, error: 'tp_record_missing' };
    var tp = tps[0];
    var teamsList = [];
    var teamKeys = [];
    var teamIds = [];
    var tpAnnual = 0;
    var tpContracts = [];
    tps.forEach(function (tr) {
      var team = teamById(byId, tr.team_id);
      var tkey = team ? team.key : '';
      var tsid = team ? team.series : '';
      // A Team Principals row whose team no longer resolves (e.g. the DB holds
      // an unassigned row with a null/0 team_id) is not a contract. Counting
      // its salary inflates the TP's annual pay — and salaryFor() then pays
      // 1/12 of that inflated figure every month — while contributing no team.
      var tid = num(tr.team_id);
      if (tkey) tpAnnual += num(tr.salary);
      if (tid > 0 && teamIds.indexOf(tid) === -1) teamIds.push(tid);
      if (tkey && teamKeys.indexOf(tkey) === -1) {
        teamKeys.push(tkey);
        // team_id ships with the key so the client can scope anything keyed by
        // id (e.g. the money log) to the SELECTED team instead of guessing.
        teamsList.push({ key: tkey, id: num(team.id), name: str(team.team_name) || tkey, series: tsid, logo: str(team.logo) });
        tpContracts.push({ contractID: num(tr.contractID), team: tkey, series: tsid, salary: num(tr.salary) });
      }
    });
    var teamKey = teamKeys[0] || '';
    var teamKey2 = teamKeys[1] || '';
    var contracts = (await pg('GET', 'Contracts', { select: '*' }))
      .filter(function (c) { return teamIds.indexOf(num(c.team_id)) !== -1; })
      .map(function (c) { return contractFromRow(c, byId); });
    var sponsors = [];
    for (var sk = 0; sk < teamKeys.length; sk++) {
      try { sponsors = sponsors.concat((await pg('GET', 'Spo', { team_key: 'eq.' + teamKeys[sk] })).map(sponsorFromRow)); } catch (e) {}
    }
    var budget = 0;
    var teamBudgets = {};
    // NOTE: `teamBudgets` must be keyed by the SAME team list that produced
    // `teamKeys`. The Team Principals table can hold a row with a null/0
    // team_id (an unassigned contract row), which is skipped when building
    // teamKeys/teamIds — indexing this loop by position would then map the
    // wrong budget onto the wrong team. Resolve each id → key directly instead.
    for (var bk = 0; bk < teamIds.length; bk++) {
      var tb = 0;
      try { var tf = await pg('GET', 'Team Finances', { team_id: 'eq.' + teamIds[bk] }); tb = tf[0] ? num(tf[0].amount) : 0; } catch (e) {}
      var bkKey = str((teamById(byId, teamIds[bk]) || {}).key);
      if (bkKey) teamBudgets[bkKey] = tb;
      budget += tb;
    }
    var spTotal = sponsors.reduce(function (a, s) { return a + s.amount * 1000000; }, 0);
    var damageCharges = teamIds.length ? await pg('GET', 'xgt_damage_charges', {
      team_id: 'in.(' + teamIds.join(',') + ')',
      select: 'race_id,session_type,team_id,driver_name,car_name,part,damage_pct,incidents,charge_type,amount',
      order: 'race_id.desc,driver_name.asc,part.asc'
    }) : [];
    var identity = str(tp.name);
    // A team principal can also own a GT team (stored in gt3_state). Merge those
    // teams into the switcher with their GT team budget — they are not main-DB
    // Teams rows, so they stay out of teamKeys / teamIds / chatRooms.
    var gtOwnedTeams = await gtOwnedTeamsFor(identity);
    gtOwnedTeams.forEach(function (gt) {
      teamsList.push(gt);
      teamBudgets[gt.key] = num(gt.budget);
    });
    var tpBank = 0;
    try { var tpf = await pg('GET', 'TP Finances', { tp_id: 'eq.' + num(tp.tp_id) }); tpBank = tpf[0] ? num(tpf[0].amount) : 0; } catch (e) {}
    var rules = await listAutoDeny();
    var offers = applyAutoDeny((await listOffers()).filter(function (o) {
      return teamKeys.indexOf(o.team) !== -1 || teamKeys.indexOf(o.parentTeam) !== -1 || teamKeys.indexOf(o.loanTeam) !== -1;
    }), rules);
    var mail = (await pg('GET', 'Mail', { select: '*' })).map(mailFromRow)
      .filter(function (m) { return teamKeys.indexOf(m.to) !== -1 || m.to === identity || m.to === username || m.from === identity; });
    var allDrivers = (await pg('GET', 'Drivers', { select: 'full_name' })).map(function (d) { return str(d.full_name); });
    return {
      ok: true, role: 'tp', username: str(user.username), token: token,
      featureFlags: featureFlags,
      tp: { name: str(tp.name), team: teamKey, team2: teamKey2, teams: teamsList, contracts: tpContracts, nation: str(tp.nation), series: teamsList[0] ? teamsList[0].series : '', series2: teamsList[1] ? teamsList[1].series : '', salary: salaryFor(tpAnnual, state.month), bank: tpBank },
      finances: {
        budget: budget,
        teamBudgets: teamBudgets,
        damageCharges: damageCharges,
        sponsors: {
          annual: spTotal, preSeason: spTotal * 0.8, monthly: spTotal * 0.2 / 12,
          paidToDate: spTotal * 0.8 + (spTotal * 0.2 / 12) * state.month
        }
      },
      month: state.month, year: state.year,
      teamPrincipals: (await pg('GET', 'Team Principals', { select: '*' })).map(function (t) { var o = tpFromRow(t, byId, {}); o.salary = null; return o; }),
      blocked: await ownBlocked(identity),
      autoDeny: rules.filter(function (r) { return r.name === identity; })[0] || null,
      allDrivers: allDrivers,
      chatRooms: teamKeys,
      // Drivers grouped by the team that currently holds their contract, so a
      // TP who runs TWO teams does not see team B's drivers in team A's
      // "loan a driver" picker (which `sendLoanOffer` rejects with
      // driver_not_on_team). `teamDrivers` stays flat for backwards compat.
      teamDriversByTeam: (function () {
        var map = {};
        teamKeys.forEach(function (k) { map[k] = []; });
        contracts.forEach(function (c) { if (map[c.team]) map[c.team].push(c.driver); });
        return map;
      })(),
      teamDrivers: contracts.map(function (c) { return c.driver; }),
      importantSenders: importantSenders,
      scouting: await scoutingFor(username),
      contracts: contracts, sponsors: sponsors, offers: offers, mail: mail,
      terminations: await listContractTerminations({ role: 'tp', teamIds: teamIds })
    };
  }

  if (role === 'seriesrunner') {
    return {
      ok: true, role: 'seriesrunner', username: str(user.username), token: token,
      series: str(user.series),
      month: state.month, year: state.year,
      importantSenders: importantSenders
    };
  }

  return { ok: false, error: 'unknown_role' };
}

/* ── scouting (driver search window) ────────────────────────────────── */

/** Build the scouting driver list from the `Drivers` table. A driver's RACING
 *  series/team comes from race results (an F1 junior/reserve who races in F2
 *  shows as F2); XGT drivers have no races yet so fall back to their team.
 *  Staff and Race Engineers are "to be added" placeholder pages (empty).
 *  Watched targets are pinned to the top. */
async function scoutingFor(username) {
  var favRows = [], watchRows = [];
  try { favRows = await pg('GET', 'scouting_favourites', { tp_username: 'eq.' + username }); } catch (e) {}
  try { watchRows = await pg('GET', 'scouting_watchlist', { tp_username: 'eq.' + username, status: 'eq.active' }); } catch (e) {}
  var favs = {}, watch = {};
  favRows.forEach(function (f) { favs[str(f.target_type) + ':' + f.target_id] = true; });
  watchRows.forEach(function (w) { watch[str(w.target_type) + ':' + w.target_id] = true; });
  var byId = (await teamsCache()).byId;

  var driverRows = [];
  try { driverRows = await pg('GET', 'Drivers', { select: '*' }); } catch (e) {}

  // Racing series/team per driver from results (race → season → series).
  var raceRows = [];
  try { raceRows = await pg('GET', 'race_results', { select: 'driver_name,team_id,race_id' }); } catch (e) {}
  var races = [];
  try { races = await pg('GET', 'races', { select: 'race_id,season_id' }); } catch (e) {}
  var raceSeasons = [];
  try { raceSeasons = await pg('GET', 'race_seasons', { select: 'season_id,series_id' }); } catch (e) {}
  var raceToSeason = {};
  races.forEach(function (r) { raceToSeason[String(r.race_id)] = String(r.season_id); });
  var seasonToSeries = {};
  raceSeasons.forEach(function (s) { seasonToSeries[String(s.season_id)] = str(s.series_id); });
  var raceByDriver = {};
  raceRows.forEach(function (r) {
    var name = str(r.driver_name);
    var series = seasonToSeries[raceToSeason[String(r.race_id)]] || '';
    if (!series || !name) return;
    var cur = raceByDriver[name];
    if (!cur) raceByDriver[name] = { series: series, teamId: num(r.team_id) };
    else if (series === 'F1') { cur.series = 'F1'; cur.teamId = num(r.team_id); } // prefer F1 if raced in both
  });

  // Contract end per driver from the latest overlapping contract.
  var contractRows = [];
  try { contractRows = await pg('GET', 'Contracts', { select: 'driver_name,team_id,seat,till_year' }); } catch (e) {}
  var endByDriver = {};
  contractRows.forEach(function (c) {
    var t = num(c.till_year);
    var cur = endByDriver[str(c.driver_name)];
    if (cur == null || t > cur) endByDriver[str(c.driver_name)] = t;
  });

  // Every contract per driver (series + team + seat + end year) — drivers with
  // contracts in several series show all of them in the scouting window.
  var contractsByDriver = {};
  contractRows.forEach(function (c) {
    var name = str(c.driver_name);
    if (!name) return;
    var info = teamInfo(num(c.team_id));
    (contractsByDriver[name] = contractsByDriver[name] || []).push({
      series: info.series,
      team: info.team,
      seat: num(c.seat),
      ends: num(c.till_year)
    });
  });

  // Racing team/series fallback from the DRIVING seat (1-2) — a driver's
  // Drivers.team_id can be stale (e.g. points at their reserve/junior team).
  var drivingTeamByDriver = {};
  contractRows.forEach(function (c) {
    var seat = num(c.seat);
    if (seat !== 1 && seat !== 2) return;
    var name = str(c.driver_name);
    var t = num(c.till_year);
    var cur = drivingTeamByDriver[name];
    if (!cur || t >= cur.tillYear) drivingTeamByDriver[name] = { teamId: num(c.team_id), tillYear: t };
  });

  function teamInfo(tid) {
    var t = teamById(byId, tid);
    return { team: t ? (str(t.name) || str(t.key)) : '', series: t ? str(t.series) : '' };
  }

  var drivers = driverRows.map(function (d) {
    var name = str(d.full_name);
    var raced = raceByDriver[name];
    var drive = drivingTeamByDriver[name];
    var driveInfo = drive ? teamInfo(drive.teamId) : null;
    var ti = teamInfo(d.team_id);
    var series = raced ? raced.series : (driveInfo && driveInfo.series ? driveInfo.series : ti.series);
    var team = raced ? teamInfo(raced.teamId).team : (driveInfo && driveInfo.team ? driveInfo.team : ti.team);
    var key = 'driver:' + d.driver_id;
    return {
      id: num(d.driver_id),
      name: name,
      nation: str(d.nation),
      years: d.years_in_motorsport != null ? num(d.years_in_motorsport) : null,
      team: team, series: series,
      role: 'Driver', roleCode: 0,
      cost: num(d.cost_per_race), break: num(d.break_cost),
      ends: endByDriver[name] || null,
      contracts: contractsByDriver[name] || [],
      overall: num(d.ovr),
      targetType: 'driver',
      fav: !!favs[key], watch: !!watch[key]
    };
  }).filter(function (d) { return d.name; });

  function pin(list) {
    return list.slice().sort(function (a, b) {
      return (b.watch ? 1 : 0) - (a.watch ? 1 : 0) || (num(b.overall) - num(a.overall));
    });
  }
  return { drivers: pin(drivers), staff: [], engineers: [] };
}

/** TP-only: toggle a favourite (fav star) on a scouting target. */
async function scoutingFav(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  var username = str(ctx.user.username);
  var type = str(p.targetType || 'driver');
  var id = num(p.targetId);
  if (!id) return { ok: false, error: 'invalid_target' };
  var q = { tp_username: 'eq.' + username, target_type: 'eq.' + type, target_id: 'eq.' + id };
  var existing = await pg('GET', 'scouting_favourites', q);
  if (existing.length) {
    try { await pg('DELETE', 'scouting_favourites', q); } catch (e) {}
  } else {
    await pg('POST', 'scouting_favourites', null, {
      tp_username: username, target_type: type, target_id: id, target_name: str(p.targetName || '')
    });
  }
  return { ok: true, scouting: await scoutingFor(username) };
}

/** TP-only: add/remove a "driver on watch" scouting job (pinned to top). */
async function scoutingWatch(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  var username = str(ctx.user.username);
  var type = str(p.targetType || 'driver');
  var id = num(p.targetId);
  if (!id) return { ok: false, error: 'invalid_target' };
  var q = { tp_username: 'eq.' + username, target_type: 'eq.' + type, target_id: 'eq.' + id };
  var existing = await pg('GET', 'scouting_watchlist', q);
  if (p.on) {
    if (!existing.length) {
      await pg('POST', 'scouting_watchlist', null, {
        tp_username: username, target_type: type, target_id: id,
        target_name: str(p.targetName || ''), status: 'active'
      });
    } else if (str(existing[0].status) !== 'active') {
      try { await pg('PATCH', 'scouting_watchlist', q, { status: 'active' }); } catch (e) {}
    }
  } else {
    try { await pg('DELETE', 'scouting_watchlist', q); } catch (e) {}
  }
  return { ok: true, scouting: await scoutingFor(username) };
}

async function ownBlocked(identity) {
  var rows = await pg('GET', 'Mail Blocklist', { blocked_by_username: 'eq.' + identity });
  return rows.map(function (b) { return str(b.blocked_username); }).filter(Boolean);
}

/* â”€â”€ driver mutation helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function findDriver(name) {
  var rows = await pg('GET', 'Drivers', { full_name: 'eq.' + name });
  return rows[0] || null;
}
async function driverPayload(name) {
  var d = await findDriver(name);
  if (!d) return null;
  return driverFromRow(d, (await teamsCache()).byId, {}, true);
}
async function patchDriver(driverId, fields) {
  await pg('PATCH', 'Drivers', { driver_id: 'eq.' + driverId }, fields);
  return driverPayloadById(driverId);
}
async function driverPayloadById(driverId) {
  var rows = await pg('GET', 'Drivers', { driver_id: 'eq.' + driverId });
  if (!rows[0]) return null;
  return driverFromRow(rows[0], (await teamsCache()).byId, {}, true);
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   call â€” mirrors the old gateway action names so the dashboard UI needs
   no changes.
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */

var DRIVER_PERKS = {
  street_expertise: "Street Expertise", unbreakable: "Unbreakable", pay_driver: "Pay Driver",
  engineers_brain: "Engineer's Brain", one_with_the_car: "One With the Car", early_bird: "Early Bird",
  strong_finisher: "Strong Finisher", fast_starter: "Fast Starter", slow_burner: "Slow Burner",
  level_headed: "Level-Headed", momentum_driver: "Momentum Driver", versatile: "Versatile", quick_learner: "Quick Learner"
};
var SITE_FEATURE_DEFAULTS = { driver_perks: false, car_optimization: false };
async function siteFeatureFlags() {
  var flags = Object.assign({}, SITE_FEATURE_DEFAULTS);
  try {
    var rows = await pg('GET', 'site_feature_flags', { select: 'feature_key,enabled' });
    rows.forEach(function (row) {
      if (Object.prototype.hasOwnProperty.call(flags, row.feature_key)) flags[row.feature_key] = row.enabled === true;
    });
  } catch (e) { /* closed by default until the settings migration is applied */ }
  return flags;
}
async function adminSetSiteFeatureFlag(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'forbidden' };
  var key = str(p.featureKey);
  if (!Object.prototype.hasOwnProperty.call(SITE_FEATURE_DEFAULTS, key) || typeof p.enabled !== 'boolean') {
    return { ok: false, error: 'invalid_feature_flag' };
  }
  await pgUpsert('site_feature_flags', { feature_key: key, enabled: p.enabled, updated_by: str(ctx.user && ctx.user.username), updated_at: new Date().toISOString() });
  await logAdmin(ctx, 'adminSetSiteFeatureFlag | ' + key + '=' + p.enabled);
  return { ok: true, featureKey: key, enabled: p.enabled, flags: await siteFeatureFlags() };
}
function gt3ContractRole(c: any) {
  var role = String(c.contract_role || '').toLowerCase();
  if (['driving', 'reserve', 'junior', 'affiliate'].indexOf(role) !== -1) return role;
  var seat = Number(c.seat) || 99;
  if (seat <= 2) return 'driving';
  if (seat <= 5) return 'reserve';
  if (seat <= 16) return 'junior';
  return 'affiliate';
}

/* Drivers a higher-ranked TP is responsible for, including F1 juniors loaned
   into F2. GT itself is the lowest rank here, so GT-only drivers are excluded. */
async function tpGt3Drivers(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'tp' && ctx.role !== 'admin')) return { ok: false, error: 'unauthorized' };
  var teams = await pg('GET', 'Teams', { select: 'team_id,team_key,team_name,series' });
  var series = await pg('GET', 'series', { select: 'series_id,sort_order' });
  var rank: Record<string, number> = {};
  series.forEach(function (s) { rank[s.series_id] = Number(s.sort_order) || 999; });
  var gtRank = rank.GT3 || 55;
  var teamById: Record<string, any> = {};
  teams.forEach(function (t) { teamById[String(t.team_id)] = t; });
  var contracts = await pg('GET', 'Contracts', { select: 'driver_id,driver_name,team_id,loan_from_team_id,contract_role,seat' });
  var drivers = await pg('GET', 'Drivers', { select: 'driver_id,full_name,gt3_permission' });
  var byId: Record<string, any> = {};
  drivers.forEach(function (d) { byId[String(d.driver_id)] = d; });
  var allowed: any = ctx.role === 'admin' ? null : {};
  if (allowed) (ctx.teamIds || []).forEach(function (id) { allowed[String(id)] = true; });
  var rows: Record<string, any> = {};
  contracts.forEach(function (c) {
    if (c.driver_id == null) return;
    var team = teamById[String(c.team_id)];
    var parent = teamById[String(c.loan_from_team_id)];
    var teamRank = team ? (rank[team.series] || 999) : 999;
    var parentRank = parent ? (rank[parent.series] || 999) : 999;
    if (teamRank >= gtRank && parentRank >= gtRank) return;
    var owns = !allowed || allowed[String(c.team_id)] || allowed[String(c.loan_from_team_id)];
    if (!owns) return;
    var key = String(c.driver_id);
    var controlling = parentRank < teamRank ? parent : team;
    var controllingRank = Math.min(teamRank, parentRank);
    var existing = rows[key];
    if (existing && existing.rank <= controllingRank) return;
    var d = byId[key] || {};
    rows[key] = {
      rank: controllingRank,
      driverId: Number(c.driver_id),
      name: c.driver_name || d.full_name || '',
      role: gt3ContractRole(c),
      team: team ? String(team.team_key || team.team_name || '') : '',
      series: team ? String(team.series || '') : '',
      parent: parent ? String(parent.team_key || parent.team_name || '') : '',
      permission: String(d.gt3_permission || 'ask')
    };
  });
  var out = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) {
    return String(a.role).localeCompare(String(b.role)) || String(a.name).localeCompare(String(b.name));
  });
  return { ok: true, drivers: out };
}

async function setGt3Permission(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'tp' && ctx.role !== 'admin')) return { ok: false, error: 'unauthorized' };
  var permission = String(p.permission || '');
  if (['no', 'ask', 'auto', 'full'].indexOf(permission) === -1) return { ok: false, error: 'bad_permission' };
  var list: any = await tpGt3Drivers(p);
  if (!list.ok) return list;
  var driverId = Number(p.driverId);
  if (!list.drivers.some(function (d) { return Number(d.driverId) === driverId; })) {
    return { ok: false, error: 'driver_not_in_team' };
  }
  await pg('PATCH', 'Drivers', { driver_id: 'eq.' + driverId }, { gt3_permission: permission });
  await logAdmin(ctx, 'setGt3Permission | driver=' + driverId + ' | ' + permission);
  return { ok: true, permission: permission };
}

async function setDriverPerk(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'driver' || !ctx.driverId) return { ok:false, error:'forbidden' };
  if (!(await siteFeatureFlags()).driver_perks) return { ok:false, error:'perks_disabled' };
  var perk = str(p.perk);
  if (!DRIVER_PERKS[perk]) return { ok:false, error:'perk_required_or_invalid' };
  await pg('PATCH', 'Drivers', { driver_id: 'eq.' + ctx.driverId }, { driver_perk: perk });
  return { ok:true, perk:perk };
}
async function adminSetDriverPerk(p) {
  var ctx=await authCtx(p);
  if (!ctx || ctx.role!=='admin') return {ok:false,error:'forbidden'};
  var driverId=num(p.driverId), perk=str(p.perk);
  if (!driverId || !DRIVER_PERKS[perk]) return {ok:false,error:'perk_required_or_invalid'};
  var rows=await pg('GET','Drivers',{driver_id:'eq.'+driverId,select:'driver_id,full_name,driver_perk'});
  if (!rows.length) return {ok:false,error:'driver_not_found'};
  await pg('PATCH','Drivers',{driver_id:'eq.'+driverId},{driver_perk:perk});
  await logAdmin(ctx,'adminSetDriverPerk | driver='+str(rows[0].full_name)+' | '+str(rows[0].driver_perk)+' -> '+perk);
  return {ok:true,perk:perk,driverId:driverId};
}

async function recordingResults(p) {
  const raceId = Number(p.raceId);
  if (!Number.isSafeInteger(raceId) || raceId < 1) return { ok: false, error: 'invalid_race' };
  const rows = await pg('GET', 'race_recording_sessions', {
    race_id: 'eq.' + raceId, select: 'session_type,results,note,updated_at'
  });
  return { ok: true, sessions: rows };
}

async function adminImportRecording(p) {
  const ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'forbidden' };
  const raceId = Number(p.raceId), session = String(p.session || '');
  const results = p.results, damage = p.damage;
  if (!Number.isSafeInteger(raceId) || raceId < 1 ||
      !['practice','qualifying','sprint','race'].includes(session) ||
      !Array.isArray(results) || !results.length || results.length > 200 ||
      results.some(r => !r || typeof r.driver !== 'string' || !r.driver.trim() ||
        (r.bestLapSeconds != null && (!Number.isFinite(r.bestLapSeconds) || r.bestLapSeconds <= 0))) ||
      !Array.isArray(damage) || damage.length > 100000 ||
      typeof p.sourceName !== 'string' || p.sourceName.length > 250 ||
      typeof p.note !== 'string' || p.note.length > 1000) {
    return { ok: false, error: 'invalid_recording' };
  }
  await rpc('import_race_recording', {
    p_race_id: raceId, p_session: session, p_results: results, p_note: p.note,
    p_source: p.sourceName, p_damage: damage
  });
  await logAdmin(ctx, 'Imported ' + session + ' recording for race ' + raceId);
  return { ok: true, results: results.length, damage: damage.length };
}

async function call(action, payload) {
  payload = payload || {};
  try {
    switch (action) {
      case 'recordingResults': return await recordingResults(payload);
      case 'adminImportRecording': return await adminImportRecording(payload);
      case 'login': return await login(payload.username, payload.password);
      case 'session': return await session(payload);
      case 'siteFeatureFlags': return { ok: true, flags: await siteFeatureFlags() };
      case 'adminSetSiteFeatureFlag': return await adminSetSiteFeatureFlag(payload);
      case 'setDriverPerk': return await setDriverPerk(payload);
      case 'tpGt3Drivers': return await tpGt3Drivers(payload);
      case 'setGt3Permission': return await setGt3Permission(payload);
      case 'adminSetDriverPerk': return await adminSetDriverPerk(payload);
      case 'logout': return await logout(payload);

      case 'applyUpgrade': return await applyUpgrade(payload);
      case 'setAggression': return await setAggression(payload);
      case 'adminAdjustSkill': return await adminAdjustSkill(payload);
      case 'adminSetSkill': return await adminSetSkill(payload);
      case 'adminSetTargetOvr': return await adminSetTargetOvr(payload);
      case 'adminAdjustOvr': return await adminAdjustOvr(payload);
      case 'adminSetOvr': return await adminSetOvr(payload);
      case 'adminSetTeamInfo': return await adminSetTeamInfo(payload);

      case 'adminDriverPresetSupport': return await adminDriverPresetSupport(payload);
      case 'adminCreateDriver': return await adminCreateDriver(payload);
      case 'adminCreateTpLogin': return await adminCreateTpLogin(payload);
      case 'adminSetTpTeam': return await adminSetTpTeam(payload);
      case 'adminSetTeamLogo': return await adminSetTeamLogo(payload);
      case 'adminSyncNumberSheets': return await adminSyncNumberSheets(payload);
      case 'adminSetTeamBranding': return await adminSetTeamBranding(payload);
      case 'adminSetLineupSettings': return await adminSetLineupSettings(payload);
      case 'adminSetLineupSeasonLabel': return await adminSetLineupSeasonLabel(payload);
      case 'adminSetDriverSeat': return await adminSetDriverSeat(payload);
      case 'adminSetDriverNumber': return await adminSetDriverNumber(payload);
      case 'adminMoveDefaults': return await adminMoveDefaults(payload);
      case 'adminCreateLogin': return await adminCreateLogin(payload);
      case 'adminCreateSeriesRunner': return await adminCreateSeriesRunner(payload);
      case 'adminResetPassword': return await adminResetPassword(payload);
      case 'changeCredentials': return await changeCredentials(payload);

      case 'advanceMonth': return await advanceMonth(payload);
      case 'adminSetDate': return await adminSetDate(payload);
      case 'adminNextRace': return await adminNextRace(payload);
      case 'adminCalendar': return await adminCalendar(payload);
      case 'adminShiftDate': return await adminShiftDate(payload);
      case 'adminAddRace': return await adminAddRace(payload);
      case 'adminRemoveRace': return await adminRemoveRace(payload);
      case 'adminImportRaceResults': return await adminImportRaceResults(payload);
      case 'adminImportLeague': return await adminImportLeague(payload);
      case 'adminGetRaces': return await adminGetRaces(payload);
      case 'adminUpdateRace': return await adminUpdateRace(payload);
      case 'adminGetSeriesPoints': return await adminGetSeriesPoints(payload);
      case 'adminSetSeriesPoints': return await adminSetSeriesPoints(payload);
      case 'adminGetSeriesBonuses': return await adminGetSeriesBonuses(payload);
      case 'adminSetSeriesBonuses': return await adminSetSeriesBonuses(payload);
      case 'adminRacePenalties': return await adminRacePenalties(payload);
      case 'adminRebuildCache': return await adminRebuildCache(payload);
      case 'seasonClockGet': return await seasonClockGet(payload);
      case 'seasonClockSet': return await seasonClockSet(payload);
      case 'moneyLog': return await moneyLog(payload);

      case 'contractMinPay': return await contractMinPay(payload);
      case 'driverMinPays': return await driverMinPays(payload);
      case 'sendContractOffer': return await sendContractOffer(payload);
      case 'radioRoster': return await radioRoster(payload);
      case 'radioPrepare': return await radioPrepare(payload);
      case 'sendDriverOffer': return await sendDriverOffer(payload);
      case 'contractExitQuote': return await contractExitQuote(payload);
      case 'contractExit': return await contractExit(payload);
      case 'sendLoanOffer': return await sendLoanOffer(payload);
      case 'respondLoanTeam': return await respondLoanTeam(payload);
      case 'sendPayForSeat': return await sendPayForSeat(payload);
      case 'sendContractChange': return await sendContractChange(payload);
      case 'respondContractOffer': return await respondContractOffer(payload);
      case 'respondCounter': return await respondCounter(payload);
      case 'adminResolveOffer': return await adminResolveOffer(payload);
      case 'parentOffer': return await respondParentOffer(payload);
      case 'adminLoanDriver': return await adminLoanDriver(payload);

      case 'sendMail': return await sendMail(payload);
      case 'deleteMail': return await deleteMail(payload);
      case 'markMailRead': return await markMailRead(payload);
      case 'blockUser': return await blockUser(payload);
      case 'unblockUser': return await unblockUser(payload);
      case 'setImportantSender': return await setImportantSender(payload);

      case 'saveAutoDeny': return await saveAutoDeny(payload);
      case 'assignSponsor': return await assignSponsor(payload);

      case 'pollMail': return await pollMail(payload);
      case 'chatPoll': return await chatPoll(payload);
      case 'chatSend': return await chatSend(payload);

      case 'partsCatalog': return await partsCatalog(payload);
      case 'partsDesignModel': return await partsDesignModel(payload);
      case 'partsCommit': return await partsCommit(payload);
      case 'partsUpdate': return await partsUpdate(payload);
      case 'partsSetFocus': return await partsSetFocus(payload);
      case 'partsSetNote': return await partsSetNote(payload);
      case 'partsIntroduce': return await partsIntroduce(payload);
      case 'partsRunTrack': return await partsRunTrack(payload);
      case 'partsResearchStart': return await partsResearchStart(payload);
      case 'partsResearchContinue': return await partsResearchContinue(payload);
      case 'partsManufacture': return await partsManufacture(payload);
      case 'partsBuildContinue': return await partsBuildContinue(payload);
      case 'partsCancelOrder': return await partsCancelOrder(payload);
      case 'partsAllocationView': return await partsAllocationView(payload);
      case 'partsAllocate': return await partsAllocate(payload);

      case 'scoutingFav': return await scoutingFav(payload);
      case 'scoutingWatch': return await scoutingWatch(payload);

      default: return { ok: false, error: 'unknown_action' };
    }
  } catch (e) {
    console.error('btg api error', e && e.message, e);
    if (e && e.httpStatus) return { ok: false, error: 'db_error' };
    throw e;
  }
}

/* â”€â”€ auth context for mutations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

/* ── session tokens (revocable, replaces password-as-session) ────────── */
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function newSessionToken() {
  var bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  var hex = '';
  for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return hex;
}

async function createSession(username) {
  var token = newSessionToken();
  var now = new Date();
  var exp = new Date(now.getTime() + SESSION_TTL_MS);
  await pg('POST', 'btg_sessions', null, {
    token: token, username: str(username),
    created_at: now.toISOString(), expires_at: exp.toISOString(), revoked: false
  });
  return token;
}

async function sessionUser(token) {
  if (!token) return null;
  var rows = await pg('GET', 'btg_sessions', { token: 'eq.' + token, select: '*' });
  if (!rows[0] || !!rows[0].revoked) return null;
  if (rows[0].expires_at && new Date(rows[0].expires_at).getTime() < Date.now()) return null;
  var users = await pg('GET', 'Users', { username: 'eq.' + str(rows[0].username), select: '*' });
  return users[0] || null;
}

async function revokeSession(token) {
  if (!token) return;
  try { await pg('PATCH', 'btg_sessions', { token: 'eq.' + token }, { revoked: true }); } catch (e) {}
}

async function authCtx(p) {
  var username = str(p && p.username), password = str(p && p.password), token = str(p && p.token);
  var u;
  if (token) {
    u = await sessionUser(token);
    if (!u) return null;
  } else {
    if (!username || !password) return null;
    var users = await rpc('login_user', { p_username: username, p_password: password });
    if (!users.length) return null;
    u = users[0];
  }
  var role = str(u.role).toLowerCase();
  var identity = role === 'driver' ? str(u.driver_name) : 'BTG Officials';
  var ctx = { user: u, role: role, identity: identity };
  if (role === 'driver') {
    var dr = u.driver_id != null
      ? await pg('GET', 'Drivers', { driver_id: 'eq.' + u.driver_id })
      : await pg('GET', 'Drivers', { full_name: 'eq.' + str(u.driver_name) });
    ctx.driverName = dr[0] ? str(dr[0].full_name) : str(u.driver_name);
    ctx.identity = ctx.driverName;
    ctx.driverId = dr[0] ? num(dr[0].driver_id) : null;
    // Auto-fix missing driver_id in Users table
    if (dr[0] && (!u.driver_id || u.driver_id !== dr[0].driver_id)) {
      await pg('PATCH', 'Users', { user_id: 'eq.' + num(u.user_id) }, { driver_id: num(dr[0].driver_id) });
    }
    var dById = (await teamsCache()).byId;
    ctx.teamKey = dr[0] ? (teamById(dById, dr[0].team_id) || {}).key || '' : '';
    var dkeys = ctx.teamKey ? [ctx.teamKey] : [];
    try {
      var dContracts = await pg('GET', 'Contracts', { driver_name: 'eq.' + ctx.driverName });
      var activeContracts = await currentDriverContracts(dContracts, dById, (await appState()).year);
      activeContracts.forEach(function (c) {
        var k = (teamById(dById, c.team_id) || {}).key;
        if (k && dkeys.indexOf(k) === -1) dkeys.push(k);
        if (c.loan_from_team_id) {
          var pk = (teamById(dById, c.loan_from_team_id) || {}).key;
          if (pk && dkeys.indexOf(pk) === -1) dkeys.push(pk);
        }
      });
    } catch (e) {}
    ctx.teamKeys = dkeys;
  } else if (role === 'tp') {
    var tps = await pg('GET', 'Team Principals', { tp_id: 'eq.' + u.tp_id });
    ctx.tp = tps[0] || null;
    if (!ctx.tp) return null; // a TP user without a valid TP record can't act
    ctx.identity = str(ctx.tp.name);
    var tpById = (await teamsCache()).byId;
    ctx.teamKeys = [];
    ctx.teamIds = [];
    tps.forEach(function (tr) {
      var tk = (teamById(tpById, tr.team_id) || {}).key || '';
      if (tk && ctx.teamKeys.indexOf(tk) === -1) ctx.teamKeys.push(tk);
      var tid = num(tr.team_id);
      if (tid > 0 && ctx.teamIds.indexOf(tid) === -1) ctx.teamIds.push(tid);
    });
    ctx.teamId = ctx.teamIds[0] || null;
    ctx.teamKey = ctx.teamKeys[0] || '';
    ctx.teamKey2 = ctx.teamKeys[1] || '';
  } else if (role === 'seriesrunner') {
    ctx.series = str(u.series);
    if (!ctx.series) return null; // a runner without a series can't act
    ctx.identity = 'SeriesRunner';
  }
  return ctx;
}

/* â”€â”€ driver/admin actions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function applyUpgrade(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'driver' && ctx.role !== 'admin')) return { ok: false, error: 'unauthorized' };
  var name = ctx.role === 'driver' ? ctx.driverName : p.driver;
  var d = await findDriver(name);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var fields = {};
  for (var i = 0; i < SKILL_KEYS.length; i++) {
    var k = SKILL_KEYS[i];
    var delta = num((p.deltas || {})[k]);
    if (delta < 0) return { ok: false, error: 'negative_delta_not_allowed' };
    if (delta > 0) {
      var cur = num(d[k]);
      if (cur + delta > 99) return { ok: false, error: 'exceeds_max', attribute: k, max: 99, current: cur };
      fields[k] = cur + delta;
    }
  }
  if (!Object.keys(fields).length) return { ok: false, error: 'no_change' };
  // compute post-upgrade weighted OVR (skills incl. adaptability)
  var test = {};
  SKILL_KEYS.forEach(function (k) { test[k] = fields[k] != null ? fields[k] : num(d[k]); });
  var would = weightedOvr(test);
  if (would > num(d.target_ovr) + 0.05) return { ok: false, error: 'exceeds_target_ovr', targetOvr: num(d.target_ovr), wouldBe: would };
  fields.ovr = would;
  var out = await patchDriver(d.driver_id, fields);
  return { ok: true, driver: out };
}

async function setAggression(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'driver' && ctx.role !== 'admin')) return { ok: false, error: 'unauthorized' };
  var name = ctx.role === 'driver' ? ctx.driverName : p.driver;
  if (ctx.role === 'driver' && ctx.driverName !== p.driver) return { ok: false, error: 'forbidden' };
  var d = await findDriver(name);
  if (!d) return { ok: false, error: 'driver_not_found' };
  if (d.aggression != null && d.aggression !== '') return { ok: false, error: 'already_set' };
  var v = num(p.value);
  if (v < 0 || v > 100) return { ok: false, error: 'invalid_value' };
  var out = await patchDriver(d.driver_id, { aggression: v });
  return { ok: true, aggression: v, driver: out };
}

async function adminAdjustSkill(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (SKILL_KEYS.indexOf(p.attrKey) === -1) return { ok: false, error: 'invalid_attribute' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var val = num(d[p.attrKey]) + num(p.delta);
  if (val < 0) return { ok: false, error: 'below_zero' };
  if (val > 99) return { ok: false, error: 'exceeds_max' };
  var fields = {}; fields[p.attrKey] = val;
  if (p.attrKey !== 'adaptability') { var test = {}; SKILL_KEYS.forEach(function (k) { test[k] = k === p.attrKey ? val : num(d[k]); }); fields.ovr = weightedOvr(test); }
  var out = await patchDriver(d.driver_id, fields);
  await logAdmin(ctx, 'adminAdjustSkill | driver=' + p.driver + ' | ' + p.attrKey + ': ' + num(d[p.attrKey]) + ' -> ' + val + (p.attrKey !== 'adaptability' ? ' | ovr: ' + num(d.ovr) + ' -> ' + fields.ovr : ''));
  return { ok: true, driver: out };
}

async function adminSetSkill(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (SKILL_KEYS.indexOf(p.attrKey) === -1) return { ok: false, error: 'invalid_attribute' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var v = Math.max(0, Math.min(99, Math.round(num(p.value))));
  var fields = {}; fields[p.attrKey] = v;
  var test = {}; SKILL_KEYS.forEach(function (k) { test[k] = k === p.attrKey ? v : num(d[k]); });
  fields.ovr = weightedOvr(test);
  var out = await patchDriver(d.driver_id, fields);
  await logAdmin(ctx, 'adminSetSkill | driver=' + p.driver + ' | ' + p.attrKey + ': ' + num(d[p.attrKey]) + ' -> ' + v + ' | ovr: ' + num(d.ovr) + ' -> ' + fields.ovr);
  return { ok: true, driver: out };
}

async function adminSetTargetOvr(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var v = num(p.value);
  if (v < 0 || v > 99) return { ok: false, error: 'invalid_value' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var out = await patchDriver(d.driver_id, { target_ovr: v });
  await logAdmin(ctx, 'adminSetTargetOvr | driver=' + p.driver + ' | target_ovr: ' + num(d.target_ovr) + ' -> ' + v);
  return { ok: true, driver: out };
}

async function adminAdjustOvr(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var v = Math.max(0, Math.min(99, num(d.ovr) + num(p.delta)));
  var out = await patchDriver(d.driver_id, { ovr: v });
  await logAdmin(ctx, 'adminAdjustOvr | driver=' + p.driver + ' | ovr: ' + num(d.ovr) + ' -> ' + v);
  return { ok: true, driver: out };
}

async function adminSetOvr(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var v = Math.max(0, Math.min(99, Math.round(num(p.value))));
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  // Scale all 9 skills proportionally so their weighted average equals v.
  var curWeighted = weightedOvr(d);
  var fields = {};
  if (curWeighted === 0) {
    SKILL_KEYS.forEach(function (k) { fields[k] = Math.round(v); });
  } else {
    var ratio = v / curWeighted;
    SKILL_KEYS.forEach(function (k) {
      fields[k] = Math.max(0, Math.min(99, Math.round(num(d[k]) * ratio)));
    });
  }
  fields.ovr = v;
  var out = await patchDriver(d.driver_id, fields);
  await logAdmin(ctx, 'adminSetOvr | driver=' + p.driver + ' | ovr: ' + num(d.ovr) + ' -> ' + v + ' | new: ' + JSON.stringify(fields));
  return { ok: true, driver: out };
}

async function adminSetTeamInfo(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var byKey = (await teamsCache()).byKey;
  var fields = {};
  if (p.team != null && p.team !== '') { var t = teamByKey(byKey, p.team); fields.team_id = t ? t.id : null; }
  if (p.affiliation !== undefined && p.affiliation !== null) fields.affiliation = p.affiliation;
  var out = await patchDriver(d.driver_id, fields);
  await logAdmin(ctx, 'adminSetTeamInfo | driver=' + p.driver + ' | team_id: ' + d.team_id + ' -> ' + (fields.team_id != null ? fields.team_id : d.team_id) + ' | affiliation: ' + str(d.affiliation) + ' -> ' + (fields.affiliation !== undefined && fields.affiliation !== null ? fields.affiliation : str(d.affiliation)));
  return { ok: true, driver: out };
}

/* â”€â”€ admin create / credentials â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function adminDriverPresetSupport(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  return { ok: true, presets: ['standard', 'junior', 'experienced'] };
}

async function adminCreateDriver(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.driverName) return { ok: false, error: 'missing_driver_name' };
  var dup = await pg('GET', 'Drivers', { full_name: 'eq.' + p.driverName });
  if (dup.length) return { ok: false, error: 'driver_already_exists' };
  var currentDrivers = await pg('GET', 'Drivers', { select: '*' });
  var currentTeams = await pg('GET', 'Teams', { select: '*' });
  var currentSeries = await pg('GET', 'series', { select: 'series_id,name,tier' });
  var profiles = driverStartingRatingOptions(currentDrivers, currentTeams, currentSeries);
  var profile = profiles.filter(function (x) { return x.seriesId === str(p.seriesId); })[0];
  if (!profile) return { ok: false, error: 'invalid_starting_series' };
  var offset = Math.round(num(p.ovrOffset));
  if (Math.abs(offset) > profile.maxOffset) return { ok: false, error: 'invalid_ovr_offset', maxOffset: profile.maxOffset };
  var starting = {};
  SKILL_KEYS.forEach(function (k) { starting[k] = Math.max(0, Math.min(99, Math.round(num(profile.attributes[k]) + offset))); });
  var startingOvr = weightedOvr(starting);
  var targetOvr = Math.max(0, Math.min(99, Math.round(profile.baselineTargetOvr + offset)));
  var fields = { full_name: p.driverName, nation: p.nation || '' };
  SKILL_KEYS.forEach(function (k) { fields[k] = starting[k]; });
  fields.ovr = startingOvr; fields.target_ovr = targetOvr;
  var rows = await pg('POST', 'Drivers', null, fields);
  // seed driver finances (2M starting capital)
  try { await pg('POST', 'Driver Finances', null, { driver_name: p.driverName, amount: 2000000 }); } catch (e) {}
  var d = rows[0] ? rows[0] : (await findDriver(p.driverName));
  await logAdmin(ctx, 'adminCreateDriver | created ' + p.driverName + ' | nation=' + (p.nation || '') + ' | series=' + profile.seriesId + ' tier=' + profile.tier + ' offset=' + offset + ' | ovr=' + startingOvr + ' target=' + targetOvr);
  return { ok: true, startingSeries: profile.seriesId, startingOvr: startingOvr, targetOvr: targetOvr, driver: driverFromRow(d, (await teamsCache()).byId, {}, true) };
}

async function adminSetDriverNumber(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.driver) return { ok: false, error: 'missing_driver' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var n = Number(p.number);
  if (!(n >= 1 && n <= 999)) return { ok: false, error: 'invalid_number' };
  await pg('PATCH', 'Drivers', { driver_id: 'eq.' + num(d.driver_id) }, { driver_number: n });
  await logAdmin(ctx, 'adminSetDriverNumber | ' + str(d.full_name) + ' -> #' + n);
  return { ok: true, driver: str(d.full_name), number: n };
}

async function adminCreateTpLogin(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.tpName) return { ok: false, error: 'missing_fields' };
  var dupTp = await pg('GET', 'Team Principals', { name: 'eq.' + p.tpName });
  if (dupTp.length) return { ok: false, error: 'tp_already_exists' };
  var sal = num(p.salary);
  if (!(sal > 0)) sal = 1500000;
  var allTps = await pg('GET', 'Team Principals', { select: '*' });
  var nextCID = allTps.reduce(function (m, t) { return Math.max(m, num(t.contractID)); }, 0) + 1;
  var tpRows = await pg('POST', 'Team Principals', null, { name: p.tpName, nation: p.nation || '', salary: sal, contractID: nextCID });
  var newTp = tpRows[0] || {};
  // seed TP personal wallet (2M starting capital)
  try { await pg('POST', 'TP Finances', null, { tp_id: num(newTp.tp_id), tp_name: p.tpName, amount: 2000000 }); } catch (e) {}
  await logAdmin(ctx, 'adminCreateTpLogin | created ' + p.tpName + ' | nation=' + (p.nation || '') + ' | salary=' + sal);
  return { ok: true };
}

async function adminSetTpTeam(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.tpName) return { ok: false, error: 'missing_fields' };
  var tps = await pg('GET', 'Team Principals', { name: 'eq.' + p.tpName });
  if (!tps.length) return { ok: false, error: 'tp_not_found' };
  var byKey = (await teamsCache()).byKey;
  var team = p.teamKey ? teamByKey(byKey, p.teamKey) : null;
  var team2 = p.teamKey2 ? teamByKey(byKey, p.teamKey2) : null;
  // Same team picked in both slots collapses to a single team.
  if (team && team2 && String(team.id) === String(team2.id)) team2 = null;
  var desired = [];
  if (team) desired.push(num(team.id));
  if (team2) desired.push(num(team2.id));

  // Claim teams from OTHER principals first: a team never has two principals.
  var allTps = await pg('GET', 'Team Principals', { select: '*' });
  var tpKey = String(tps[0].tp_id);
  for (var i = 0; i < allTps.length; i++) {
    var other = allTps[i];
    if (String(other.tp_id) === tpKey) continue;
    if (desired.indexOf(num(other.team_id)) !== -1) {
      await pg('PATCH', 'Team Principals', { contractID: 'eq.' + other.contractID }, { team_id: null });
    }
  }

  // This TP has one contract row per team. Clear rows whose team was removed.
  for (var j = 0; j < tps.length; j++) {
    var row = tps[j];
    var rid = num(row.team_id);
    if (rid > 0 && desired.indexOf(rid) === -1) {
      await pg('PATCH', 'Team Principals', { contractID: 'eq.' + row.contractID }, { team_id: null });
    }
  }

  // Ensure one row exists per assigned team (reuse a free row, else insert).
  var fresh = await pg('GET', 'Team Principals', { name: 'eq.' + p.tpName });
  var haveIds = fresh.map(function (t) { return num(t.team_id); });
  var freeRows = fresh.filter(function (t) { return num(t.team_id) <= 0; });
  var base = tps[0];
  var nextCID = allTps.reduce(function (m, t) { return Math.max(m, num(t.contractID)); }, 0) + 1;
  var free = 0;
  for (var d = 0; d < desired.length; d++) {
    var want = desired[d];
    if (haveIds.indexOf(want) !== -1) continue;
    if (freeRows[free]) {
      await pg('PATCH', 'Team Principals', { contractID: 'eq.' + freeRows[free].contractID }, { team_id: want });
      free++;
    } else {
      await pg('POST', 'Team Principals', null, {
        name: str(base.name), nation: str(base.nation),
        salary: num(base.salary) > 0 ? num(base.salary) : 1500000,
        tp_id: num(base.tp_id), team_id: want, contractID: nextCID
      });
      nextCID++;
    }
  }

  // Contract history: TPs may swap teams â€” log each assigned team.
  await clearCurrentHistory('tp', str(base.name));
  for (var hi = 0; hi < desired.length; hi++) {
    var hTeam = teamById((await teamsCache()).byId, desired[hi]);
    await logContractHistory({
      entityType: 'tp', entityName: str(base.name),
      series: hTeam ? hTeam.series : '', teamId: desired[hi], teamKey: hTeam ? hTeam.key : '',
      role: 'Team Principal', salary: num(base.salary) > 0 ? num(base.salary) : 1500000,
      event: 'transfer', isCurrent: true
    });
  }
  await logAdmin(ctx, 'adminSetTpTeam | tp=' + p.tpName + ' | team=' + (team ? team.key : 'â€”') + ' | team2=' + (team2 ? team2.key : 'â€”'));
  return { ok: true, team: team ? team.key : '', team2: team2 ? team2.key : '' };
}

const LINEUP_NUMBER_STYLES = {
  "2024": [
    "AlfaRomeo_Alt",
    "AlphaTauri",
    "Alpine_Alt",
    "AstonMartin",
    "Ferrari",
    "Haas_Alt",
    "McLaren",
    "Mercedes",
    "RedBull",
    "Williams"
  ],
  "2025": [
    "Ferrari",
    "Haas",
    "McLaren"
  ],
  "2026": [
    "AlfaRomeo",
    "AlphaTauri_Alt",
    "Alpine_Alt",
    "AstonMartin",
    "Ferrari",
    "Haas",
    "McLaren",
    "Mercedes",
    "MyTeam",
    "RedBull",
    "Williams"
  ],
  "Modded/Ford": [
    "RedBull"
  ],
  "Modded/Gucci": [
    "Alpine"
  ],
  "Modded/Hitech": [
    "Alpine_Alt"
  ],
  "Modded/Lamborghini": [
    "MyTeam"
  ],
  "Modded/Lotus": [
    "MyTeams",
    "MyTeam22"
  ],
  "Modded/Maserati": [
    "AlphaTauri"
  ],
  "Modded/Peugeot": [
    "MyTeam"
  ],
  "Modded/Porsche": [
    "AlphaTauri"
  ],
  "Modded/Renault": [
    "Alpine",
    "Alpine_Alt"
  ]
};
async function validNumberStyle(value) {
  if (['auto','plain','hidden'].indexOf(value) !== -1) return true;
  var pair = str(value).split(':');
  if(pair.length === 2 && (LINEUP_NUMBER_STYLES[pair[0]] || []).indexOf(pair[1]) !== -1)return true;
  if(typeof value!=='string'||value.length>180||!/^[\w /.-]+:[\w .-]+$/.test(value)||value.includes('..'))return false;
  return (await pg('GET','number_sheet_catalog',{select:'id',id:'eq.'+value,kind:'eq.discovered',limit:'1'})).length===1;
}
/* Teams that live in their own module (currently the GT engine) still have to
   appear in the shared team/lineup views. Read that state and project it into
   the same rows the main DB exposes, so nothing downstream needs a special case. */
async function moduleTeams() {
  try {
    var rows = await pg('GET','gt3_state',{id:'eq.default',select:'data'});
    var db = rows && rows[0] && rows[0].data;
    if (!db || !Array.isArray(db.teams)) return null;
    var drivers = Array.isArray(db.drivers) ? db.drivers : [];
    var garages = Array.isArray(db.ownedGarages) ? db.ownedGarages : [];
    var byId = {}; drivers.forEach(function (d) { if (d && d.id) byId[d.id] = d; });
    var year = Number(String((db.meta && db.meta.currentDate) || '2024').slice(0,4)) || 2024;
    function homeFor(id) {
      // Nationality is the location of the team's biggest garage.
      var list = garages.filter(function (g) { return g && g.ownerType === 'team' && g.ownerId === id; });
      list.sort(function (a, b) {
        return (Number(b.size) || 0) - (Number(a.size) || 0)
          || (Number(b.unitPrice) || 0) - (Number(a.unitPrice) || 0);
      });
      return list[0] || null;
    }
    var teams = [], contracts = [], extraDrivers = [], lineupTeams = [];
    var seasonKey = String((db.meta && db.meta.season) || '2024');
    function seriesOfTeam(t) {
      var raw = (t.seriesBySeason && t.seriesBySeason[seasonKey]) || t.series || ['GT3'];
      var list = (Array.isArray(raw) ? raw : String(raw).split(/[+,]/))
        .map(function (x) { return String(x || '').trim().toUpperCase(); })
        .filter(function (x, i, a) { return (x === 'GT3' || x === 'TCR') && a.indexOf(x) === i; });
      return list.length ? list : ['GT3'];
    }
    db.teams.forEach(function (t) {
      if (!t || !t.id) return;
      var tid = 'gt3-' + t.id, home = homeFor(t.id);
      teams.push({
        team_id: tid, team_key: tid, team_name: String(t.name || tid), series: seriesOfTeam(t).indexOf('GT3') !== -1 ? 'GT3' : 'TCR',
        color_primary: t.colorPrimary || t.color || '#c8102e',
        color_secondary: t.colorSecondary || '#111111',
        logo: t.logo || null, number_style: 'auto', number_customization: {},
        nation: home ? String(home.countryCode || '').toUpperCase() : '',
        home_city: home ? home.city : null,
        home_country: home ? home.country : null,
        home_garage: home ? (home.name || '') : null,
        module_team_id: t.id
      });
      var teamDrivers = (t.driverIds || []).map(function (id) { return byId[id]; }).filter(Boolean).map(function (d) {
        return { id: d.id, name: d.name, nation: d.nation || '', number: d.number || null };
      });
      (t.driverIds || []).forEach(function (id, i) {
        var d = byId[id]; if (!d) return;
        contracts.push({ driver_name: d.name, team_id: tid, seat: i + 1, contract_role: 'driving', from_year: year, till_year: year });
        if (!extraDrivers.some(function (x) { return x.full_name === d.name; })) {
          extraDrivers.push({ driver_id: d.id, full_name: d.name, nation: d.nation || '', driver_number: d.number || null, team_id: null });
        }
      });
      // The GT lineup is built from the team's cars: one card per car, with the
      // team's drivers paired to them in order. A one-car team has one seat.
      var teamCars = (db.ownedCars || []).filter(function (c) {
        return c && c.ownerType === 'team' && c.ownerId === t.id;
      });
      if (seriesOfTeam(t).indexOf('GT3') !== -1) lineupTeams.push({
        id: tid, name: String(t.name || tid), series: seriesOfTeam(t),
        color_primary: t.colorPrimary || t.color || '#c8102e',
        color_secondary: t.colorSecondary || '#111111',
        logo: t.logo || null,
        nation: home ? String(home.countryCode || '').toUpperCase() : '',
        home_city: home ? home.city : null,
        home_country: home ? home.country : null,
        cars: teamCars.map(function (c) {
          var driverId = c.driverId || null;
          var d = driverId ? byId[driverId] : null;
          return {
            id: c.id, make: c.make, model: c.model, driverId: driverId,
            driver: d ? { id: d.id, name: d.name, nation: d.nation || '', number: d.number || null } : null
          };
        })
      });
    });
    var rounds = (db.races || []).slice()
      .sort(function (a, b) { return (Number(a.round) || 0) - (Number(b.round) || 0); })
      .map(function (r) { return { round: r.round, name: String(r.name || r.circuit || r.city || '') }; })
      .filter(function (r) { return r.name; });
    return { year: year, teams: teams, contracts: contracts, drivers: extraDrivers, rounds: rounds, lineupTeams: lineupTeams };
  } catch (e) { return null; }
}

async function publicBranding(withContracts) {
  var teams = await pg('GET','Teams',{select:'team_id,team_key,team_name,series,color_primary,color_secondary,logo,number_style,number_customization,nation'});
  var settings = await pg('GET','lineup_series_settings',{select:'*'});
  var out = { ok:true, teams:teams, settings:settings, capabilities:['number_customization','per_car_numbers','number_library','lineup_studio','number_years'],
    number_sheets:await pg('GET','number_sheet_catalog',{select:'id,label,url,boxes,kind',kind:'eq.discovered',order:'id',limit:'1000'}),
    series:await pg('GET','series',{select:'series_id,name,tier,color,sort_order'}),
    seasons:await pg('GET','lineup_seasons_public',{select:'series,year,season_number,display_name'}) };
  if (withContracts) {
    out.drivers = await pg('GET','Drivers',{select:'driver_id,full_name,nation,driver_number,team_id'});
    out.driver_cars = await pg('GET','Contracts',{select:'driver_name,team_id,seat,contract_role,from_year,till_year',seat:'gte.1'});
    out.app_state = await pg('GET','app_state',{select:'series,year'});
  }
  var mod = await moduleTeams();
  if (mod) {
    out.teams = out.teams.concat(mod.teams);
    if (!out.series.some(function (x) { return String(x.series_id) === 'GT3'; })) {
      out.series.push({ series_id: 'GT3', name: 'GT3', tier: 2, color: '#c8102e', sort_order: 55 });
    }
    if (!out.seasons.some(function (x) { return String(x.series) === 'GT3'; })) {
      out.seasons.push({ series: 'GT3', year: mod.year, season_number: 1, display_name: 'Season 1: ' + mod.year });
    }
    if (!out.settings.some(function (x) { return String(x.series) === 'GT3'; })) {
      out.settings.push({ series: 'GT3', layout: 'gt500', background: 'dark', accent: '#c8102e',
        title: 'DRIVER LINE-UP', season_start_year: mod.year, season_start_number: 1,
        numbered_seasons: true, number_style: 'auto', series_logo: 'logos/GT3.png',
        editor_config: {}, season_label_format: 'number_year' });
    }
    out.module = { GT3: { year: mod.year, rounds: mod.rounds, teams: mod.lineupTeams } };
    if (withContracts) {
      out.driver_cars = out.driver_cars.concat(mod.contracts);
      mod.drivers.forEach(function (d) {
        if (!out.drivers.some(function (x) { return String(x.full_name) === d.full_name; })) out.drivers.push(d);
      });
    }
  }
  return out;
}
function validDigitBoxes(boxes) {
  return boxes && typeof boxes==='object' && !Array.isArray(boxes) && Array.from({length:10},(_,i)=>String(i)).every(d=>
    Array.isArray(boxes[d]) && boxes[d].length===4 && boxes[d].every(Number.isInteger)
    && boxes[d][0]>=0 && boxes[d][1]>=0 && boxes[d][2]>0 && boxes[d][3]>0
    && boxes[d][0]+boxes[d][2]<=8192 && boxes[d][1]+boxes[d][3]<=8192);
}
async function normalizeNumberCustomization(c,allowSeats,allowYears) {
  if(!c || typeof c!=='object' || Array.isArray(c)
    || !['primary','secondary','none'].includes(c.plate || 'primary')
    || (c.hue!==undefined && (!Number.isFinite(c.hue) || Math.abs(c.hue)>180))
    || (c.ink!=null && !/^#[0-9a-f]{6}$/i.test(c.ink))
    || !Array.isArray(c.overlays||[]) || (c.overlays||[]).length>8
    || (c.overlays||[]).some(r=>!r || !/^#[0-9a-f]{6}$/i.test(r.from) || !/^#[0-9a-f]{6}$/i.test(r.to)
      || !Number.isFinite(r.tolerance) || r.tolerance<0 || r.tolerance>442
      || !Number.isFinite(r.softness) || r.softness<1 || r.softness>442))throw Error('invalid');
  var out={plate:c.plate||'primary',hue:c.hue||0,ink:c.ink||null,keepInk:c.keepInk===true,
    overlays:(c.overlays||[]).map(r=>({from:r.from,to:r.to,tolerance:r.tolerance,softness:r.softness}))};
  if(c.style!==undefined){if(!(await validNumberStyle(c.style)))throw Error('invalid style');out.style=c.style;}
  if(c.seats!==undefined){
    if(!allowSeats || !c.seats || typeof c.seats!=='object' || Array.isArray(c.seats) || Object.keys(c.seats).some(k=>!['car1','car2','reserve'].includes(k)))throw Error('invalid seats');
    out.seats={};for(var seat of Object.keys(c.seats))out.seats[seat]=await normalizeNumberCustomization(c.seats[seat],false,false);
  }
  if(c.years!==undefined){
    if(allowYears===false||!c.years||typeof c.years!=='object'||Array.isArray(c.years)||Object.keys(c.years).length>100
      ||Object.keys(c.years).some(y=>!/^\d{4}$/.test(y)||Number(y)<1900||Number(y)>2200))throw Error('invalid years');
    out.years={};for(var year of Object.keys(c.years))out.years[year]=await normalizeNumberCustomization(c.years[year],true,false);
  }
  return out;
}
async function adminSyncNumberSheets(p) {
  var ctx=await authCtx(p);if(!ctx||ctx.role!=='admin')return {ok:false,error:'unauthorized'};
  if(!Array.isArray(p.sheets)||p.sheets.length>1000||p.sheets.some(r=>!r||typeof r.id!=='string'||!/^[\w /.-]+:[\w .-]+$/.test(r.id)||r.id.length>180
    || typeof r.label!=='string'||!r.label.trim()||r.label.length>180||typeof r.url!=='string'
    || !/^driver-numbers\/[\w /.-]+\.(png|webp)$/i.test(r.url)||r.url.includes('..')||!validDigitBoxes(r.boxes)))return {ok:false,error:'invalid_number_sheets'};
  // Only local discovery IDs can be refreshed; uploaded designs live in a separate namespace.
  if(p.sheets.some(r=>/^(upload|preset):/.test(r.id)))return {ok:false,error:'reserved_number_sheet_id'};
  if(p.sheets.length)await pgUpsert('number_sheet_catalog',p.sheets.map(r=>({id:r.id,label:r.label,url:r.url,boxes:r.boxes,kind:'discovered',updated_at:new Date().toISOString()})));
  return {ok:true,count:p.sheets.length};
}
async function adminSetTeamBranding(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return {ok:false,error:'unauthorized'};
  if (!/^#[0-9a-f]{6}$/i.test(str(p.primary)) || !/^#[0-9a-f]{6}$/i.test(str(p.secondary)) || !(await validNumberStyle(p.numberStyle))) return {ok:false,error:'invalid_branding'};
  var customization;
  try { customization = await normalizeNumberCustomization(p.numberCustomization || {},true); }
  catch(e) { return {ok:false,error:'invalid_number_customization'}; }
  var rows = await pg('PATCH','Teams',{team_id:'eq.'+num(p.teamId)}, {
    color_primary:p.primary,color_secondary:p.secondary,number_style:p.numberStyle,number_customization:customization
  });
  if (!rows.length) return {ok:false,error:'team_not_found'};
  _teamsById=null; _teamsByKey=null;
  await logAdmin(ctx,'adminSetTeamBranding | team='+num(p.teamId)+' | colours='+p.primary+','+p.secondary+' | numbers='+p.numberStyle);
  return {ok:true};
}
function validLineupEditorConfig(c) {
  if(!c||typeof c!=='object'||Array.isArray(c)||JSON.stringify(c).length>100000)return false;
  var presets=['f1','f3','f2','indy','fox','indy26','fe10','fe22','fe12','sf24','sf26','mg24','mg25','mg26','customOrbit','customGrid'];
  var keys=['version','preset','layout','logo','cols','bg','customEnabled','customDesign','quickDesigns','opts','title','teamIds','hero'];
  if(Object.keys(c).some(k=>!keys.includes(k)))return false;
  if(c.preset!==undefined&&!presets.includes(c.preset))return false;
  if(c.layout!==undefined&&!['grid','orbit'].includes(c.layout))return false;
  if(c.logo!==undefined&&!['auto','below'].includes(c.logo))return false;
  if(c.bg!==undefined&&!['light','dark','grey'].includes(c.bg))return false;
  if(c.cols!==undefined&&![0,2,3,4].includes(c.cols))return false;
  if(c.hero!=null&&(typeof c.hero!=='string'||!/^[a-z0-9_][a-z0-9_ ./-]*\.(png|webp|jpg|jpeg|svg)$/i.test(c.hero)||c.hero.includes('..')))return false;
  if(c.customEnabled!==undefined&&typeof c.customEnabled!=='boolean')return false;
  var count=0;
  function safe(v,depth){
    if(++count>10000||depth>10)return false;
    if(v===null||typeof v==='boolean')return true;
    if(typeof v==='number')return Number.isFinite(v)&&Math.abs(v)<=100000;
    if(typeof v==='string')return v.length<=500&&!/[<>=`\\]|url\s*\(|javascript:|data:|https?:/i.test(v);
    if(Array.isArray(v))return v.length<=200&&v.every(x=>safe(x,depth+1));
    if(v&&typeof v==='object')return Object.keys(v).length<=200&&Object.entries(v).every(([k,x])=>!['__proto__','constructor','prototype'].includes(k)&&safe(x,depth+1));
    return false;
  }
  return safe(c,0);
}
async function adminSetLineupSettings(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return {ok:false,error:'unauthorized'};
  var c=p.settings || {};
  c.season_label_format=c.season_label_format||(c.numbered_seasons?'number_year':'year');
  c.season_start_number=1;
  if(!['year','number','number_year'].includes(c.season_label_format)||!validLineupEditorConfig(c.editor_config||{}))return {ok:false,error:'invalid_lineup_editor'};
  var series=await pg('GET','series',{select:'series_id',series_id:'eq.'+str(p.series)});
  if (!series.length || ['f1','f2','fe12'].indexOf(c.layout)===-1 || ['light','grey','dark'].indexOf(c.background)===-1
    || !/^#[0-9a-f]{6}$/i.test(str(c.accent)) || !(await validNumberStyle(c.number_style))
    || typeof c.title !== 'string' || !c.title.trim() || c.title.length>80
    || !Number.isInteger(c.season_start_year) || c.season_start_year<1900 || c.season_start_year>2200
    || !Number.isInteger(c.season_start_number) || c.season_start_number<1 || c.season_start_number>100
    || typeof c.numbered_seasons !== 'boolean'
    || !/^logos\/[\w ./-]+\.(png|webp|svg)$/i.test(str(c.series_logo)) || str(c.series_logo).includes('..')) return {ok:false,error:'invalid_lineup_settings'};
  await pgUpsert('lineup_series_settings',{series:str(p.series),layout:c.layout,background:c.background,
    accent:c.accent,title:c.title.trim(),season_start_year:c.season_start_year,
    season_start_number:c.season_start_number,numbered_seasons:c.numbered_seasons,
    number_style:c.number_style,series_logo:c.series_logo,editor_config:c.editor_config||{},season_label_format:c.season_label_format,updated_at:new Date().toISOString()});
  await logAdmin(ctx,'adminSetLineupSettings | series='+str(p.series));
  return {ok:true};
}
async function adminSetLineupSeasonLabel(p) {
  var ctx=await authCtx(p);
  if(!ctx||ctx.role!=='admin')return {ok:false,error:'unauthorized'};
  if(!Number.isInteger(p.year)||p.year<1900||p.year>2200||typeof p.name!=='string'||!p.name.trim()||p.name.length>100)return {ok:false,error:'invalid_season_name'};
  var series=await pg('GET','series',{select:'series_id',series_id:'eq.'+str(p.series)});
  if(!series.length)return {ok:false,error:'series_not_found'};
  await pgUpsert('lineup_season_labels',{series:str(p.series),year:p.year,display_name:p.name.trim()});
  await logAdmin(ctx,'adminSetLineupSeasonLabel | series='+str(p.series)+' | year='+p.year);
  return {ok:true};
}

async function adminSetTeamLogo(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.team) return { ok: false, error: 'missing_fields' };
  var byKey = (await teamsCache()).byKey;
  var team = teamByKey(byKey, p.team);
  if (!team) return { ok: false, error: 'team_not_found' };
  var logo = str(p.logo).trim();
  // A plain image filename (under logos/teams/) or a relative path under
  // logos/ (e.g. "mini/Redbull.png"); empty clears the logo.
  if (logo && !/^[\w .\/-]+\.(png|webp|svg|jpg|jpeg|gif)$/i.test(logo)) {
    return { ok: false, error: 'invalid_logo_name' };
  }
  await pg('PATCH', 'Teams', { team_id: 'eq.' + team.id }, { logo: logo || null });
  // Drop the memoized teams cache so subsequent calls see the new logo.
  _teamsById = null; _teamsByKey = null;
  await logAdmin(ctx, 'adminSetTeamLogo | team=' + team.key + ' | logo=' + (logo || '(none)'));
  return { ok: true, team: team.key, logo: logo };
}

async function adminSetDriverSeat(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.driver || !p.teamKey) return { ok: false, error: 'missing_fields' };
  var d = await findDriver(p.driver);
  if (!d) return { ok: false, error: 'driver_not_found' };
  var team = teamByKey((await teamsCache()).byKey, p.teamKey);
  if (!team) return { ok: false, error: 'team_not_found' };
  var seat = Number(p.seat);
  if (!(seat >= 1 && seat <= 30)) return { ok: false, error: 'invalid_seat' };
  var role = seat <= 2 ? 'Driving' : seat <= 5 ? 'Reserve' : seat <= 16 ? 'Junior' : 'Affiliate';
  // Contract dates/salary: explicit values win, else auto-fill from the team's
  // series (what its other drivers have).
  var defaults = await teamContractDefaults(team);
  var fromYear = p.fromYear != null && p.fromYear !== '' ? num(p.fromYear) : defaults.fromYear;
  var tillYear = p.tillYear != null && p.tillYear !== '' ? num(p.tillYear) : defaults.tillYear;
  var salary = p.salary != null && p.salary !== '' ? num(p.salary) : defaults.salary;
  // Drivers has no `driver_name` column â€” it's `full_name`.
  var dName = str(d.full_name) || str(p.driver);
  // Accented names can be stored with different Unicode normalizations across
  // tables, so compare on a normalized (de-accented, lowercased) key.
  function sameName(a, b) { return normName(a) === normName(b); }

  // 0. Drop any empty-name "ghost" contract on this team+seat (leftover junk)
  //    so the seat can never end up double-assigned.
  try {
    var seatContracts = await pg('GET', 'Contracts', { team_id: 'eq.' + team.id, seat: 'eq.' + seat, select: 'contract_id,driver_name' });
    // Awaited so the ghost rows are gone before the occupant replacement below
    // reads the same seat; fire-and-forget left a race (and hid failures).
    for (var gi = 0; gi < seatContracts.length; gi++) {
      var g = seatContracts[gi];
      if (!str(g.driver_name)) await pg('DELETE', 'Contracts', { contract_id: 'eq.' + g.contract_id });
    }
  } catch (e) {}

  // 1. Replace any current occupant of this team+seat (they become a free agent).
  var contracts = await pg('GET', 'Contracts', { team_id: 'eq.' + team.id, select: '*' });
  var occupant = contracts.filter(function (c) {
    return num(c.seat) === seat && str(c.driver_name) && !sameName(c.driver_name, dName);
  })[0] || null;
  if (occupant) {
    var occName = str(occupant.driver_name);
    await pg('PATCH', 'Contracts', { contract_id: 'eq.' + occupant.contract_id }, { team_id: null, seat: null });
    try { await patchDriver(num(occupant.driver_id), { team_id: null }); } catch (e) {}
    await clearCurrentHistory('driver', occName, team.series);
    await logContractHistory({
      entityType: 'driver', entityName: occName, series: '', teamId: null, teamKey: '',
      role: seat <= 2 ? 'Driving' : seat <= 5 ? 'Reserve' : seat <= 16 ? 'Junior' : 'Affiliate',
      event: 'expire', isCurrent: false
    });
  }

  // 2. Move the driver into the team+seat (reuse their existing contract â€” even
  //    a displaced/free one â€” so salary/history is preserved).
  var myList = [];
  try { myList = await pg('GET', 'Contracts', { driver_name: 'eq.' + dName, select: '*' }); } catch (e) {}
  if (!myList.length) {
    // Accented names may be normalized differently across tables â€” fall back to
    // a full scan compared on the normalized key.
    try {
      var allC = await pg('GET', 'Contracts', { select: '*' });
      myList = allC.filter(function (c) { return str(c.driver_name) && sameName(c.driver_name, dName); });
    } catch (e) {}
  }
  // Reuse a contract from this series only. A driver may have separate
  // contracts in other series; picking myList[0] could silently rewrite one
  // and leave a stale same-series contract paying twice.
  var allTeamsById = (await teamsCache()).byId;
  var sameSeriesContracts = myList.filter(function (c) {
    var existingTeam = teamById(allTeamsById, c.team_id);
    return existingTeam && existingTeam.series === team.series;
  });
  var cur = sameSeriesContracts.filter(function (c) {
    return num(c.team_id) === num(team.id) && num(c.seat) === seat;
  })[0] || sameSeriesContracts[0] || null;
  if (cur) {
    await pg('PATCH', 'Contracts', { contract_id: 'eq.' + cur.contract_id }, { team_id: team.id, seat: seat, amount: salary, from_year: fromYear, till_year: tillYear });
  } else {
    await pg('POST', 'Contracts', null, {
      driver_name: dName, driver_id: num(d.driver_id) || null, team_id: team.id, seat: seat,
      amount: salary, from_year: fromYear, till_year: tillYear
    });
  }
  for (var ci = 0; ci < sameSeriesContracts.length; ci++) {
    var duplicate = sameSeriesContracts[ci];
    if (cur && num(duplicate.contract_id) === num(cur.contract_id)) continue;
    await pg('DELETE', 'Contracts', { contract_id: 'eq.' + duplicate.contract_id });
  }
  try { await patchDriver(d.driver_id, { team_id: team.id }); } catch (e) {}

  // 3. History: log the driver's move to this team.
  await clearCurrentHistory('driver', dName, team.series);
  await logContractHistory({
    entityType: 'driver', entityName: dName, series: team.series, teamId: team.id, teamKey: team.key,
    role: role, salary: salary, fromYear: fromYear, tillYear: tillYear, event: 'transfer', isCurrent: true
  });
  await logAdmin(ctx, 'adminSetDriverSeat | ' + dName + ' -> ' + team.key + ' seat ' + seat + ' (displaced ' + (occupant ? str(occupant.driver_name) : 'â€”') + ')' );
  return { ok: true, team: team.key, seat: seat, displaced: occupant ? str(occupant.driver_name) : '' };
}

/** Typical contract (salary + years) for a team's series â€” used to auto-fill
 *  new moves so drivers match what the rest of their series has. */
async function teamContractDefaults(team) {
  var salary = 0, fromYear = null, tillYear = null;
  try {
    var ids = [num(team.id)];
    if (team.series) {
      var sTeams = await pg('GET', 'Teams', { series: 'eq.' + team.series, select: 'team_id' });
      sTeams.forEach(function (t) { var id = num(t.team_id); if (ids.indexOf(id) === -1) ids.push(id); });
    }
    var rows = await pg('GET', 'Contracts', { team_id: 'in.(' + ids.join(',') + ')', select: 'amount,from_year,till_year' });
    rows.forEach(function (r) {
      var a = num(r.amount);
      if (a > salary) {
        salary = a;
        if (r.from_year != null) fromYear = num(r.from_year);
        if (r.till_year != null) tillYear = num(r.till_year);
      }
    });
  } catch (e) {}
  if (fromYear == null) fromYear = 2024;
  if (tillYear == null) tillYear = 2024;
  return { fromYear: fromYear, tillYear: tillYear, salary: salary };
}

/** Admin only â€” the auto-fill contract defaults for a team (for the move tool). */
async function adminMoveDefaults(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var team = teamByKey((await teamsCache()).byKey, str(p.teamKey));
  if (!team) return { ok: false, error: 'team_not_found' };
  var d = await teamContractDefaults(team);
  return { ok: true, series: team.series, teamKey: team.key, fromYear: d.fromYear, tillYear: d.tillYear, salary: d.salary };
}

/** Normalize a name for comparisons (de-accented, lowercased, trimmed). */
function normName(s) {
  try {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  } catch (e) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
}

/** Loose key for a team reference. The DB mixes styles for the same team
 *  ("red_bull" in Teams, "Red Bull" in contract_history /
 *  driver_cars), so exact string equality makes one constructor look like two
 *  — which breaks auto-deny rules and team-scoped lookups. */
function teamLoose(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

async function adminCreateLogin(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.personName || !p.newUsername || !p.newPassword) return { ok: false, error: 'missing_fields' };
  if (str(p.newPassword).length < 6) return { ok: false, error: 'password_too_short' };
  var dup = await pg('GET', 'Users', { username: 'ilike.' + p.newUsername });
  if (dup.length) return { ok: false, error: 'username_taken' };
  var hash = await hashPassword(p.newPassword);
  var drv = await pg('GET', 'Drivers', { full_name: 'eq.' + p.personName });
  if (drv.length) {
    await pg('POST', 'Users', null, { username: p.newUsername, password_hash: hash, role: 'driver', driver_name: p.personName, driver_id: num(drv[0].driver_id) });
    await logAdmin(ctx, 'adminCreateLogin | created user=' + p.newUsername + ' role=driver for ' + p.personName);
    return { ok: true };
  }
  var tps = await pg('GET', 'Team Principals', { name: 'eq.' + p.personName });
  if (tps.length) {
    await pg('POST', 'Users', null, { username: p.newUsername, password_hash: hash, role: 'tp', tp_id: tps[0].tp_id });
    await logAdmin(ctx, 'adminCreateLogin | created user=' + p.newUsername + ' role=tp for ' + p.personName);
    return { ok: true };
  }
  return { ok: false, error: 'person_not_found' };
}

/** Admin only — create a SeriesRunner account scoped to a single series. */
async function adminCreateSeriesRunner(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.newUsername || !p.newPassword || !p.series) return { ok: false, error: 'missing_fields' };
  if (str(p.newPassword).length < 6) return { ok: false, error: 'password_too_short' };
  var series = str(p.series).toUpperCase();
  var dup = await pg('GET', 'Users', { username: 'ilike.' + p.newUsername });
  if (dup.length) return { ok: false, error: 'username_taken' };
  var hash = await hashPassword(p.newPassword);
  await pg('POST', 'Users', null, { username: p.newUsername, password_hash: hash, role: 'seriesrunner', series: series });
  await logAdmin(ctx, 'adminCreateSeriesRunner | created user=' + p.newUsername + ' series=' + series);
  return { ok: true, series: series };
}

async function hashPassword(password) {
  var rows = await rpc('hash_password', { p_password: password });
  return rows[0] ? rows[0].password_hash : null;
}

async function changeCredentials(p) {
  var ctx = await authCtx(p);
  if (!ctx || !ctx.user) return { ok: false, error: 'unauthorized' };
  var u = ctx.user;
  if (str(p.newUsername).toLowerCase() !== str(u.username).toLowerCase()) {
    var dup = await pg('GET', 'Users', { username: 'ilike.' + p.newUsername });
    if (dup.length) return { ok: false, error: 'username_taken' };
  }
  if (p.newPassword && str(p.newPassword).length < 6) return { ok: false, error: 'password_too_short' };
  var fields = { username: p.newUsername };
  if (p.newPassword) fields.password_hash = await hashPassword(p.newPassword);
  await pg('PATCH', 'Users', { user_id: 'eq.' + num(u.user_id) }, fields);
  // Old sessions keyed to the previous username are now invalid; issue a fresh one.
  var token = await createSession(str(p.newUsername));
  return { ok: true, username: p.newUsername, token: token };
}

/** Log out — revokes the session token so it can no longer be used. */
async function logout(p) {
  await revokeSession(str(p && p.token));
  return { ok: true };
}

/** Admin only â€” replaces a user's password (passwords are one-way hashes,
 *  so they can never be viewed; resetting is the recovery path). */
async function adminResetPassword(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.targetUser || !p.newPassword) return { ok: false, error: 'missing_fields' };
  if (str(p.newPassword).length < 6) return { ok: false, error: 'password_too_short' };
  var rows = await pg('GET', 'Users', { username: 'ilike.' + p.targetUser });
  if (!rows.length) return { ok: false, error: 'user_not_found' };
  var hash = await hashPassword(p.newPassword);
  await pg('PATCH', 'Users', { user_id: 'eq.' + rows[0].user_id }, { password_hash: hash });
  await logAdmin(ctx, 'adminResetPassword | user=' + p.targetUser);
  return { ok: true };
}

async function advanceMonth(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var state = await appState();
  var month = state.month + 1, year = state.year;
  if (month > 12) { month = 1; year += 1; }
  try {
    var rows = await pg('GET', 'app_state', { id: 'eq.1' });
    if (rows[0]) await pg('PATCH', 'app_state', { id: 'eq.1' }, { month: month, year: year });
    else await pg('POST', 'app_state', null, { id: 1, month: month, year: year });
  } catch (e) { /* app_state table optional */ }
  await completeExpiredBuilds();
  await completeExpiredDevs();
  await payMonthlyNow();
  await logAdmin(ctx, 'advanceMonth | month: ' + state.month + ' -> ' + month + ' | year: ' + state.year + ' -> ' + year);
  return { ok: true, month: month, year: year };
}

/** The league/reference clock row (id 1). Every other series either follows it
 *  (async = false) or runs its own date (async = true). */
async function referenceSeries() {
  try {
    var rows = await pg('GET', 'app_state', { id: 'eq.1', select: 'series' });
    if (rows[0] && str(rows[0].series)) return str(rows[0].series);
  } catch (e) { /* fall through */ }
  return 'F1';
}

/** Set a series' date. 'ALL' moves the shared league clock (the reference row
 *  plus every series that still follows it). A specific series gets its OWN
 *  date: that series becomes async and stops following the league clock — the
 *  reference series' own date IS the league clock, so it stays synced.
 *  One app_state row per series (`series` is the unique key, id is a sequence),
 *  created on demand, so a series with no row yet can be given a date too. */
async function setSeriesDate(series, dateStr) {
  var m = String(dateStr || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  var y = num(m[1]), mo = num(m[2]), d = num(m[3]);
  var ref = await referenceSeries();
  var targets = [];
  if (series === 'ALL') {
    targets.push(ref);
    try {
      var rows = await pg('GET', 'app_state', { select: 'series,async' });
      rows.forEach(function (r) { var s = str(r.series); if (s && s !== ref && r.async !== true) targets.push(s); });
    } catch (e) { /* async column may not exist yet */ }
  } else if (series === ref) {
    // Setting the reference series' date = moving the league clock itself.
    targets.push(ref);
  } else {
    targets.push(series);
  }
  for (var i = 0; i < targets.length; i++) {
    var s = targets[i];
    var body = { series: s, month: mo, year: y, day: d };
    // The league clock (ALL, or the reference series itself) stays synced;
    // any other series keeps its own clock from now on.
    body.async = (series !== 'ALL' && s !== ref);
    body.synced = !body.async;
    await pgUpsertOn('app_state', 'series', body);
  }
  return dateStr;
}

/** Date updates are the primary operation. Parts completion and payroll are
 *  follow-up work; a failure there must not make a successfully saved date
 *  look like a database failure to the admin. Keep each pass independent. */
async function runDateChangeSideEffects(context) {
  var jobs = [
    ['completeExpiredBuilds', completeExpiredBuilds],
    ['completeExpiredDevs', completeExpiredDevs],
    ['payMonthlyNow', payMonthlyNow]
  ];
  for (var i = 0; i < jobs.length; i++) {
    try { await jobs[i][1](); }
    catch (e) { console.error('date change follow-up failed: ' + context + ' / ' + jobs[i][0], e && e.message); }
  }
}

/** Role gate for series-scoped admin actions: admins can touch any series;
 *  a SeriesRunner can only touch their own. */
function canManageSeries(ctx, series) {
  if (!ctx) return false;
  if (ctx.role === 'admin') return true;
  if (ctx.role === 'seriesrunner') return str(ctx.series) === str(series);
  return false;
}

/** Resolve a race's series id (race → season → series_id). */
async function raceSeriesOf(raceId) {
  var rr = [];
  try { rr = await pg('GET', 'races', { race_id: 'eq.' + num(raceId), select: 'season_id' }); } catch (e) { return ''; }
  if (!rr.length) return '';
  var ss = [];
  try { ss = await pg('GET', 'race_seasons', { season_id: 'eq.' + num(rr[0].season_id), select: 'series_id' }); } catch (e) { return ''; }
  return ss[0] ? str(ss[0].series_id).toUpperCase() : '';
}

/** Move a series' calendar past a race once its results land: the league date
 *  becomes the DAY AFTER the race weekend (the race is over, the paddock has
 *  moved on). Forward-only: a race that's already in the past never moves the
 *  clock back. */
async function advanceSeriesToRace(series, raceDate) {
  var d = str(raceDate).slice(0, 10);
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(d)) return;
  var after = shiftDate(d, 1);          // day after the race
  var today = await partsToday(series);
  if (today && after <= today) return;  // already past — do not move
  await setSeriesDate(series, after);
  await runDateChangeSideEffects('advanceSeriesToRace ' + series);
  return after;
}

/** Shift a series' date by Â±days (synced series move together). A SeriesRunner
 *  can only shift THEIR OWN series (never the shared league clock). */
async function adminShiftDate(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var series = ctx.role === 'seriesrunner' ? ctx.series : str(p.series || 'ALL');
  if (!series) return { ok: false, error: 'forbidden' };
  var days = num(p.days);
  if (!days) return { ok: false, error: 'invalid_days' };
  var refSeries = series === 'ALL' ? 'F1' : series;
  var today = await partsToday(refSeries);
  if (!today) return { ok: false, error: 'no_date' };
  var dateStr = shiftDate(today, days);
  try { await setSeriesDate(series, dateStr); }
  catch (e) {
    console.error('adminShiftDate save failed', e && e.message);
    return { ok: false, error: 'date_save_failed', detail: e && e.message ? e.message : 'database_write_failed' };
  }
  await runDateChangeSideEffects('adminShiftDate ' + series);
  await logAdmin(ctx, 'adminShiftDate | ' + series + ' | ' + days + 'd -> ' + dateStr);
  return { ok: true, series: series, date: dateStr };
}

/** Set a series' in-game date to an exact day. A SeriesRunner can only set
 *  THEIR OWN series' date (it becomes their own clock, not the league clock). */
async function adminSetDate(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var series = ctx.role === 'seriesrunner' ? ctx.series : str(p.series || 'ALL');
  if (!series) return { ok: false, error: 'forbidden' };
  var dateStr = String(p.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || new Date(dateStr + 'T00:00:00.000Z').toISOString().slice(0, 10) !== dateStr) return { ok: false, error: 'invalid_date' };
  try { await setSeriesDate(series, dateStr); }
  catch (e) {
    console.error('adminSetDate save failed', e && e.message);
    return { ok: false, error: 'date_save_failed', detail: e && e.message ? e.message : 'database_write_failed' };
  }
  await runDateChangeSideEffects('adminSetDate ' + series);
  await logAdmin(ctx, 'adminSetDate | ' + series + ' | ' + dateStr);
  return { ok: true, series: series, date: dateStr };
}

/** Move a series' league timer to 4 days before its next race. A SeriesRunner
 *  can only step THEIR OWN series' clock. */
async function adminNextRace(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var series = ctx.role === 'seriesrunner' ? ctx.series : str(p.series || 'ALL');
  if (!series) return { ok: false, error: 'forbidden' };
  var refSeries = series === 'ALL' ? 'F1' : series;
  var today = await partsToday(refSeries);
  if (!today) return { ok: false, error: 'no_date' };
  var cal = await allCalendar();
  var next = null;
  cal.forEach(function (c) { if (!next && str(c.series) === refSeries && shiftDate(str(c.race_date), -4) > today) next = c; });
  if (!next) return { ok: false, error: 'no_more_races' };
  var dateStr = shiftDate(next.race_date, -4);
  try { await setSeriesDate(series, dateStr); }
  catch (e) {
    console.error('adminNextRace save failed', e && e.message);
    return { ok: false, error: 'date_save_failed', detail: e && e.message ? e.message : 'database_write_failed' };
  }
  await runDateChangeSideEffects('adminNextRace ' + series);
  await logAdmin(ctx, 'adminNextRace | ' + series + ' | ' + dateStr);
  return { ok: true, series: series, date: dateStr, race: next.name };
}

/** Latest season_id for a series ('F1' â†’ race_seasons.season_id). */
async function seriesSeasonId(series) {
  var rows = await pg('GET', 'race_seasons', { series_id: 'eq.' + str(series), select: 'season_id', order: 'year.desc', limit: 1 });
  return rows[0] ? num(rows[0].season_id) : null;
}

/** Admin only â€” read the auto season-clock config + calendar + progress.
 *  series='ALL' (default) returns every series' config/date + a combined
 *  calendar (each race tagged with its series); a specific series returns that
 *  series only. The mapping values never leave the server except here. */
async function seasonClockGet(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'ALL');
  var realToday = new Date().toISOString().slice(0, 10);

  var allCfg = [], tableOk = true;
  try { allCfg = await pg('GET', 'season_clock', { select: '*' }); }
  catch (e) { tableOk = false; }

  // Series list for the selector (any series with a team).
  var seriesList = [];
  try {
    var teamRows = await pg('GET', 'Teams', { select: 'series', order: 'series.asc' });
    var seen = {};
    teamRows.forEach(function (t) { var s = str(t.series); if (s && !seen[s]) { seen[s] = true; seriesList.push(s); } });
  } catch (e) {}
  try {
    var nameRows = await pg('GET', 'series_names', { select: 'series_id,display_name' });
    var names = {};
    nameRows.forEach(function (r) { names[str(r.series_id)] = str(r.display_name); });
    seriesList = seriesList.map(function (s) { return { id: s, name: names[s] || s }; });
  } catch (e) { seriesList = seriesList.map(function (s) { return { id: s, name: s }; }); }

  if (series === 'ALL') {
    var todayBySeries = {};
    for (var i = 0; i < seriesList.length; i++) todayBySeries[seriesList[i].id] = await partsToday(seriesList[i].id);
    var cal = [];
    try { cal = await allCalendar(); } catch (e) {}
    var configs = (allCfg || []).map(function (c) {
      var prog = 0, eased = 0;
      if (c.target_real && c.anchor_real) {
        var ar = new Date(str(c.anchor_real).slice(0, 10) + 'T00:00:00Z').getTime();
        var tr = new Date(str(c.target_real).slice(0, 10) + 'T00:00:00Z').getTime();
        var rt = new Date(realToday + 'T00:00:00Z').getTime();
        prog = (tr > ar) ? pClamp((rt - ar) / (tr - ar), 0, 1) : (rt >= tr ? 1 : 0);
        eased = prog * prog * (3 - 2 * prog);
      }
      return {
        series: str(c.series), enabled: c.enabled !== false,
        target_race_id: c.target_race_id != null ? num(c.target_race_id) : null,
        target_real: str(c.target_real).slice(0, 10) || null,
        target_league: str(c.target_league).slice(0, 10) || null,
        progress: { realPct: Math.round(prog * 100), leaguePct: Math.round(eased * 100) }
      };
    });
    return {
      ok: true, series: 'ALL', realToday: realToday,
      seriesList: seriesList, todayBySeries: todayBySeries,
      configs: configs, configTableMissing: !tableOk,
      calendar: cal.map(function (r) {
        return { race_id: num(r.race_id), series: str(r.series), round: num(r.round), name: str(r.name), race_date: str(r.race_date).slice(0, 10) };
      })
    };
  }

  // Specific series.
  var seasonId = await seriesSeasonId(series);
  var cal = [];
  try { cal = seasonId ? await pg('GET', 'races', { season_id: 'eq.' + seasonId, select: 'race_id,round_number,name,race_date', order: 'race_date.asc' }) : []; } catch (e) {}
  var cfg = (allCfg || []).filter(function (c) { return str(c.series) === series; });
  var today = await partsToday(series);
  var prog = 0, eased = 0, target = null;
  if (cfg.length && cfg[0].target_real && cfg[0].anchor_real) {
    var ar = new Date(str(cfg[0].anchor_real).slice(0, 10) + 'T00:00:00Z').getTime();
    var tr = new Date(str(cfg[0].target_real).slice(0, 10) + 'T00:00:00Z').getTime();
    var rt = new Date(realToday + 'T00:00:00Z').getTime();
    prog = (tr > ar) ? pClamp((rt - ar) / (tr - ar), 0, 1) : (rt >= tr ? 1 : 0);
    eased = prog * prog * (3 - 2 * prog);
    target = { race_id: cfg[0].target_race_id != null ? num(cfg[0].target_race_id) : null, real: str(cfg[0].target_real).slice(0, 10), league: str(cfg[0].target_league).slice(0, 10) };
  }
  return {
    ok: true, series: series, today: today, realToday: realToday,
    seriesList: seriesList,
    configTableMissing: !tableOk,
    config: cfg[0] ? {
      anchor_real: str(cfg[0].anchor_real).slice(0, 10) || null,
      anchor_league: str(cfg[0].anchor_league).slice(0, 10) || null,
      target_race_id: cfg[0].target_race_id != null ? num(cfg[0].target_race_id) : null,
      target_real: str(cfg[0].target_real).slice(0, 10) || null,
      target_league: str(cfg[0].target_league).slice(0, 10) || null,
      enabled: cfg[0].enabled !== false
    } : null,
    progress: { realPct: Math.round(prog * 100), leaguePct: Math.round(eased * 100) },
    target: target,
    calendar: cal.map(function (r) { return { race_id: num(r.race_id), round: num(r.round_number), name: str(r.name), race_date: str(r.race_date).slice(0, 10) }; })
  };
}

/** Admin only â€” set the REAL date for a race. The league clock then eases
 *  toward that race on a bell curve and stops at race_date âˆ’ 2. */
async function seasonClockSet(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'F1');
  var raceId = num(p.raceId);
  var realDate = String(p.realDate || '').slice(0, 10);
  if (!raceId || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(realDate)) return { ok: false, error: 'invalid_input' };

  // When the selector is 'ALL', resolve the race's own series from the DB.
  if (series === 'ALL') {
    var rr = [];
    try { rr = await pg('GET', 'races', { race_id: 'eq.' + raceId, select: 'season_id' }); } catch (e) { return { ok: false, error: 'db_error' }; }
    if (!rr.length) return { ok: false, error: 'race_not_found' };
    var ss = [];
    try { ss = await pg('GET', 'race_seasons', { season_id: 'eq.' + num(rr[0].season_id), select: 'series_id' }); } catch (e) {}
    series = ss[0] ? str(ss[0].series_id) : 'F1';
  }

  var seasonId = await seriesSeasonId(series);
  if (!seasonId) return { ok: false, error: 'no_season' };
  var races = [];
  try { races = await pg('GET', 'races', { race_id: 'eq.' + raceId, season_id: 'eq.' + seasonId, select: 'race_id,race_date' }); } catch (e) { return { ok: false, error: 'db_error' }; }
  if (!races.length) return { ok: false, error: 'race_not_found' };
  var targetLeague = shiftDate(str(races[0].race_date).slice(0, 10), -2);
  var st = await partsToday(series);
  var cfgRows = [];
  try { cfgRows = await pg('GET', 'season_clock', { series: 'eq.' + series, select: '*' }); } catch (e) { return { ok: false, error: 'clock_table_missing' }; }
  var anchorReal = cfgRows.length ? str(cfgRows[0].anchor_real).slice(0, 10) : '';
  var anchorLeague = cfgRows.length ? str(cfgRows[0].anchor_league).slice(0, 10) : '';
  if (!anchorReal || !anchorLeague) { anchorReal = new Date().toISOString().slice(0, 10); anchorLeague = st || anchorReal; }
  var nowStr = new Date().toISOString();
  var body = { series: series, anchor_real: anchorReal, anchor_league: anchorLeague, target_race_id: raceId, target_real: realDate, target_league: targetLeague, enabled: true, updated_at: nowStr };
  if (cfgRows.length) await pg('PATCH', 'season_clock', { series: 'eq.' + series }, body);
  else await pg('POST', 'season_clock', null, body);
  // Apply immediately (forward-only inside the SQL function).
  try { await rpc('advance_season_clock', {}); } catch (e) {}
  await payMonthlyNow();
  await logAdmin(ctx, 'seasonClockSet | ' + series + ' | race ' + raceId + ' real ' + realDate + ' -> league ' + targetLeague);
  return { ok: true, series: series, race_id: raceId, target_real: realDate, target_league: targetLeague };
}

/** Admin only â€” series list + per-series dates + full race calendar for the
 *  season clock UI (calendar with 3-day race weekends per series). */
async function adminCalendar(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var runnerSeries = ctx.role === 'seriesrunner' ? ctx.series : null;
  var teams = await pg('GET', 'Teams', { select: 'series', order: 'series.asc' });
  var seen = {};
  var codes = [];
  teams.forEach(function (t) {
    var s = str(t.series);
    if (runnerSeries && s !== runnerSeries) return;
    if (s && !seen[s]) { seen[s] = true; codes.push(s); }
  });
  var names = {};
  try {
    var nameRows = await pg('GET', 'series_names', { select: 'series_id,display_name' });
    nameRows.forEach(function (r) { names[str(r.series_id)] = str(r.display_name); });
  } catch (e) { /* series_names table may not exist yet */ }
  var colorMap = {};
  try {
    var sRows = await pg('GET', 'series', { select: 'series_id,color,glow_color' });
    sRows.forEach(function (s) { colorMap[str(s.series_id)] = { color: s.color, glow_color: s.glow_color }; });
  } catch (e) { /* series table may lack the color columns yet */ }
  var seriesList = codes.map(function (s) {
    var cm = colorMap[s] || {};
    return { id: s, name: names[s] || s, tier: null, color: cm.color || null, glow_color: cm.glow_color || null };
  });
  var cal = await allCalendar();
  if (runnerSeries) cal = cal.filter(function (c) { return str(c.series) === runnerSeries; });
  var states = {};
  try {
    // id asc so the league clock (id 1) is always first, then one row per
    // series (a series can have its own date).
    var stRows = await pg('GET', 'app_state', { select: 'id,series,month,year,day,async', order: 'id.asc' });
    stRows.forEach(function (r) {
      var s = str(r.series || 'F1');
      if (runnerSeries && s !== runnerSeries) return;
      var y = num(r.year) || 2024, mo = num(r.month) || 1, d = num(r.day) || 15;
      states[s] = { month: mo, year: y, day: d, date: fmtDate(y, mo, d), synced: r.async !== true, primary: num(r.id) === 1 };
    });
  } catch (e) {
    if (!runnerSeries) {
      var st0 = await pg('GET', 'app_state', { id: 'eq.1', select: 'month,year' });
      if (st0[0]) states['F1'] = { month: num(st0[0].month) || 1, year: num(st0[0].year) || 2024, day: 15, date: fmtDate(num(st0[0].year) || 2024, num(st0[0].month) || 1, 15), synced: true, primary: true };
    }
  }
  return {
    ok: true,
    series: seriesList,
    states: states,
    calendar: cal
  };
}

/** Admin only â€” place a race on the calendar (writes to the races table). */
async function adminAddRace(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var series = ctx.role === 'seriesrunner' ? ctx.series : str(p.series || 'F1');
  var circuit = str(p.circuit).trim();
  var gpName = str(p.gpName).trim() || circuit;
  var country = str(p.country).trim();
  var trackId = num(p.trackId);
  var weekendType = num(p.weekendType) === 1 ? 1 : 0;
  var dateStr = String(p.date || '');
  if (!circuit || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return { ok: false, error: 'missing_fields' };
  // Find or create the season for this series.
  var seasons = await pg('GET', 'race_seasons', { series_id: 'eq.' + series, select: 'season_id,year', order: 'year.desc', limit: 1 });
  var seasonId;
  if (seasons[0]) seasonId = num(seasons[0].season_id);
  else {
    var yr = num(dateStr.slice(0, 4)) || 2024;
    var ns = await pg('POST', 'race_seasons', null, { series_id: series, year: yr });
    seasonId = ns[0] ? num(ns[0].season_id) : 0;
    if (!seasonId) return { ok: false, error: 'db_error' };
  }
  var existing = await pg('GET', 'races', { season_id: 'eq.' + seasonId, select: 'round_number', order: 'round_number.desc', limit: 1 });
  var round = existing[0] && existing[0].round_number != null ? num(existing[0].round_number) + 1 : 1;
  if (p.round) round = num(p.round);
  var payload = { season_id: seasonId, round_number: round, name: gpName, race_date: dateStr, weekend_type: weekendType };
  if (circuit) payload.circuit = circuit;
  if (country) payload.country = country;
  if (trackId) payload.track_id = trackId;
  var rows = await pg('POST', 'races', null, payload);
  await logAdmin(ctx, 'adminAddRace | ' + series + ' | ' + gpName + ' | ' + dateStr);
  return { ok: true, race_id: rows[0] ? num(rows[0].race_id) : null, name: gpName, date: dateStr, round: round };
}

/** Admin only â€” remove a race from the calendar. */
async function adminRemoveRace(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var raceId = num(p.raceId);
  if (!raceId) return { ok: false, error: 'missing_fields' };
  if (ctx.role === 'seriesrunner') {
    var rSeries = await raceSeriesOf(raceId);
    if (rSeries && rSeries !== ctx.series) return { ok: false, error: 'forbidden' };
  }
  await pg('DELETE', 'races', { race_id: 'eq.' + raceId });
  await logAdmin(ctx, 'adminRemoveRace | ' + raceId);
  return { ok: true };
}

/** Admin only â€” import F1/F2 race results parsed from an F1 Manager save.
 *  The client does the .db parsing + mapping (series/circuit â†’ our race,
 *  driver name â†’ our driver, team name â†’ our team) and sends fully-resolved
 *  rows. Each race replaces its existing race_results (feature) and
 *  race_sprints (sprint) wholesale. */
async function adminImportRaceResults(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var list = Array.isArray(p.races) ? p.races : [];
  if (!list.length) return { ok: false, error: 'nothing_to_import' };
  if (ctx.role === 'seriesrunner') {
    for (var si = 0; si < list.length; si++) {
      var srid = num(list[si].race_id);
      if (srid) {
        var srSeries = await raceSeriesOf(srid);
        if (srSeries && srSeries !== ctx.series) return { ok: false, error: 'forbidden' };
      }
    }
  }
  var imported = 0, featureRows = 0, sprintRows = 0;
  var results = [];
  // ── Append/merge, never replace ──────────────────────────────────────────
  // RLT imports must NOT delete existing race rows: the file only carries the
  // basic per-driver columns (positions, points, laps, dnf, fastest lap). The
  // DB may already hold richer data for the same race/driver (pit counts,
  // fastest/total pit time, overtakes, grid penalties, dnf_reason, etc.) that
  // a re-import must preserve. So we merge by (race_id, driver_name):
  //   • the file's value wins where it has a non-empty value
  //   • empty/null file fields keep the existing DB value
  //   • the existing row's surrogate PK is reused (no duplicates)
  // This mirrors adminImportLeague's append semantics.
  var upsertKeep = async function (table, rows, nat, pk, idKey) {
    if (!rows || !rows.length) return;
    var keyOf = function (r) {
      return nat.map(function (c) { return String(r[c] == null ? '' : r[c]); }).join('\u0001');
    };
    // Scope the existing-rows fetch to just this race (cheap).
    var existing = [];
    var raceIds = [];
    rows.forEach(function (r) { var rid = num(r.race_id); if (rid > 0 && raceIds.indexOf(rid) === -1) raceIds.push(rid); });
    try {
      if (raceIds.length) existing = await pg('GET', table, { race_id: 'in.(' + raceIds.join(',') + ')', select: '*' });
    } catch (e) { throw new Error('Failed to load existing ' + table + ' rows before merge: ' + ((e && e.message) || 'database error')); }
    var byKey = {};
    existing.forEach(function (e) { byKey[keyOf(e)] = e; });
    var merged = rows.map(function (r) {
      var ex = byKey[keyOf(r)];
      if (!ex) return r;                       // brand-new row → append as-is
      var o = {};
      Object.keys(r).forEach(function (k) {
        var v = r[k];
        var isEmpty = v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
        o[k] = (!isEmpty) ? v : (ex[k] !== undefined ? ex[k] : v);   // file wins, empty keeps existing
      });
      if (/^(DSQ|DISQ|EXCLUDED)$/i.test(str(ex.status).trim())) {
        o.status = 'DSQ';
        o.dnf = 0;
        o.points = 0;
        o.bonus_points = 0;
      }
      // Reuse the existing surrogate PK so the upsert updates in place.
      if (ex[idKey] !== undefined && ex[idKey] !== null && String(o[idKey]) !== String(ex[idKey])) o[idKey] = ex[idKey];
      return o;
    });
    for (var i = 0; i < merged.length; i += 200) {
      await pgUpsert(table, merged.slice(i, i + 200));
    }
  };
  for (var i = 0; i < list.length; i++) {
    var r = list[i] || {};
    var raceId = num(r.race_id);
    if (!raceId) { results.push({ circuit: str(r.circuit || ''), error: 'no_race_id' }); continue; }
    var feat = Array.isArray(r.feature) ? r.feature : [];
    var spr = Array.isArray(r.sprint) ? r.sprint : [];
    try {
      // Feature → race_results (merge, keep existing on empty).
      var featRows = feat.map(function (x) {
        return {
          race_id: raceId,
          driver_id: x.driver_id ? num(x.driver_id) : null,
          driver_name: str(x.driver_name),
          team_id: x.team_id ? num(x.team_id) : null,
          entry_key: x.entry_key ? str(x.entry_key) : null,
          grid_position: x.grid_position != null && num(x.grid_position) > 0 ? num(x.grid_position) : null,
          finish_position: x.finish_position != null ? num(x.finish_position) : null,
          points: num(x.points) || 0,
          laps: x.laps != null ? num(x.laps) : null,
          time_or_gap: x.time_or_gap ? str(x.time_or_gap) : null,
          dnf: num(x.dnf) ? 1 : 0,
          fastest_lap_seconds: x.fastest_lap_seconds != null && num(x.fastest_lap_seconds) > 0 ? num(x.fastest_lap_seconds) : null,
          status: str(x.status || 'Finished')
        };
      });
      await upsertKeep('race_results', featRows, ['race_id', 'driver_name'], ['result_id'], 'result_id');
      // Sprint → race_sprints (merge, keep existing on empty).
      var sprRows = spr.map(function (s) {
        return {
          race_id: raceId,
          driver_id: s.driver_id ? num(s.driver_id) : null,
          driver_name: str(s.driver_name),
          team_id: s.team_id ? num(s.team_id) : null,
          grid_position: s.grid_position != null && num(s.grid_position) > 0 ? num(s.grid_position) : null,
          finish_position: s.finish_position != null ? num(s.finish_position) : null,
          points: num(s.points) || 0,
          dnf: num(s.dnf) ? 1 : 0,
          status: str(s.status || '') || null,
          fastest_lap_seconds: s.fastest_lap_seconds != null && num(s.fastest_lap_seconds) > 0 ? num(s.fastest_lap_seconds) : null
        };
      });
      await upsertKeep('race_sprints', sprRows, ['race_id', 'driver_name'], ['sprint_id'], 'sprint_id');
      if (r.laps) await pg('PATCH', 'races', { race_id: 'eq.' + raceId }, { laps: num(r.laps) });
      featureRows += feat.length; sprintRows += spr.length; imported++;
      results.push({ race_id: raceId, circuit: str(r.circuit || ''), feature: feat.length, sprint: spr.length });
    } catch (e) {
      results.push({ race_id: raceId, circuit: str(r.circuit || ''), error: (e && e.message) || 'db_error' });
    }
  }
  // Auto-advance each affected series' calendar to the latest imported race
  // (forward-only: a race already in the past never moves the clock).
  var latestBySeries = {};
  for (var j = 0; j < list.length; j++) {
    var rj = num(list[j].race_id);
    if (!rj) continue;
    var raceRow = [];
    try { raceRow = await pg('GET', 'races', { race_id: 'eq.' + rj, select: 'race_date' }); } catch (e) {}
    if (!raceRow.length) continue;
    var ser = await raceSeriesOf(rj);
    if (!ser) continue;
    var rd = str(raceRow[0].race_date).slice(0, 10);
    if (!latestBySeries[ser] || rd > latestBySeries[ser]) latestBySeries[ser] = rd;
  }
  for (var sKey in latestBySeries) await advanceSeriesToRace(sKey, latestBySeries[sKey]);
  try { await dispatchCacheBuild(); } catch (e2) { /* best effort */ }
  return { ok: true, importedRaces: imported, featureRows: featureRows, sprintRows: sprintRows, results: results };
}

/** Admin only â€” import a full League-Export .db snapshot. The export file's
 *  tables mirror the Supabase schema 1:1 (series, Teams, races, race_results,
 *  race_qualifying, race_pit_stops, race_car_performance, team_part_stats,
 *  team_staff, team_facilities, plus "Team Identity" which maps onto
 *  team_season_names). Everything is upserted (merge-duplicates) so re-imports
 *  are safe; import order is dependency-safe. */
async function adminImportLeague(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var tables = (p && p.tables) || {};
  var out = { tables: {}, errors: [] };
  if (ctx.role === 'seriesrunner') {
    var srSeasons = tables['race_seasons'] || [];
    for (var si = 0; si < srSeasons.length; si++) {
      var sid = str(srSeasons[si].series_id).toUpperCase();
      if (sid && sid !== ctx.series) return { ok: false, error: 'forbidden' };
    }
    // A series runner may only write their own series. Checking the season
    // table alone let an import carry foreign Teams / series / race rows
    // (and season-scoped results, parts and staff) into another championship.
    var mine = str(ctx.series).toUpperCase();
    var teamSeries = {};
    try {
      var teamRows = await pg('GET', 'Teams', { select: 'team_id,series' });
      teamRows.forEach(function (t) { teamSeries[num(t.team_id)] = str(t.series).toUpperCase(); });
    } catch (e) { teamSeries = {}; }
    var seasonSeries = {};
    try {
      var seasonRows = await pg('GET', 'race_seasons', { select: 'season_id,series_id' });
      seasonRows.forEach(function (s) { seasonSeries[num(s.season_id)] = str(s.series_id).toUpperCase(); });
    } catch (e) { seasonSeries = {}; }
    var importedTeams = tables['Teams'] || [];
    for (var ti = 0; ti < importedTeams.length; ti++) {
      var ts = str(importedTeams[ti].series).toUpperCase();
      if (ts && ts !== mine) return { ok: false, error: 'forbidden' };
    }
    var importedSeries = tables['series'] || [];
    for (var xi = 0; xi < importedSeries.length; xi++) {
      var xs = str(importedSeries[xi].series_id).toUpperCase();
      if (xs && xs !== mine) return { ok: false, error: 'forbidden' };
    }
    var importedSeasons = tables['race_seasons'] || [];
    for (var yi = 0; yi < importedSeasons.length; yi++) {
      var ys = str(importedSeasons[yi].series_id).toUpperCase();
      if (ys && ys !== mine) return { ok: false, error: 'forbidden' };
    }
    var seasonScoped = [
      'races', 'race_results', 'race_qualifying', 'race_pit_stops',
      'race_car_performance', 'team_part_stats', 'team_staff', 'team_facilities'
    ];
    for (var ti2 = 0; ti2 < seasonScoped.length; ti2++) {
      var tbl = seasonScoped[ti2];
      var rows2 = tables[tbl] || [];
      for (var ri = 0; ri < rows2.length; ri++) {
        var r2 = rows2[ri];
        if (r2.season_id != null) {
          var ss = seasonSeries[num(r2.season_id)];
          if (ss && ss !== mine) return { ok: false, error: 'forbidden' };
        }
        if (r2.team_id != null) {
          var tt = teamSeries[num(r2.team_id)];
          if (tt && tt !== mine) return { ok: false, error: 'forbidden' };
        }
      }
    }
  }
  var tryJson = function (v) {
    if (v == null || v === '') return null;
    if (typeof v === 'object') return v;
    try { return JSON.parse(String(v)); } catch (e) { return String(v); }
  };
  var rowTo = function (row, map) {
    var o = {};
    Object.keys(map).forEach(function (k) {
      var src = map[k];
      var v = row[src];
      o[k] = (v === undefined || v === null) ? null : v;
    });
    return o;
  };
  // ── Append/merge semantics ───────────────────────────────────────────────
  // Imported DBs APPEND race data — they never fully replace existing rows.
  // On conflict (same natural key already in the DB):
  //   • the file's value wins where it has a non-empty value
  //   • empty/null file fields keep the existing DB value
  //   • the existing row's surrogate PK is reused so we UPDATE in place
  //     (no duplicate rows / unique-constraint violations)
  // Natural-key columns identify "the same row" per table; pk columns are
  // the surrogate keys used by merge-duplicates.
  var IMPORT_NAT = {
    'series': ['series_id'],
    'Teams': ['team_id'],
    'race_seasons': ['season_id'],
    'races': ['race_id'],
    'race_results': ['race_id', 'driver_name'],
    'race_qualifying': ['race_id', 'session', 'driver_name'],
    'race_pit_stops': ['stop_id'],
    'race_car_performance': ['race_id', 'entry_key'],
    'team_part_stats': ['season_id', 'team_id', 'part_type'],
    'team_staff': ['season_id', 'team_id', 'staff_id'],
    'team_facilities': ['season_id', 'team_id', 'building_type'],
    'Team Identity': ['team_id'],
    'team_season_names': ['team_id', 'season']
  };
  var IMPORT_PK = {
    'race_results': ['result_id'],
    'race_qualifying': ['qual_id'],
    'race_car_performance': ['perf_id'],
    'team_part_stats': ['id'],
    'team_staff': ['id'],
    'team_facilities': ['id']
  };
  // Columns that must NEVER be overridden by the file for an existing row —
  // the DB's value is curated/correct (e.g. races.round_number: the DB's
  // calendar order is real-world correct; the export file may order races
  // differently). New rows still take the file's value.
  var IMPORT_KEEP_EXISTING = {
    'races': ['round_number']
  };
  var upsert = async function (table, rows) {
    if (!rows || !rows.length) return 0;
    var nat = IMPORT_NAT[table] || ['id'];
    var pk = IMPORT_PK[table] || nat;
    var keepExisting = IMPORT_KEEP_EXISTING[table] || [];
    var keyOf = function (r) {
      return nat.map(function (c) { return String(r[c] == null ? '' : r[c]); }).join('\u0001');
    };
    // Load every existing row once so we can merge (tables are small).
    var existing = [];
    try { existing = await pg('GET', table, { select: '*' }); } catch (e) {
      if (table === 'race_results') throw new Error('Failed to load existing race_results before merge: ' + ((e && e.message) || 'database error'));
      existing = [];
    }
    var byKey = {};
    existing.forEach(function (e) { byKey[keyOf(e)] = e; });
    var merged = rows.map(function (r) {
      var ex = byKey[keyOf(r)];
      if (!ex) return r;                       // brand-new row → append as-is
      var o = {};
      Object.keys(r).forEach(function (k) {
        var v = r[k];
        // Keep-existing columns always keep the DB value for existing rows.
        if (keepExisting.indexOf(k) !== -1 && ex[k] !== undefined && ex[k] !== null && ex[k] !== '') { o[k] = ex[k]; return; }
        var isEmpty = v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
        o[k] = (!isEmpty) ? v : (ex[k] !== undefined ? ex[k] : v);   // file wins, empty keeps existing
      });
      // Reuse the existing surrogate PK so the upsert updates in place.
      pk.forEach(function (c) {
        if (ex[c] !== undefined && ex[c] !== null && String(o[c]) !== String(ex[c])) o[c] = ex[c];
      });
      if (table === 'race_results' && /^(DSQ|DISQ|EXCLUDED)$/i.test(str(ex.status).trim())) {
        o.status = 'DSQ';
        o.dnf = 0;
        o.points = 0;
        o.bonus_points = 0;
      }
      return o;
    });
    // Chunk so a single request stays reasonable.
    for (var i = 0; i < merged.length; i += 200) {
      await pgUpsert(table, merged.slice(i, i + 200));
    }
    return rows.length;
  };

  // The export uses the game's StaffID as driver_id, but the DB keys drivers by
  // its own canonical driver_id. Resolve by driver_name (exact, then a loose
  // first+last match) so results link to the right driver.
  var driverById = {};
  var driverByName = {};
  var normName = function (n) {
    return String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '').trim();
  };
  var driverRowsAll = [];
  try { driverRowsAll = await pg('GET', 'Drivers', { select: 'driver_id,full_name' }); } catch (e) { /* drivers table missing */ }
  driverRowsAll.forEach(function (d) {
    var id = num(d.driver_id), nm = str(d.full_name);
    driverById[id] = nm;
    var key = normName(nm);
    if (key && !driverByName[key]) driverByName[key] = id;
    var parts = nm.split(/\s+/);
    if (parts.length >= 2) {
      var fk = normName(parts[0] + parts[parts.length - 1]);
      if (fk && !driverByName[fk]) driverByName[fk] = id;
    }
  });
  var resolveDriverId = function (name, fallback) {
    var nm = normName(name);
    if (!nm) return fallback != null ? num(fallback) : null;
    if (driverByName[nm]) return driverByName[nm];
    var first = nm.split(' ')[0], last = nm.split(' ').slice(-1)[0];
    var got = null;
    Object.keys(driverByName).forEach(function (k) {
      if (got != null) return;
      if (k.indexOf(first) !== -1 && k.lastIndexOf(last) !== -1 && k.lastIndexOf(last) > k.indexOf(first)) got = driverByName[k];
    });
    return got != null ? got : (fallback != null ? num(fallback) : null);
  };

  try {
    // ---- 1. series (keyed by series_id) ----
    var seriesRows = (tables['series'] || []).map(function (r) {
      return rowTo(r, { series_id: 'series_id', name: 'name', tier: 'tier', game_formula: 'game_formula', sort_order: 'sort_order' });
    });
    out.tables['series'] = await upsert('series', seriesRows);

    // ---- 2. Teams ----
    // The export keys teams by GAME team_id; the DB uses its own canonical
    // team_id (matching Drivers/Contracts/team_season_names) and stores the
    // game id in legacy_team_id. Match file teams to existing DB teams by
    // team_key (stable) so every imported team_id is the DB's canonical id.
    var existingTeams = [];
    try { existingTeams = await pg('GET', 'Teams', { select: 'team_id,team_key,color_primary,color_secondary' }); } catch (e) { /* teams table missing */ }
    var canonicalByKey = {}, existingColorByKey = {};
    existingTeams.forEach(function (t) {
      if (t.team_key != null) {
        canonicalByKey[String(t.team_key)] = num(t.team_id);
        existingColorByKey[String(t.team_key)] = { primary: t.color_primary, secondary: t.color_secondary };
      }
    });
    // The export stores colors as "r,g,b" (comma text); the site expects
    // "#RRGGBB". Convert "r,g,b" -> "#RRGGBB" so new teams get hex too.
    var rgbToHex = function (v) {
      if (v == null) return null;
      var s = String(v).trim();
      var m = /^\s*#?([0-9a-f]{6})\s*$/i.exec(s);
      if (m) return '#' + m[1].toUpperCase();
      var parts = s.split(/[,\s]+/).filter(Boolean).map(Number);
      if (parts.length === 3 && parts.every(function (n) { return !isNaN(n); })) {
        return '#' + parts.map(function (n) { var h = Math.max(0, Math.min(255, Math.round(n))).toString(16); return h.length === 1 ? '0' + h : h; }).join('').toUpperCase();
      }
      return v;
    };
    var fileTeams = (tables['Teams'] || []).map(function (r) {
      return rowTo(r, {
        team_id: 'team_id', team_key: 'team_key', team_name: 'team_name', series: 'series',
        color_primary: 'color_primary', color_secondary: 'color_secondary',
        car_manufacturer_2024: 'car_manufacturer_2024', legacy_team_id: 'legacy_team_id'
      });
    });
    // game id -> canonical DB id (by team_key when known, else the file id)
    var gameToCanonical = {};
    fileTeams.forEach(function (t) {
      var gameId = num(t.team_id);
      if (!gameId) return;
      var key = t.team_key != null ? String(t.team_key) : '';
      var canon = canonicalByKey[key] || gameId;
      gameToCanonical[gameId] = canon;
      t.team_id = canon;            // canonical id in the DB
      t.legacy_team_id = gameId;    // game id lives here
      // Preserve the DB's canonical colors for existing teams (the site's
      // curated #RRGGBB values beat the game's comma-format colors). Only new
      // teams take colors from the file, converted to hex.
      if (existingColorByKey[key]) {
        t.color_primary = existingColorByKey[key].primary;
        t.color_secondary = existingColorByKey[key].secondary;
      } else {
        t.color_primary = rgbToHex(t.color_primary);
        t.color_secondary = rgbToHex(t.color_secondary);
      }
    });
    var canonTeamId = function (id) {
      var g = num(id);
      return gameToCanonical[g] != null ? gameToCanonical[g] : (g || null);
    };
    out.tables['Teams'] = await upsert('Teams', fileTeams);

    // ---- 3. race_seasons ----
    var seasonRows = (tables['race_seasons'] || []).map(function (r) {
      return rowTo(r, { season_id: 'season_id', series_id: 'series_id', year: 'year', game_season_id: 'game_season_id' });
    });
    out.tables['race_seasons'] = await upsert('race_seasons', seasonRows);

    // ---- 4. races (track_id is text in the DB) ----
    var raceRows = (tables['races'] || []).map(function (r) {
      var o = rowTo(r, {
        race_id: 'race_id', season_id: 'season_id', game_race_id: 'game_race_id', round_number: 'round_number',
        weekend_type: 'weekend_type', name: 'name', track_id: 'track_id', circuit: 'circuit', country: 'country',
        race_date: 'race_date', day: 'day', laps: 'laps', weather: 'weather'
      });
      if (o.track_id !== undefined && o.track_id !== null) o.track_id = String(o.track_id);
      return o;
    });
    // Round numbers: the DB's calendar is curated/correct (real-world order);
    // the export file may order races differently (e.g. swaps Jeddah r2 and
    // Albert Park r3). IMPORT_KEEP_EXISTING below means an existing race's
    // round_number is NEVER overwritten by the file — only brand-new races
    // take the file's value.
    out.tables['races'] = await upsert('races', raceRows);

    // NOTE: No DELETE here — imports APPEND. Rows that already exist (same
    // natural key) are merged in place (file wins on non-empty fields, empty
    // fields keep the existing value); rows the file doesn't touch are left
    // untouched. Never wipe a race's results/qualifying/pit stops on re-import.

    // ---- 5. race_results (entry_key is text in the DB; driver_id resolved) ----
    var resultRows = (tables['race_results'] || []).map(function (r) {
      var o = rowTo(r, {
        result_id: 'result_id', race_id: 'race_id', driver_id: 'driver_id', driver_name: 'driver_name',
        team_id: 'team_id', entry_key: 'entry_key', grid_position: 'grid_position', finish_position: 'finish_position',
        points: 'points', laps: 'laps', time_or_gap: 'time_or_gap', dnf: 'dnf', fastest_lap_seconds: 'fastest_lap_seconds',
        successful_overtakes: 'successful_overtakes', failed_overtakes: 'failed_overtakes',
        successful_defends: 'successful_defends', failed_defends: 'failed_defends', grid_penalty: 'grid_penalty',
        pit_stops: 'pit_stops', fastest_pit_time_seconds: 'fastest_pit_time_seconds',
        total_pit_time_seconds: 'total_pit_time_seconds', status: 'status', dnf_reason: 'dnf_reason'
      });
      if (o.entry_key !== undefined && o.entry_key !== null) o.entry_key = String(o.entry_key);
      o.team_id = canonTeamId(o.team_id);
      if (o.team_id != null) o.entry_key = String(o.team_id);
      o.driver_id = resolveDriverId(o.driver_name, o.driver_id);
      return o;
    });
    out.tables['race_results'] = await upsert('race_results', resultRows);

    // ---- 6. race_qualifying ----
    var qualRows = (tables['race_qualifying'] || []).map(function (r) {
      var o = rowTo(r, {
        qual_id: 'qual_id', race_id: 'race_id', session: 'session', driver_id: 'driver_id', driver_name: 'driver_name',
        team_id: 'team_id', position: 'position', q1_time_seconds: 'q1_time_seconds',
        q2_time_seconds: 'q2_time_seconds', q3_time_seconds: 'q3_time_seconds'
      });
      o.team_id = canonTeamId(o.team_id);
      o.driver_id = resolveDriverId(o.driver_name, o.driver_id);
      return o;
    });
    out.tables['race_qualifying'] = await upsert('race_qualifying', qualRows);

    // ---- 7. race_pit_stops (dedupe per stop_id — the export repeats per-lap rows) ----
    var pitRows = (tables['race_pit_stops'] || []).map(function (r) {
      var o = rowTo(r, {
        stop_id: 'stop_id', race_id: 'race_id', driver_id: 'driver_id', driver_name: 'driver_name',
        stop_number: 'stop_number', lap: 'lap', stop_time_seconds: 'stop_time_seconds'
      });
      o.driver_id = resolveDriverId(o.driver_name, o.driver_id);
      return o;
    });
    // One row per stop — keep the fastest (min non-zero) stop time per stop_id.
    var pitByStop = {};
    pitRows.forEach(function (p) {
      var key = String(p.stop_id);
      var cur = pitByStop[key];
      var t = num(p.stop_time_seconds);
      if (!cur) { pitByStop[key] = p; return; }
      var ct = num(cur.stop_time_seconds);
      if (t > 0 && (ct <= 0 || t < ct)) { cur.stop_time_seconds = p.stop_time_seconds; cur.lap = p.lap; }
    });
    var pitDedup = Object.keys(pitByStop).map(function (k) { return pitByStop[k]; });
    out.tables['race_pit_stops'] = await upsert('race_pit_stops', pitDedup);

    // ---- 8. race_car_performance ----
    var perfRows = (tables['race_car_performance'] || []).map(function (r) {
      var o = rowTo(r, {
        perf_id: 'perf_id', race_id: 'race_id', team_id: 'team_id', entry_key: 'entry_key', car_tier: 'car_tier',
        car_tier_label: 'car_tier_label', car_pace: 'car_pace', car_reliability: 'car_reliability', notes: 'notes'
      });
      o.team_id = canonTeamId(o.team_id);
      if (o.team_id != null) o.entry_key = String(o.team_id);
      return o;
    });
    out.tables['race_car_performance'] = await upsert('race_car_performance', perfRows);

    // ---- 9. team_part_stats (named stat columns match the DB) ----
    var tpsRows = (tables['team_part_stats'] || []).map(function (r) {
      var map = {
        id: 'id', season_id: 'season_id', team_id: 'team_id', entry_key: 'entry_key', part_type: 'part_type',
        part_name: 'part_name', design_id: 'design_id', day_completed: 'day_completed', quantity: 'quantity',
        car1_design_id: 'car1_design_id', car2_design_id: 'car2_design_id',
        'Airflow Front': 'Airflow Front', 'Airflow Sensitivity': 'Airflow Sensitivity',
        'Tyre Preservation': 'Tyre Preservation', 'DRS Delta': 'DRS Delta', 'Drag Reduction': 'Drag Reduction',
        'Engine Cooling': 'Engine Cooling', 'Fuel Efficiency': 'Fuel Efficiency',
        'Low Speed Downforce': 'Low Speed Downforce', 'Med Speed Downforce': 'Med Speed Downforce',
        'High Speed Downforce': 'High Speed Downforce', 'Power': 'Power', 'Power Loss Threshold': 'Power Loss Threshold',
        'Wear Resistance': 'Wear Resistance', 'Airflow Middle': 'Airflow Middle',
        'Thermal Resistance': 'Thermal Resistance', 'Minimum Lifespan': 'Minimum Lifespan'
      };
      var o = rowTo(r, map);
      o.team_id = canonTeamId(o.team_id);
      if (o.entry_key !== undefined && o.entry_key !== null) o.entry_key = String(o.entry_key);
      if (o.team_id != null) o.entry_key = String(o.team_id);
      return o;
    });
    out.tables['team_part_stats'] = await upsert('team_part_stats', tpsRows);

    // ---- 10. team_staff (stats is jsonb in the DB) ----
    var staffRows = (tables['team_staff'] || []).map(function (r) {
      var o = rowTo(r, {
        id: 'id', season_id: 'season_id', team_id: 'team_id', entry_key: 'entry_key', staff_id: 'staff_id',
        first_name: 'first_name', last_name: 'last_name', role: 'role', role_label: 'role_label',
        pos_in_team: 'pos_in_team', nationality: 'nationality', overall: 'overall', stats: 'stats'
      });
      o.team_id = canonTeamId(o.team_id);
      if (o.entry_key !== undefined && o.entry_key !== null) o.entry_key = String(o.entry_key);
      if (o.team_id != null) o.entry_key = String(o.team_id);
      if (o.stats !== undefined) o.stats = tryJson(o.stats);
      return o;
    });
    out.tables['team_staff'] = await upsert('team_staff', staffRows);

    // ---- 11. team_facilities ----
    var facRows = (tables['team_facilities'] || []).map(function (r) {
      var o = rowTo(r, {
        id: 'id', season_id: 'season_id', team_id: 'team_id', entry_key: 'entry_key', building_type: 'building_type',
        building_name: 'building_name', level: 'level', condition: 'condition', state: 'state',
        state_label: 'state_label', work_done: 'work_done', refurbish_work: 'refurbish_work',
        next_construction_work: 'next_construction_work'
      });
      o.team_id = canonTeamId(o.team_id);
      if (o.entry_key !== undefined && o.entry_key !== null) o.entry_key = String(o.entry_key);
      if (o.team_id != null) o.entry_key = String(o.team_id);
      return o;
    });
    out.tables['team_facilities'] = await upsert('team_facilities', facRows);

    // ---- 12. Team Identity (per-season short/full names) ----
    // The file's Team Identity rows carry the game team_key (lowercase) and the
    // season's Short/Full Name. Resolve to the DB's canonical team_id via the
    // file Teams team_key (already canonical-mapped). Upsert BOTH the
    // "Team Identity" table (site-wide per-season names source) and keep
    // team_season_names in sync (full name only).
    var teamKeyToId = {};
    fileTeams.forEach(function (t) { if (t.team_key != null) teamKeyToId[String(t.team_key)] = num(t.team_id); });
    var identRows = (tables['Team Identity'] || []).map(function (r) {
      var key = str(r.Team_key != null ? r.Team_key : '');
      return {
        team_id: teamKeyToId[key] != null ? teamKeyToId[key] : null,
        'Team_key': str(r['Short Name'] != null ? r['Short Name'] : key),
        'Season': num(r.Season),
        'Short Name': str(r['Short Name'] != null ? r['Short Name'] : ''),
        'Full Name': str(r['Full Name'] != null ? r['Full Name'] : '')
      };
    }).filter(function (r) { return r.team_id != null && r['Season'] > 0; });
    var identClean = identRows.map(function (r) {
      return { team_id: r.team_id, 'Team_key': r['Team_key'], 'Season': r['Season'], 'Short Name': r['Short Name'], 'Full Name': r['Full Name'] };
    });
    out.tables['Team Identity'] = await upsert('Team Identity', identClean);
    var tsnRows = identRows.filter(function (r) { return r['Full Name']; })
      .map(function (r) { return { team_id: r.team_id, season: r['Season'], full_name: r['Full Name'] }; });
    out.tables['team_season_names'] = await upsert('team_season_names', tsnRows);

    // Recompute standings from the freshly imported results.
    try { await rpc('compute_series_standings', {}); } catch (e) { /* best effort */ }
    // Auto-advance each affected series' calendar to the latest imported race
    // (forward-only: a race already in the past never moves the clock).
    var seasonSeries = {};
    seasonRows.forEach(function (s) { if (s.season_id != null) seasonSeries[String(s.season_id)] = str(s.series_id); });
    var latestBySeries = {};
    raceRows.forEach(function (r) {
      var ser = seasonSeries[String(r.season_id)] || '';
      if (!ser) return;
      var rd = str(r.race_date).slice(0, 10);
      if (!latestBySeries[ser] || rd > latestBySeries[ser]) latestBySeries[ser] = rd;
    });
    for (var sKey in latestBySeries) await advanceSeriesToRace(sKey, latestBySeries[sKey]);
    try { await dispatchCacheBuild(); } catch (e2) { /* best effort */ }
    return { ok: true, tables: out.tables, errors: out.errors };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'db_error', tables: out.tables, errors: out.errors };
  }
}

/** Admin only â€” full race rows for a series (all columns, for the race editor). */
async function adminGetRaces(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var series = ctx.role === 'seriesrunner' ? ctx.series : str(p.series || 'F1');
  var seasons = await pg('GET', 'race_seasons', { series_id: 'eq.' + series, select: 'season_id,year', order: 'year.desc' });
  if (!seasons.length) return { ok: true, season_id: null, races: [] };
  var seasonId = p.season_id ? num(p.season_id) : num(seasons[0].season_id);
  var rows = await pg('GET', 'races', { season_id: 'eq.' + seasonId, select: '*', order: 'round_number.asc' });
  return { ok: true, season_id: seasonId, year: seasons.length ? seasons[0].year : null, races: rows };
}

/** Admin only â€” edit an existing race's metadata (laps, weather, points_typeâ€¦). */
async function adminUpdateRace(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var raceId = num(p.race_id);
  if (!raceId) return { ok: false, error: 'missing_fields' };
  if (ctx.role === 'seriesrunner') {
    // Fail CLOSED: if the race's series can't be resolved we cannot prove it
    // belongs to this runner, so refuse. The old `rSeries &&` check let an
    // unresolvable race id through.
    var rSeries0 = await raceSeriesOf(raceId);
    if (!rSeries0 || rSeries0 !== str(ctx.series)) return { ok: false, error: 'forbidden' };
  }
  var allowed = ['name', 'circuit', 'country', 'track_id', 'weekend_type', 'points_type', 'laps', 'weather', 'race_date'];
  var fields = {};
  allowed.forEach(function (k) {
    if (p[k] !== undefined) {
      var v = p[k];
      if (k === 'track_id' || k === 'weekend_type' || k === 'laps') {
        if (v === null || v === '') return;
        fields[k] = num(v);
      } else if (k === 'race_date') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return;
        fields[k] = String(v);
      } else {
        fields[k] = str(v);
      }
    }
  });
  if (!Object.keys(fields).length) return { ok: false, error: 'no_changes' };
  var rows = await pg('PATCH', 'races', { race_id: 'eq.' + raceId }, fields);
  // points_type / laps changes can affect scoring â€” recalc standings.
  try { await rpc('compute_series_standings', {}); } catch (e) { /* best effort */ }
  return { ok: true, race: rows[0] || null };
}

/** Admin only â€” the points schema for a series (all session types, 1â€“48). */
async function adminGetSeriesPoints(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'F1');
  var rows = await pg('GET', 'series_points', { series_id: 'eq.' + series, select: 'session_type,position,points', order: 'session_type.asc,position.asc' });
  return { ok: true, series: series, rows: rows };
}

/** Admin only â€” save the points schema for one series + session type (1â€“48). */
async function adminSetSeriesPoints(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'F1');
  var sessionType = str(p.session_type || 'race');
  var list = Array.isArray(p.rows) ? p.rows : [];
  if (!list.length) return { ok: false, error: 'nothing_to_save' };
  var clean = [], saved = 0;
  for (var i = 0; i < list.length; i++) {
    var r = list[i] || {};
    var pos = num(r.position);
    if (pos < 1 || pos > 48) continue;
    var pts = r.points == null || r.points === '' ? 0 : num(r.points);
    clean.push({ series_id: series, session_type: sessionType, position: pos, points: pts });
    saved++;
  }
  if (clean.length) await pgUpsert('series_points', clean);
  // Re-point results + rebuild standings from the edited table.
  try { await rpc('compute_series_standings', {}); } catch (e) { /* best effort */ }
  return { ok: true, saved: saved };
}

/** Admin only â€” the bonus config for a series (fastest lap / pole per session). */
async function adminGetSeriesBonuses(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'F1');
  var rows = await pg('GET', 'series_bonus_points', { series_id: 'eq.' + series, select: 'session_type,bonus_type,points', order: 'session_type.asc,bonus_type.asc' });
  return { ok: true, series: series, rows: rows };
}

/** Admin only â€” save the bonus config for one series (fastest lap / pole). */
async function adminSetSeriesBonuses(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var series = str(p.series || 'F1');
  var list = Array.isArray(p.rows) ? p.rows : [];
  if (!list.length) return { ok: false, error: 'nothing_to_save' };
  var clean = [], saved = 0;
  var allowed = { fastest_lap: 1, pole: 1 };
  for (var i = 0; i < list.length; i++) {
    var r = list[i] || {};
    var st = str(r.session_type || '');
    var bt = str(r.bonus_type || '');
    if ((st !== 'race' && st !== 'sprint') || !allowed[bt]) continue;
    var pts = r.points == null || r.points === '' ? 0 : num(r.points);
    if (pts < 0) pts = 0;
    clean.push({ series_id: series, session_type: st, bonus_type: bt, points: pts });
    saved++;
  }
  if (clean.length) await pgUpsert('series_bonus_points', clean);
  // Re-award bonuses + rebuild standings from the edited config.
  try { await rpc('compute_series_standings', {}); } catch (e) { /* best effort */ }
  return { ok: true, saved: saved };
}

/* ── post-race penalties (admin steward tool) ─────────────────────────────── */

/** Parse a stored total race time to seconds (numeric string or H:MM:SS / M:SS). */
function penaltyTimeToSeconds(v) {
  if (v == null) return null;
  var s = String(v).trim();
  if (!s) return null;
  if (s.indexOf(':') < 0) {
    var n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  var p = s.split(':');
  var sec = 0, ok = true;
  for (var i = 0; i < p.length; i++) {
    var x = Number(p[i]);
    if (!Number.isFinite(x) || x < 0) { ok = false; break; }
    sec = sec * 60 + x;
  }
  return ok && sec > 0 ? sec : null;
}

function raceResultsFor(raceId) {
  return pg('GET', 'race_results', {
    race_id: 'eq.' + raceId,
    select: 'result_id,race_id,driver_id,driver_name,team_id,grid_position,finish_position,points,bonus_points,time_or_gap,dnf,status',
    order: 'finish_position.asc'
  });
}

const GITHUB_REPO = 'ThatEd/BTG_Site';
const GITHUB_WORKFLOW_FILE = 'update-db-cache.yml';

/**
 * Ask GitHub Actions to rebuild + commit the public cache from the DB
 * (workflow_dispatch on update-db-cache.yml). Best-effort; requires the
 * GITHUB_TOKEN edge secret — a repo PAT with Actions: write on ThatEd/BTG_Site.
 */
async function dispatchCacheBuild() {
  var token = Deno.env.get('GITHUB_TOKEN');
  if (!token) return { ok: false, error: 'github_token_missing' };
  try {
    const res = await fetch('https://api.github.com/repos/' + GITHUB_REPO + '/actions/workflows/' + GITHUB_WORKFLOW_FILE + '/dispatches', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: JSON.stringify({ ref: 'main' })
    });
    if (res.status >= 400) {
      var t = '';
      try { t = (await res.text()).slice(0, 300); } catch (e2) {}
      return { ok: false, error: 'github_' + res.status, detail: t };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'dispatch_failed' };
  }
}

/**
 * Admin only — post-race penalties for a race.
 *   mode 'list'   → race + current results + existing penalty records.
 *   mode 'remove' → delete one penalty record only; an applied result effect remains.
 *   mode 'add'    → { raceId, driver_name, type:'time'|'dsq'|'grid', seconds?,
 *                    places?, reason?, apply? }.
 *     apply=false → records the marker in race_penalties (results untouched).
 *     apply=true  → 'time': +seconds to that driver's total then re-sorts the
 *                   race & renumbers 1..N; 'dsq': marks status DSQ, 0 pts,
 *                   drops to the back & moves everyone else up; 'dnf': marks
 *                   status DNF (dnf = 1), 0 pts, drops to the back with the
 *                   other retirements; 'grid': writes a race_grid_penalties row
 *                   for THIS race (penalty earned there, applied to the next
 *                   race the grid builder picks up).
 */
async function adminRacePenalties(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var raceId = num(p.race_id);
  if (!raceId) return { ok: false, error: 'missing_fields' };
  // A SeriesRunner can only touch races in their own series.
  if (ctx.role === 'seriesrunner') {
    var rSeries = await raceSeriesOf(raceId);
    if (!rSeries || rSeries !== str(ctx.series)) return { ok: false, error: 'forbidden' };
  }
  var mode = str(p.mode || 'list');

  if (mode === 'list') {
    var race = (await pg('GET', 'races', { race_id: 'eq.' + raceId }))[0] || null;
    var results = await raceResultsFor(raceId);
    var penalties = await pg('GET', 'race_penalties', { race_id: 'eq.' + raceId, select: '*', order: 'penalty_id.asc' });
    var grids = await pg('GET', 'race_grid_penalties', { race_id: 'eq.' + raceId, select: 'penalty_id,race_id,driver_id,driver_name,places,reason' });
    return { ok: true, race: race, results: results, penalties: penalties, grids: grids };
  }

  if (mode === 'remove') {
    var penaltyId = num(p.penalty_id);
    if (!(penaltyId > 0)) return { ok: false, error: 'missing_penalty_id' };
    var existingPenalty = await pg('GET', 'race_penalties', { penalty_id: 'eq.' + penaltyId, select: '*' });
    if (!existingPenalty.length || num(existingPenalty[0].race_id) !== raceId) return { ok: false, error: 'penalty_not_found' };
    if (ctx.role === 'seriesrunner') {
      var penaltySeries = await raceSeriesOf(num(existingPenalty[0].race_id));
      if (!penaltySeries || penaltySeries !== str(ctx.series)) return { ok: false, error: 'forbidden' };
    }
    try {
      await pg('DELETE', 'race_penalties', { penalty_id: 'eq.' + penaltyId, race_id: 'eq.' + raceId });
    } catch (e) { return { ok: false, error: 'db_error' }; }
    return { ok: true, mode: 'remove', penalty: existingPenalty[0], appliedEffectPreserved: !!existingPenalty[0].applied };
  }

  if (mode !== 'add') return { ok: false, error: 'bad_mode' };
  var type = str(p.type || '');
  var driverName = str(p.driver_name || '');
  var reason = str(p.reason || '');
  var apply = !!p.apply;
  if (type !== 'time' && type !== 'dsq' && type !== 'grid' && type !== 'dnf') return { ok: false, error: 'invalid_type' };
  if (!driverName) return { ok: false, error: 'missing_driver' };

  var results = await raceResultsFor(raceId);
  if (!results.length) return { ok: false, error: 'no_results' };
  var target = null;
  results.forEach(function (r) {
    if (!target && str(r.driver_name) === driverName) target = r;
  });
  if (!target) return { ok: false, error: 'driver_not_in_race' };

  var seconds = null, places = null;
  if (type === 'time') {
    seconds = num(p.seconds);
    if (!(seconds > 0)) return { ok: false, error: 'invalid_seconds' };
  }
  if (type === 'grid') {
    places = num(p.places);
    if (!(places > 0)) return { ok: false, error: 'invalid_places' };
  }

  // ── record the marker (both variants are marked into the DB) ──
  var marker = {
    race_id: raceId,
    driver_id: target.driver_id != null ? num(target.driver_id) : null,
    driver_name: target.driver_name,
    type: type,
    seconds: type === 'time' ? seconds : null,
    places: type === 'grid' ? places : null,
    reason: reason || null,
    applied: apply
  };
  var markerRows;
  try { markerRows = await pg('POST', 'race_penalties', null, marker); } catch (e) { return { ok: false, error: 'db_error' }; }
  var markerRow = markerRows && markerRows[0] ? markerRows[0] : marker;

  if (!apply) return { ok: true, mode: 'marker', penalty: markerRow };

  // ── apply the effect ──
  if (type === 'grid') {
    try {
      await pg('POST', 'race_grid_penalties', null, {
        race_id: raceId,
        driver_id: target.driver_id != null ? num(target.driver_id) : null,
        driver_name: target.driver_name,
        places: places,
        reason: reason || 'Grid penalty (post-race)'
      });
    } catch (e) { return { ok: false, error: 'db_error' }; }
    try { await dispatchCacheBuild(); } catch (e2) { /* best effort */ }
    return { ok: true, mode: 'apply', penalty: markerRow, gridMarked: true };
  }

  // time / dsq / dnf — recompute the finishing order.
  var dsqName = type === 'dsq' ? target.driver_name : null;
  var dnfName = type === 'dnf' ? target.driver_name : null;
  var penName = type === 'time' ? target.driver_name : null;
  var penSecs = type === 'time' ? seconds : 0;

  var isDnfRow = function (r) { return num(r.dnf) === 1 || /dnf|dns|retired/i.test(str(r.status)); };
  var finished = [], dnfRows = [], dsqRows = [];
  results.forEach(function (r) {
    if (dsqName && str(r.driver_name) === dsqName) dsqRows.push(r);
    else if (dnfName && str(r.driver_name) === dnfName) dnfRows.push(r);
    else if (isDnfRow(r)) dnfRows.push(r);
    else finished.push(r);
  });
  var byOrig = function (a, b) { return num(a.finish_position) - num(b.finish_position); };
  dnfRows.sort(byOrig);
  dsqRows.sort(byOrig);

  var timeOf = function (r) {
    var base = penaltyTimeToSeconds(r.time_or_gap);
    if (base == null) return null;
    if (penName && str(r.driver_name) === penName) base += penSecs;
    return base;
  };
  finished.forEach(function (r) { r.__t = timeOf(r); });
  finished.sort(function (a, b) {
    var ta = a.__t == null ? 1e15 : a.__t;
    var tb = b.__t == null ? 1e15 : b.__t;
    return ta - tb;
  });

  var ordered = finished.concat(dnfRows, dsqRows);
  var changed = 0;
  for (var i = 0; i < ordered.length; i++) {
    var r = ordered[i];
    var newPos = i + 1;
    var isTargetDsq = !!dsqName && str(r.driver_name) === dsqName;
    var isTargetDnf = !!dnfName && str(r.driver_name) === dnfName;
    if (num(r.finish_position) !== newPos || isTargetDsq || (isTargetDnf && str(r.status) !== 'DNF')) {
      var patch = { finish_position: newPos };
      if (isTargetDsq) {
        patch.status = 'DSQ';
        patch.dnf = 0;
        patch.points = 0;
        patch.bonus_points = 0;
      }
      if (isTargetDnf) {
        // Retired: no classification points, flagged as a DNF (it is NOT a DSQ —
        // a disqualification keeps dnf = 0 and reads 'DSQ' on the site).
        patch.status = 'DNF';
        patch.dnf = 1;
        patch.points = 0;
        patch.bonus_points = 0;
      }
      if (penName && str(r.driver_name) === penName && r.__t != null) {
        patch.time_or_gap = String(Math.round(r.__t * 1000) / 1000);
      }
      try { await pg('PATCH', 'race_results', { result_id: 'eq.' + r.result_id }, patch); changed++; } catch (e) { /* keep going */ }
    }
  }
  try { await rpc('compute_series_standings', {}); } catch (e) { /* best effort */ }

  var finalResults = await raceResultsFor(raceId);
  try { await dispatchCacheBuild(); } catch (e2) { /* best effort */ }
  return { ok: true, mode: 'apply', penalty: markerRow, changed: changed, results: finalResults };
}

/**
 * Admin only — rebuild the public cache from the DB via GitHub Actions
 * (workflow_dispatch on update-db-cache.yml). The workflow re-runs
 * scripts/build-db-cache.js against Supabase and commits cache/public-data.json.
 */
async function adminRebuildCache(p) {
  var ctx = await authCtx(p);
  // Admins + SeriesRunners: a runner needs the live site to pick up the results
  // and penalties they just published for their own series.
  if (!ctx || (ctx.role !== 'admin' && ctx.role !== 'seriesrunner')) return { ok: false, error: 'unauthorized' };
  var d = await dispatchCacheBuild();
  if (d.ok) {
    return { ok: true, message: 'Cache rebuild started on GitHub — the refreshed cache will land on main in ~1–2 min.' };
  }
  if (d.error === 'github_token_missing') {
    return { ok: false, error: 'github_token_missing', message: 'Set the GITHUB_TOKEN edge secret first (from BTG Backend): npx supabase secrets set GITHUB_TOKEN=<PAT with Actions: write on ThatEd/BTG_Site> --project-ref jocmjietuviegelluiev, then redeploy the function.' };
  }
  return { ok: false, error: d.error, detail: d.detail, message: 'Could not start the GitHub cache rebuild: ' + d.error };
}

/* â”€â”€ offers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function offerById(id) {
  var rows = await pg('GET', 'Contract Offers', { offer_id: 'eq.' + id });
  return rows[0] || null;
}

function validBuyoutMultiplier(value) {
  var n = value == null ? 2 : Number(value);
  return isFinite(n) && n >= 1.5 && n <= 5;
}

async function processContractWorkflows() {
  try { await rpc('process_driver_contracts', {}); }
  catch (e) { console.error('contract workflow processing failed', e && e.message); }
}

async function listContractTerminations(ctx) {
  var filters = { select: '*', order: 'request_id.desc' };
  if (ctx.role === 'driver') filters.driver_name = 'eq.' + ctx.driverName;
  else if (ctx.role === 'tp' && (ctx.teamIds || []).length) filters.team_id = 'in.(' + ctx.teamIds.join(',') + ')';
  else return [];
  var byId = (await teamsCache()).byId;
  return (await pg('GET', 'contract_termination_requests', filters)).map(function (r) {
    return Object.assign({}, r, { team: (teamById(byId, r.team_id) || {}).key || '' });
  });
}

async function contractExitAccess(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'driver' && ctx.role !== 'tp')) return { error: 'unauthorized' };
  var rows = await pg('GET', 'Contracts', { contract_id: 'eq.' + num(p.contractRow), limit: 1 });
  if (!rows.length) return { error: 'contract_not_found' };
  var c = rows[0];
  if (ctx.role === 'driver' ? str(c.driver_name) !== ctx.driverName : (ctx.teamIds || []).indexOf(num(c.team_id)) === -1) return { error: 'forbidden' };
  return { ctx: ctx, contract: c };
}

async function contractExitQuote(p) {
  var access = await contractExitAccess(p);
  if (access.error) return { ok: false, error: access.error };
  return (await rpc('contract_exit_quote', { p_contract_id: num(access.contract.contract_id) }))[0] || { ok: false, error: 'quote_failed' };
}

async function contractExit(p) {
  var access = await contractExitAccess(p);
  if (access.error) return { ok: false, error: access.error };
  if (['request','accept','decline','withdraw','force'].indexOf(p.exitAction) === -1) return { ok: false, error: 'invalid_action' };
  var maxCost = p.maxCost == null ? null : Number(p.maxCost);
  if (p.exitAction === 'force' && (!isFinite(maxCost) || maxCost < 0 || maxCost == null)) return { ok: false, error: 'invalid_amount' };
  return (await rpc('exit_driver_contract', { p_contract_id: num(access.contract.contract_id), p_actor_side: access.ctx.role,
    p_actor_name: access.ctx.identity, p_action: p.exitAction, p_request_id: num(p.requestId) || null, p_max_cost: maxCost }))[0] || { ok: false, error: 'exit_failed' };
}

async function queueContractOffer(o, counter, decision, adminApproved) {
  return (await rpc('queue_driver_contract', { p_offer_id: num(o.offer_id), p_counter_id: counter ? num(counter.counter_id) : null,
    p_decision: decision || 'Accepted', p_admin_approved: !!adminApproved }))[0] || { ok: false, error: 'agreement_failed' };
}

async function insertOffer(p, targetName, salary, role, extraTerms, message, paySeat) {
  var fy = Number(p.from), ty = Number(p.till);
  if (!Number.isInteger(fy) || !Number.isInteger(ty) || fy < 1990 || ty > 2100 || ty < fy) return { ok: false, error: 'invalid_year' };
  if (['Driving','Reserve','Junior','Affiliate'].indexOf(role || 'Driving') === -1) return { ok: false, error: 'invalid_role' };
  if (!validBuyoutMultiplier(p.buyoutMultiplier)) return { ok: false, error: 'invalid_buyout' };
  if (p.from && (isNaN(fy) || fy < 1990 || fy > 2100)) return { ok: false, error: 'invalid_year' };
  if (p.till && (isNaN(ty) || ty < 1990 || ty > 2100)) return { ok: false, error: 'invalid_year' };
  var byKey = (await teamsCache()).byKey;
  var team = teamByKey(byKey, p.team);
  if (!team) return { ok: false, error: 'invalid_team' };
  var body = {
    team_id: team ? team.id : null,
    team_key: team ? team.key : p.team,
    target_driver_name: targetName,
    offered_salary: salary,
    from_year: Number(p.from) || null,
    till_year: Number(p.till) || null,
    role: role || 'Driving',
    extra_terms: extraTerms || '',
    message: message || '',
    result: '', buyout_multiplier: p.buyoutMultiplier == null ? 2 : Number(p.buyoutMultiplier),
    initiated_side: p.initiatedSide === 'driver' ? 'driver' : 'tp'
  };
  if (paySeat && str(paySeat.payer) && num(paySeat.amount) > 0) {
    body.pay_for_seat_by = str(paySeat.payer);
    body.pay_for_seat_amount = num(paySeat.amount);
  }
  if (str(p.promiseSeries) || str(p.promiseBy)) {
    body.promise_series = str(p.promiseSeries) || null;
    body.promise_by = str(p.promiseBy) || null;
  }
  if (num(p.signingBonus) > 0) {
    body.signing_bonus = num(p.signingBonus);
  }
  if (num(p.parentCompensation) > 0) {
    body.parent_compensation = num(p.parentCompensation);
  }
  await pg('POST', 'Contract Offers', null, body);
  return { ok: true };
}

async function sendContractOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  if (!p.team || !p.target) return { ok: false, error: 'missing_fields' };
  if ((ctx.teamKeys || []).indexOf(p.team) === -1) return { ok: false, error: 'forbidden' };
  var sal = num(p.salary);
  if (!(sal > 0)) return { ok: false, error: 'invalid_salary' };
  var team0 = teamByKey((await teamsCache()).byKey, p.team);
  var tf = await pg('GET', 'Team Finances', { team_id: 'eq.' + (team0 ? team0.id : ctx.teamId) });
  if (tf[0] && sal > num(tf[0].amount)) return { ok: false, error: 'over_budget' };
  var min0 = await minPayFor(p.target, team0 ? team0.series : '', p.role);
  if (min0 > 0 && sal < min0) return { ok: false, error: 'below_min_pay', minPay: min0 };
  if (isFeederDevelopmentRole(p.role) && !(await feederTierAllowed(p.target, team0))) return { ok: false, error: 'invalid_feeder_tier' };
  return await insertOffer({ team: p.team, from: p.from, till: p.till, promiseSeries: p.promiseSeries, promiseBy: p.promiseBy, signingBonus: p.signingBonus, parentCompensation: p.parentCompensation, buyoutMultiplier: p.buyoutMultiplier }, p.target, p.salary, p.role, p.terms, p.message);
}

async function sendDriverOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'driver') return { ok: false, error: 'unauthorized' };
  if (!p.team) return { ok: false, error: 'missing_fields' };
  if (!(num(p.salary) > 0)) return { ok: false, error: 'invalid_salary' };
  var team0 = teamByKey((await teamsCache()).byKey, p.team);
  var min0 = await minPayFor(ctx.driverName, team0 ? team0.series : '', p.role);
  if (min0 > 0 && num(p.salary) < min0) return { ok: false, error: 'below_min_pay', minPay: min0 };
  if (isFeederDevelopmentRole(p.role) && !(await feederTierAllowed(ctx.driverName, team0))) return { ok: false, error: 'invalid_feeder_tier' };
  var terms = (p.terms ? p.terms + ' Â· ' : '') + 'driver-initiated';
  return await insertOffer({ team: p.team, from: p.from, till: p.till, promiseSeries: p.promiseSeries, promiseBy: p.promiseBy, signingBonus: p.signingBonus, buyoutMultiplier: p.buyoutMultiplier, initiatedSide: 'driver' }, ctx.driverName, p.salary, p.role, terms, p.message);
}

async function sendPayForSeat(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'driver') return { ok: false, error: 'unauthorized' };
  if (!p.team || !p.targetDriver) return { ok: false, error: 'missing_fields' };
  var amt = num(p.amount);
  if (!(amt > 0)) return { ok: false, error: 'invalid_amount' };
  var terms = 'pay-for-seat by ' + ctx.driverName + ' Â· amount ' + amt + ' Â· 70% to team, 30% to driver';
  var state = await appState();
  return await insertOffer({ team: p.team, from: state.year, till: state.year, buyoutMultiplier: p.buyoutMultiplier }, p.targetDriver, Math.round(amt * 0.3), p.role, terms, p.message, { payer: ctx.driverName, amount: amt });
}

async function sendContractChange(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  if (!validBuyoutMultiplier(p.buyoutMultiplier)) return { ok: false, error: 'invalid_buyout' };
  if (!p.contractRow) return { ok: false, error: 'missing_fields' };
  var rows = await pg('GET', 'Contracts', { contract_id: 'eq.' + p.contractRow });
  if (!rows.length) return { ok: false, error: 'contract_not_found' };
  var c = rows[0];
  var team = teamById((await teamsCache()).byId, c.team_id);
  var teamKey = team ? team.key : '';
  if ((ctx.teamKeys || []).indexOf(teamKey) === -1) return { ok: false, error: 'forbidden' };
  var sal = num(p.salary);
  if (!(sal > 0)) return { ok: false, error: 'invalid_salary' };
  // A replacement can't pay less than 80% of the driver's current deal.
  var current = num(c.amount);
  var minChange = current > 0 ? Math.round(current * 0.8) : 0;
  if (sal < minChange) return { ok: false, error: 'below_change_min', minPay: minChange };
  var till = Number(p.till);
  if (isNaN(till) || till < 1990 || till > 2100) return { ok: false, error: 'invalid_year' };
  var role = str(p.role || 'Driving');
  if (['Driving', 'Reserve', 'Junior', 'Affiliate'].indexOf(role) === -1) role = 'Driving';
  var today = await partsToday(team ? team.series : 'F1');
  var prevChanges = await pg('GET', 'Contract Offers', { modify_contract_id: 'eq.' + num(c.contract_id), select: 'offer_id,result' });
  if (prevChanges.some(function (o) { return ['', 'Agreed', 'On Hold', 'Parent Approval'].indexOf(str(o.result)) !== -1; })) return { ok: false, error: 'change_already_pending' };
  await pg('POST', 'Contract Offers', null, {
    team_id: c.team_id,
    team_key: teamKey,
    target_driver_name: str(c.driver_name),
    offered_salary: sal,
    from_year: c.from_year,
    till_year: till,
    role: role,
    extra_terms: 'contract-change',
    message: str(p.message || ''),
    result: '',
    modify_contract_id: c.contract_id,
    promise_series: str(p.promiseSeries) || null,
    promise_by: str(p.promiseBy) || null,
    signing_bonus: num(p.signingBonus) > 0 ? num(p.signingBonus) : null,
    change_sent_date: today || null,
    buyout_multiplier: p.buyoutMultiplier == null ? (num(c.buyout_multiplier) || 2) : Number(p.buyoutMultiplier)
  });
  await logAdmin(ctx, 'sendContractChange | team=' + teamKey + ' | driver=' + str(c.driver_name) + ' | contract=' + c.contract_id + ' | salary=' + sal + ' | till=' + till + ' | role=' + role);
  return { ok: true };
}

async function respondContractOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var o = await offerById(p.offerRow);
  if (!o) return { ok: false, error: 'offer_not_found' };
  if (['Accepted','Rejected','Expired'].indexOf(str(o.result)) !== -1) return { ok: false, error: 'invalid_state' };
  var teamKey = teamById((await teamsCache()).byId, o.team_id) ? teamById((await teamsCache()).byId, o.team_id).key : str(o.team_key);
  var target = str(o.target_driver_name);

  if (p.response === 'decline') {
    if (ctx.role === 'driver') { if (target !== ctx.driverName) return { ok: false, error: 'forbidden' }; }
    else if (ctx.role === 'tp') { if ((ctx.teamKeys || []).indexOf(teamKey) === -1 && !(o.offer_kind === 'loan' && (ctx.teamKeys || []).indexOf(str(o.loan_team_key)) !== -1)) return { ok: false, error: 'forbidden' }; }
    else return { ok: false, error: 'forbidden' };
    await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { result: 'Rejected' });
    return { ok: true, result: 'Rejected' };
  }

  if (p.response === 'accept') {
    var driverInitiated = str(o.initiated_side || 'tp') === 'driver';
    var sponsored = !!str(o.pay_for_seat_by);
    var can = ctx.role === 'driver' ? (target === ctx.driverName && (!driverInitiated || sponsored))
      : (ctx.role === 'tp' && (driverInitiated || sponsored) && (ctx.teamKeys || []).indexOf(teamKey) !== -1);
    if (!can) return { ok: false, error: 'forbidden' };
    if (str(o.offer_kind) === 'loan') {
      await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { driver_accepted: true });
      await maybeSignLoan(o);
      var freshLoan = await offerById(o.offer_id);
      return { ok: true, result: str(freshLoan ? freshLoan.result : '') };
    }
    if (sponsored) {
      var sponsoredTeam = teamById((await teamsCache()).byId, o.team_id);
      if (isFeederDevelopmentRole(o.role) && !(await feederTierAllowed(target, sponsoredTeam))) return { ok: false, error: 'invalid_feeder_tier' };
      var acceptance = ctx.role === 'driver' ? { driver_accepted: true } : { loan_team_accepted: true };
      await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, acceptance);
      var freshSponsored = await offerById(o.offer_id);
      if (!freshSponsored.driver_accepted || !freshSponsored.loan_team_accepted) return { ok: true, result: '' };
      var sponsoredDecision = await acceptDecision(target, o.from_year, o.till_year, o.role, o.team_id);
      if (sponsoredDecision.parentKey) await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { parent_team_key: sponsoredDecision.parentKey });
      return await queueContractOffer(freshSponsored, null, sponsoredDecision.result);
    }
    var counters = await pg('GET', 'Counter Offers', { offer_id: 'eq.' + o.offer_id });
    if (counters.length) return { ok: false, error: 'counter_pending' };
    if (isFeederDevelopmentRole(o.role)) {
      var offerTeam = teamById((await teamsCache()).byId, o.team_id);
      if (!(await feederTierAllowed(target, offerTeam))) return { ok: false, error: 'invalid_feeder_tier' };
    }
    var decision = o.modify_contract_id != null ? { result: 'Accepted' } : await acceptDecision(target, o.from_year, o.till_year, o.role, o.team_id);
    if (decision.parentKey) await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { parent_team_key: decision.parentKey });
    return await queueContractOffer(o, null, decision.result);
  }

  if (p.response === 'counter') {
    var canRevise = (ctx.role === 'driver' && target === ctx.driverName) || (ctx.role === 'tp' && (ctx.teamKeys || []).indexOf(teamKey) !== -1);
    if (!canRevise || str(o.offer_kind) === 'loan' || str(o.pay_for_seat_by)) return { ok: false, error: 'forbidden' };
    if (str(o.result)) return { ok: false, error: 'invalid_state' };
    var c = p.counter || {};
    if (!validBuyoutMultiplier(c.buyoutMultiplier)) return { ok: false, error: 'invalid_buyout' };
    if (!(Number(str(c.salary).replace(/,/g,'')) > 0)) return { ok: false, error: 'invalid_salary' };
    if (!Number.isInteger(Number(c.from)) || !Number.isInteger(Number(c.till)) || Number(c.from)<1990 || Number(c.till)>2100 || Number(c.till)<Number(c.from)) return { ok: false, error: 'invalid_year' };
    if (['Driving','Reserve','Junior','Affiliate'].indexOf(c.role || o.role) === -1) return { ok: false, error: 'invalid_role' };
    var existing = await pg('GET', 'Counter Offers', { offer_id: 'eq.' + o.offer_id });
    var round = existing.length ? Math.max.apply(null, existing.map(function (x) { return num(x.round_number); })) + 1 : 1;
    await pg('POST', 'Counter Offers', null, {
      offer_id: o.offer_id, round_number: round, is_final: 0,
      countered_by: ctx.identity, countered_side: ctx.role, role: c.role || o.role,
      salary: c.salary, from_year: Number(c.from) || null, till_year: Number(c.till) || null,
      extra_terms: c.terms || '', message: c.message || '', buyout_multiplier: c.buyoutMultiplier == null ? (num(o.buyout_multiplier) || 2) : Number(c.buyoutMultiplier)
    });
    return { ok: true, result: '' };
  }
  return { ok: false, error: 'invalid_response' };
}

async function respondCounter(p) {
  var ctx = await authCtx(p);
  if (!ctx || ['driver','tp'].indexOf(ctx.role) === -1) return { ok: false, error: 'unauthorized' };
  var o = await offerById(p.offerRow);
  if (!o) return { ok: false, error: 'offer_not_found' };
  var counters = await pg('GET', 'Counter Offers', { offer_id: 'eq.' + o.offer_id });
  if (!counters.length) return { ok: false, error: 'no_counter' };
  var c = counters.sort(function (a, b) { return num(b.round_number) - num(a.round_number); })[0];
  var teamKey = teamById((await teamsCache()).byId, o.team_id) ? teamById((await teamsCache()).byId, o.team_id).key : str(o.team_key);
  var proposer = str(c.countered_side || 'driver');
  var mayRespond = (ctx.role === 'tp' && proposer === 'driver' && (ctx.teamKeys || []).indexOf(teamKey) !== -1)
    || (ctx.role === 'driver' && proposer === 'tp' && ctx.driverName === str(o.target_driver_name));
  if (!mayRespond) return { ok: false, error: 'forbidden' };
  if (str(o.result)) return { ok: false, error: 'invalid_state' };

  if (!p.accept) {
    for (var i = 0; i < counters.length; i++) {
      await pg('DELETE', 'Counter Offers', { counter_id: 'eq.' + counters[i].counter_id });
    }
    return { ok: true, result: '' };
  }
  var target = str(o.target_driver_name);
  var salary = Number(str(c.salary).replace(/,/g, ''));
  if (!(salary > 0)) return { ok: false, error: 'invalid_salary' };
  var offerTeam = teamById((await teamsCache()).byId, o.team_id);
  if (isFeederDevelopmentRole(c.role || o.role) && !(await feederTierAllowed(target, offerTeam))) return { ok: false, error: 'invalid_feeder_tier' };
  var minPay = await minPayFor(target, offerTeam ? offerTeam.series : '', c.role || o.role);
  if (!o.pay_for_seat_by && salary < minPay) return { ok: false, error: 'below_min_pay', minPay: minPay };
  var decision = o.modify_contract_id != null ? { result: 'Accepted' } : await acceptDecision(target, c.from_year, c.till_year, c.role || o.role, o.team_id);
  if (decision.parentKey) await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { parent_team_key: decision.parentKey });
  return await queueContractOffer(o, c, decision.result);
}

async function adminResolveOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  var o = await offerById(p.offerRow);
  if (!o) return { ok: false, error: 'offer_not_found' };
  if (str(o.result) !== 'On Hold') return { ok: false, error: 'invalid_state' };
  if (!p.approve) {
    await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { result: 'Rejected' });
    return { ok: true, result: 'Rejected' };
  }
  var result = await queueContractOffer(o, null, 'Accepted', true);
  await logAdmin(ctx, 'adminResolveOffer | offer=' + p.offerRow + ' -> ' + str(result.result || result.error));
  return result;
}

async function respondParentOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  var o = await offerById(p.offerRow);
  if (!o) return { ok: false, error: 'offer_not_found' };
  if (str(o.result) !== 'Parent Approval') return { ok: false, error: 'invalid_state' };
  if (!str(o.parent_team_key) || (ctx.teamKeys || []).indexOf(str(o.parent_team_key)) === -1) return { ok: false, error: 'forbidden' };
  if (!p.accept) {
    await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { result: 'Rejected' });
    return { ok: true, result: 'Rejected' };
  }
  return await queueContractOffer(o, null, 'Accepted');
}

async function sendLoanOffer(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  if (!validBuyoutMultiplier(p.buyoutMultiplier)) return { ok: false, error: 'invalid_buyout' };
  if (!Number.isInteger(Number(p.from)) || !Number.isInteger(Number(p.till)) || Number(p.from)<1990 || Number(p.till)>2100 || Number(p.till)<Number(p.from)) return { ok: false, error: 'invalid_year' };
  if (!p.driver || !p.parentTeam || !p.loanTeam) return { ok: false, error: 'missing_fields' };
  if ((ctx.teamKeys || []).indexOf(p.parentTeam) === -1) return { ok: false, error: 'forbidden' };
  if (str(p.loanTeam) === str(p.parentTeam)) return { ok: false, error: 'same_team' };
  var sal = num(p.salary);
  if (!(sal > 0)) return { ok: false, error: 'invalid_salary' };
  var byKey = (await teamsCache()).byKey;
  var parentTeam = teamByKey(byKey, p.parentTeam);
  var loanTeam = teamByKey(byKey, p.loanTeam);
  if (!parentTeam || !loanTeam) return { ok: false, error: 'invalid_team' };
  var contracts = await pg('GET', 'Contracts', { driver_name: 'eq.' + p.driver, team_id: 'eq.' + parentTeam.id });
  if (!contracts.length) return { ok: false, error: 'driver_not_on_team' };
  var percent = Math.max(0, Math.min(100, num(p.percent)));
  var parentRole = /junior/i.test(str(p.parentRole)) ? 'Junior' : 'Reserve';
  await pg('POST', 'Contract Offers', null, {
    team_id: parentTeam.id,
    team_key: parentTeam.key,
    target_driver_name: p.driver,
    offered_salary: sal,
    from_year: Number(p.from) || null,
    till_year: Number(p.till) || null,
    role: 'Driving',
    extra_terms: 'loan',
    message: str(p.message || ''),
    result: '',
    offer_kind: 'loan',
    loan_team_key: loanTeam.key,
    loan_percent: percent,
    parent_role: parentRole,
    buyout_multiplier: p.buyoutMultiplier == null ? 2 : Number(p.buyoutMultiplier)
  });
  return { ok: true };
}

async function respondLoanTeam(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'tp') return { ok: false, error: 'unauthorized' };
  var o = await offerById(p.offerRow);
  if (!o) return { ok: false, error: 'offer_not_found' };
  if (str(o.result)) return { ok: false, error: 'invalid_state' };
  if (str(o.offer_kind) !== 'loan') return { ok: false, error: 'not_loan' };
  if ((ctx.teamKeys || []).indexOf(str(o.loan_team_key)) === -1) return { ok: false, error: 'forbidden' };
  if (!p.accept) {
    await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { result: 'Rejected' });
    return { ok: true, result: 'Rejected' };
  }
  await pg('PATCH', 'Contract Offers', { offer_id: 'eq.' + o.offer_id }, { loan_team_accepted: true });
  await maybeSignLoan(o);
  var fresh = await offerById(o.offer_id);
  return { ok: true, result: str(fresh ? fresh.result : '') };
}

async function maybeSignLoan(o) {
  var fresh = await offerById(o.offer_id);
  if (!fresh || str(fresh.offer_kind) !== 'loan') return;
  if (!fresh.driver_accepted || !fresh.loan_team_accepted) return;
  return await queueContractOffer(fresh, null, 'Accepted');
}

async function adminLoanDriver(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.driver || !p.parentTeam || !p.loanTeam) return { ok: false, error: 'missing_fields' };
  var byKey = (await teamsCache()).byKey;
  var parent = teamByKey(byKey, p.parentTeam);
  var loan = teamByKey(byKey, p.loanTeam);
  if (!loan) return { ok: false, error: 'invalid_loan_team' };
  if (!parent) return { ok: false, error: 'invalid_parent_team' };
  var rows = await rpc('accept_contract', {
    p_driver_name: p.driver,
    p_team_id: loan.id,
    p_team_key: loan.key,
    p_amount: num(p.salary),
    p_from_year: Number(p.from) || null,
    p_till_year: Number(p.till) || null,
    p_role: 'Driving',
    p_pay_for_seat_by: null,
    p_pay_for_seat_amount: null,
    p_loan_from_team_id: parent.id
  });
  var res = rows[0] || {};
  if (!res.ok) return { ok: false, error: res.error || 'db_error' };
  await logAdmin(ctx, 'adminLoanDriver | ' + p.driver + ' loaned ' + parent.key + ' -> ' + loan.key + ' | seat ' + res.seat);
  return { ok: true, seat: res.seat };
}

/* â”€â”€ mail â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function sendMail(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  if (!p.to || !p.message) return { ok: false, error: 'missing_fields' };
  var msg = str(p.message).slice(0, 4000);
  if (!msg) return { ok: false, error: 'missing_fields' };
  var from = ctx.role === 'driver' ? ctx.driverName : ctx.role === 'tp' ? ctx.identity : 'BTG Officials';
  await pg('POST', 'Mail', null, { from_user: from, to_user: p.to, message: msg, marked: false });
  return { ok: true };
}

async function deleteMail(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var rows = await pg('GET', 'Mail', { mail_id: 'eq.' + p.mailRow });
  if (!rows.length) return { ok: false, error: 'mail_not_found' };
  var m = rows[0];
  if (ctx.role !== 'admin' && str(m.from_user) !== ctx.identity && str(m.to_user) !== ctx.identity && str(m.to_user) !== p.username) {
    return { ok: false, error: 'forbidden' };
  }
  await pg('DELETE', 'Mail', { mail_id: 'eq.' + p.mailRow });
  return { ok: true };
}

async function markMailRead(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var rows = await pg('GET', 'Mail', { mail_id: 'eq.' + p.mailRow });
  if (!rows.length) return { ok: false, error: 'mail_not_found' };
  var m = rows[0];
  if (ctx.role !== 'admin' && str(m.to_user) !== ctx.identity && str(m.to_user) !== p.username) return { ok: false, error: 'forbidden' };
  await pg('PATCH', 'Mail', { mail_id: 'eq.' + p.mailRow }, { marked: !!p.read });
  return { ok: true, read: !!p.read };
}

async function blockUser(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  if (!p.blockedName) return { ok: false, error: 'missing_fields' };
  if (str(p.blockedName).toLowerCase() === ctx.identity.toLowerCase()) return { ok: false, error: 'cannot_block_self' };
  var rows = await pg('GET', 'Mail Blocklist', { blocked_by_username: 'eq.' + ctx.identity, blocked_username: 'eq.' + p.blockedName });
  if (rows.length) return { ok: false, error: 'already_blocked' };
  await pg('POST', 'Mail Blocklist', null, { blocked_by_username: ctx.identity, blocked_username: p.blockedName });
  return { ok: true };
}

async function unblockUser(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  if (!p.blockedName) return { ok: false, error: 'missing_fields' };
  await pg('DELETE', 'Mail Blocklist', { blocked_by_username: 'eq.' + ctx.identity, blocked_username: 'eq.' + p.blockedName });
  return { ok: true };
}

async function setImportantSender(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  if (!p.senderName) return { ok: false, error: 'missing_fields' };
  var username = str(ctx.user.username);
  if (p.important) {
    await pgUpsert('Important Senders', { username: username, sender_name: str(p.senderName) });
  } else {
    await pg('DELETE', 'Important Senders', { username: 'eq.' + username, sender_name: 'eq.' + p.senderName });
  }
  return { ok: true, important: !!p.important };
}

/* â”€â”€ auto-deny + sponsors â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

async function saveAutoDeny(p) {
  var ctx = await authCtx(p);
  if (!ctx || (ctx.role !== 'driver' && ctx.role !== 'tp')) return { ok: false, error: 'forbidden' };
  var name = ctx.identity;
  var rows = await pg('GET', 'Auto Deny Contract Rules', { driver_name: 'eq.' + name });
  var body = {
    driver_name: name,
    length_less_than_seasons: posOrNull(p.minLength),
    length_more_than_seasons: posOrNull(p.maxLength),
    amount_less_than: posOrNull(p.minSalary),
    teams_restriction: str(p.teams).slice(0, 500)
  };
  if (rows[0]) await pg('PATCH', 'Auto Deny Contract Rules', { rule_id: 'eq.' + rows[0].rule_id }, body);
  else await pg('POST', 'Auto Deny Contract Rules', null, body);
  return { ok: true };
}

async function assignSponsor(p) {
  var ctx = await authCtx(p);
  if (!ctx || ctx.role !== 'admin') return { ok: false, error: 'unauthorized' };
  if (!p.sponsor || !p.team) return { ok: false, error: 'missing_fields' };
  var amt = num(p.amount);
  if (!(amt > 0)) return { ok: false, error: 'invalid_amount' };
  var byKey = (await teamsCache()).byKey;
  var team = teamByKey(byKey, p.team);
  await pg('POST', 'Spo', null, {
    sponsor_name: p.sponsor, amount_usd_million: amt,
    team_id: team ? team.id : null, team_key: team ? team.key : p.team
  });
  await logAdmin(ctx, 'assignSponsor | sponsor=' + p.sponsor + ' team=' + p.team + ' amount=' + amt);
  return { ok: true };
}

/* â”€â”€ live mail polling â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function mailVisibleTo(ctx, m) {
  if (ctx.role === 'admin') return true;
  if (ctx.role === 'driver') {
    var identity = ctx.driverName;
    return m.to === identity || m.to === ctx.user.username || m.from === identity;
  }
  if (ctx.role === 'tp') {
    var identity = ctx.identity;
    return m.to === ctx.teamKey || m.to === identity || m.to === ctx.user.username || m.from === identity;
  }
  return false;
}

async function pollMail(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  await processContractWorkflows();
  var since = num(p.since);
  var rows = await pg('GET', 'Mail', { mail_id: 'gt.' + since, select: '*' });
  // A monthly digest is one message whose body grows when another talk leaks.
  // Return those existing IDs too, so clients can merge updates rather than
  // only seeing messages inserted after their last numeric cursor.
  if (ctx.user.user_id) {
    var digests = await pg('GET', 'contract_leak_mail', { user_id: 'eq.' + num(ctx.user.user_id), select: 'mail_id', order: 'period.desc', limit: 100 });
    if (digests.length) {
      var updates = await pg('GET', 'Mail', { mail_id: 'in.(' + digests.map(function (d) { return num(d.mail_id); }).join(',') + ')', select: '*' });
      updates.forEach(function (m) { if (!rows.some(function (r) { return r.mail_id === m.mail_id; })) rows.push(m); });
    }
  }
  var mail = rows.map(mailFromRow).filter(function (m) { return mailVisibleTo(ctx, m); });
  var maxId = since;
  mail.forEach(function (m) { if (m.row > maxId) maxId = m.row; });
  return { ok: true, mail: mail, maxId: maxId };
}

/* â”€â”€ team chat â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const CHAT_ONLINE_MS = 10000;

function canChat(ctx, room) {
  if (ctx.role === 'admin') return true;
  if (ctx.role === 'driver' || ctx.role === 'tp') return (ctx.teamKeys || []).indexOf(room) !== -1;
  return false;
}

async function chatTouch(ctx, room) {
  await pgUpsert('room_members', {
    room_id: room,
    member: ctx.identity,
    role: ctx.role,
    last_seen: new Date().toISOString()
  });
}

async function chatPoll(p) {
  var ctx = await authCtx(p);
  if (!ctx || !p.room) return { ok: false, error: ctx ? 'missing_fields' : 'unauthorized' };
  if (!canChat(ctx, p.room)) return { ok: false, error: 'forbidden' };
  await chatTouch(ctx, p.room);
  var since = num(p.since);
  var members = await pg('GET', 'room_members', { room_id: 'eq.' + p.room, select: '*' });
  var msgs = await pg('GET', 'room_messages', { room_id: 'eq.' + p.room, message_id: 'gt.' + since, order: 'message_id.asc' });
  var now = Date.now();
  var online = members
    .filter(function (m) { return now - Date.parse(m.last_seen) < CHAT_ONLINE_MS; })
    .map(function (m) { return { identity: str(m.member), role: str(m.role) }; });
  var messages = msgs.map(function (m) { return { id: m.message_id, sender: str(m.sender), message: str(m.message), at: m.created_at }; });
  var maxId = since;
  messages.forEach(function (m) { if (m.id > maxId) maxId = m.id; });
  return { ok: true, members: online, messages: messages, maxId: maxId };
}

async function chatSend(p) {
  var ctx = await authCtx(p);
  if (!ctx || !p.room) return { ok: false, error: ctx ? 'missing_fields' : 'unauthorized' };
  if (!canChat(ctx, p.room)) return { ok: false, error: 'forbidden' };
  var msg = str(p.message).slice(0, 2000);
  if (!msg) return { ok: false, error: 'missing_fields' };
  await chatTouch(ctx, p.room);
  var rows = await pg('POST', 'room_messages', null, { room_id: p.room, sender: ctx.identity, message: msg });
  var m = rows[0];
  return { ok: true, message: m ? { id: m.message_id, sender: str(m.sender), message: str(m.message), at: m.created_at } : null };
}

/* â”€â”€ parts design console (F1 part orders) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function pClamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function pRound(v, d) { var f = Math.pow(10, d == null ? 3 : d); return Math.round(v * f) / f; }
function pClampScale(defaultWeeks, targetWeeks) {
  var s = num(defaultWeeks) / Math.max(1, targetWeeks);
  return pClamp(s, 0.3, 3.0);
}
function pResourceScore(cfd, wth, targetWeeks) {
  var cfdNorm = pClamp(num(cfd) / 70, 0, 1);
  var wthNorm = pClamp(num(wth) / 95, 0, 1);
  return pClamp(cfdNorm * 0.55 + wthNorm * 0.45, 0, 1);
}
function pTimeEfficiency(targetWeeks) {
  var t = Math.max(0, num(targetWeeks));
  if (t < 6) return pClamp(0.6 + (t - 3) * 0.25, 0.6, 1.35);
  if (t <= 9) return 1.35;
  return pClamp(1.35 - (t - 9) * 0.12, 0.75, 1.35);
}
function pConfidenceLabel(prog) {
  var total = num(prog.cfd_alloc) + num(prog.wth_alloc);
  if (total <= 0) return 'Low';
  var share = num(prog.wth_alloc) / total;
  if (share > 0.55) return 'High';
  if (share > 0.30) return 'Moderate';
  return 'Low';
}
var PARTS_ACTIVE_STATUSES = ['developing', 'delayed', 'tested', 'introduced'];
// Programmes that occupy the "2 versions in development" slots: work still to
// do, or a design finished and waiting to be introduced. A version already on
// the car does NOT block the next one.
var PARTS_LIMIT_STATUSES = ['developing', 'delayed', 'tested'];
// Programmes that still consume the engineering focus pool. Only work in
// progress counts: a finished design ('tested') and a part already on the car
// ('introduced') must never dilute the focus of the parts still being designed
// (that made a team's later developments worse for no reason).
var PARTS_FOCUS_STATUSES = ['developing', 'delayed'];
async function partsActivePrograms(teamId) {
  var rows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, select: 'program_id,part_id,status,focus_share' });
  return rows.filter(function (r) { return PARTS_ACTIVE_STATUSES.indexOf(str(r.status)) !== -1; });
}
async function partsFocusPrograms(teamId) {
  var rows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, select: 'program_id,part_id,status,focus_share' });
  return rows.filter(function (r) { return PARTS_FOCUS_STATUSES.indexOf(str(r.status)) !== -1; });
}
// Concurrency dilution: more DISTINCT parts in development â†’ worse results.
// Two programmes for the same part count as ONE distinct part (no extra penalty).
async function partsDilution(teamId) {
  var active = await partsFocusPrograms(teamId);
  var distinct = {};
  active.forEach(function (r) { distinct[num(r.part_id)] = true; });
  var n = Object.keys(distinct).length || 1;
  return { n: n, dilution: 1 };
}
// Focus factor: this programme's focus_share relative to the equal share across
// all active programmes. 1.0 = equal share; <1 = under-focused (worse); >1 = over-focused.
function partsFocusFactor(prog) {
  var share = prog.focus_share != null ? num(prog.focus_share) : 100;
  return pClamp(share / 100, 0, 1);
}
// Rebalance all active programmes to an equal focus share (sum = 100).
async function partsNormalizeFocus(teamId) {
  var active = await partsFocusPrograms(teamId);
  // Distinct parts each own one focus allocation (100 total). Two programmes
  // for the same part move together and share that one allocation.
  var distinct = [];
  active.forEach(function (r) {
    if (!distinct.some(function (d) { return num(d.part_id) === num(r.part_id); })) distinct.push(r);
  });
  var n = distinct.length || 1;
  var base = Math.floor(100 / n);
  var rem = 100 - base * n;
  var nowStr = new Date().toISOString();
  for (var i = 0; i < distinct.length; i++) {
    var share = base + (i < rem ? 1 : 0);
    for (var j = 0; j < active.length; j++) {
      if (num(active[j].part_id) === num(distinct[i].part_id)) {
        await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + active[j].program_id, team_id: 'eq.' + teamId }, { focus_share: share, updated_at: nowStr });
      }
    }
  }
}
async function partsProgram(teamId, programId) {
  var rows = await pg('GET', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + teamId, select: '*' });
  return rows[0] || null;
}
function pFinalEnvelope(part, prog, targetWeeks) {
  var rScore = pResourceScore(prog.cfd_alloc, prog.wth_alloc, targetWeeks);
  var tEff = pTimeEfficiency(targetWeeks);
  var baseWorst = -5, baseBest = 8;
  var resBestBonus = rScore * 12, resWorstBonus = rScore * 4;
  var timeMul = 0.7 + 0.3 * tEff;
  var extendBoost = Math.min(num(prog.extend_count) * 0.4, 2.5);
  var worst = baseWorst + resWorstBonus * timeMul * 0.8 + extendBoost * 0.3;
  var best = baseBest + resBestBonus * timeMul * 1.2 + extendBoost * 1.2;
  return { worst: pClamp(worst, -10, 8), best: pClamp(best, 0, 28) };
}
function pSampleSkewed(worst, best) {
  var r = (Math.random() + Math.random() + Math.sqrt(Math.random())) / 3;
  return worst + (best - worst) * pClamp(r, 0, 1);
}

async function partsTeam(ctx, p) {
  if (ctx.role === 'admin') {
    if (!p.team) return null;
    var t = teamByKey((await teamsCache()).byKey, p.team);
    return t ? { teamId: t.id, teamKey: t.key, series: t.series } : null;
  }
  if (ctx.role === 'tp') {
    var byKey = (await teamsCache()).byKey;
    if (p.team) {
      if ((ctx.teamKeys || []).indexOf(p.team) === -1) return null;
      var t2 = teamByKey(byKey, p.team);
      if (t2) return { teamId: t2.id, teamKey: t2.key, series: t2.series };
    }
    var t0 = teamById((await teamsCache()).byId, ctx.teamId);
    if (!t0) return null;
    return { teamId: ctx.teamId, teamKey: ctx.teamKey, series: t0.series };
  }
  return null;
}

async function partsStandingResources(teamId) {
  var pos = null;
  // Championship position lives in season_team_standings (per season/team);
  // resource_allowance maps that position to the CFD/WTH budget, so better
  // results mean FEWER hours â€” exactly like the real ATR sliding scale.
  var rows = await pg('GET', 'season_team_standings', { team_id: 'eq.' + teamId, select: 'position,season_id', order: 'season_id.desc', limit: 1 });
  if (rows[0] && rows[0].position != null) pos = num(rows[0].position);
  if (pos == null) return { position: null, cfd: 0, wth: 0 };
  var al = await pg('GET', 'resource_allowance', { standing: 'eq.' + pos, select: '*' });
  if (al[0]) return { position: pos, cfd: num(al[0].cfd), wth: num(al[0].wth) };
  return { position: pos, cfd: 0, wth: 0 };
}

/** Remaining CFD/WTH for a team â€” the stored balance the team HAS in
 *  team_cfd_wth and spends from. It is never derived or granted here: the
 *  table holds the team's actual current CFD and WTH, and spending
 *  (committing programmes) decrements it. "They have this much", not
 *  "they get this much". */
async function partsResources(teamId) {
  var rows = await pg('GET', 'team_cfd_wth', { team_id: 'eq.' + teamId, select: '*' });
  if (rows.length) return { cfd: num(rows[0].cfd), wth: num(rows[0].wth) };
  return { cfd: 0, wth: 0 };
}

function validPartsResources(p) {
  return ['cfd', 'wth'].every(function (key) {
    var value = p[key] == null ? 0 : Number(p[key]);
    return Number.isInteger(value) && value >= 0;
  });
}

/** Spend (or refund, when negative) CFD/WTH from the team's running balance. */
async function spendResources(teamId, cfd, wth) {
  var cur = await partsResources(teamId);
  var nowStr = new Date().toISOString();
  await pg('PATCH', 'team_cfd_wth', { team_id: 'eq.' + teamId }, { cfd: Math.max(0, cur.cfd - num(cfd)), wth: Math.max(0, cur.wth - num(wth)), updated_at: nowStr });
}

async function partsUsedResources(teamId) {
  var rows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, select: 'cfd_alloc,wth_alloc,status' });
  var cfd = 0, wth = 0;
  rows.forEach(function (r) {
    if (['developing', 'delayed', 'tested', 'introduced'].indexOf(str(r.status)) !== -1) { cfd += num(r.cfd_alloc); wth += num(r.wth_alloc); }
  });
  var research = [];
  try { research = await pg('GET', 'part_research', { team_id: 'eq.' + teamId, select: 'cfd_alloc,wth_alloc,status' }); } catch (e) { /* table not created yet */ }
  research.forEach(function (r) {
    if (str(r.status) === 'researching') { cfd += num(r.cfd_alloc); wth += num(r.wth_alloc); }
  });
  return { cfd: cfd, wth: wth };
}

async function partsPartById(series, partId) {
  var rows = await pg('GET', 'part_catalog', { series: 'eq.' + series, part_id: 'eq.' + partId, select: '*' });
  return rows[0] || null;
}

async function partsCalendar() {
  // The real game calendar, straight from the DB (races table for the current
  // F1 season). No hardcoded fallback calendar.
  var seasons = await pg('GET', 'race_seasons', { series_id: 'eq.F1', select: 'season_id,year', order: 'year.desc', limit: 1 });
  if (!seasons.length) return [];
  var races = await pg('GET', 'races', { season_id: 'eq.' + num(seasons[0].season_id), select: 'round_number,name,race_date', order: 'round_number.asc' });
  return races.map(function (r) { return { round: num(r.round_number), name: str(r.name), race_date: str(r.race_date).slice(0, 10) }; });
}

/** Every series' race calendar (for the admin calendar â€” F1/F2/â€¦). */
async function allCalendar() {
  var seasons = await pg('GET', 'race_seasons', { select: 'season_id,series_id,year', order: 'year.desc' });
  if (!seasons.length) return [];
  var seriesById = {};
  seasons.forEach(function (s) { seriesById[num(s.season_id)] = str(s.series_id); });
  var ids = seasons.map(function (s) { return num(s.season_id); });
  var races = await pg('GET', 'races', { season_id: 'in.(' + ids.join(',') + ')', select: 'season_id,round_number,name,circuit,country,track_id,weekend_type,race_date', order: 'race_date.asc' });
  return races.map(function (r) { return { race_id: num(r.race_id), round: num(r.round_number), name: str(r.name), circuit: str(r.circuit), country: str(r.country), track_id: num(r.track_id), weekend_type: num(r.weekend_type), race_date: str(r.race_date).slice(0, 10), series: seriesById[num(r.season_id)] || 'F1' }; });
}

/** In-universe "today" for the parts console. Uses the league's season state
 *  (app_state.month/year); defaults to the season start (2024-01-15) so the
 *  console never relies on the browser clock, which can be years off the game
 *  timeline. The client falls back to the calendar year when this is absent. */
/** Shift a 'YYYY-MM-DD' string by Â±days (UTC-safe, no locale drift). */
function shiftDate(dateStr, days) {
  var p = String(dateStr).split('-').map(Number);
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return dateStr;
  var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
  return dt.getUTCFullYear() + '-' + (dt.getUTCMonth() + 1 < 10 ? '0' : '') + (dt.getUTCMonth() + 1) + '-' + (dt.getUTCDate() < 10 ? '0' : '') + dt.getUTCDate();
}
function fmtDate(y, m, d) { return num(y) + '-' + (num(m) < 10 ? '0' + num(m) : num(m)) + '-' + (num(d) < 10 ? '0' + num(d) : num(d)); }

/** Days between two 'YYYY-MM-DD' strings (b - a). */
function daysBetween(a, b) {
  var pa = String(a || '').split('-').map(Number), pb = String(b || '').split('-').map(Number);
  if (pa.length !== 3 || !pa[0] || !pa[1] || !pa[2] || pb.length !== 3 || !pb[0] || !pb[1] || !pb[2]) return 0;
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
async function partsToday(series) {
  var key = str(series || 'F1');
  var rows = [];
  try { rows = await pg('GET', 'app_state', { series: 'eq.' + key, select: 'month,year,day' }); }
  catch (e) { rows = await pg('GET', 'app_state', { id: 'eq.1', select: 'month,year' }); }
  if (rows[0] && num(rows[0].year) > 0) {
    var y = num(rows[0].year);
    var m = Math.max(1, Math.min(12, num(rows[0].month) || 1));
    var d = rows[0].day != null ? Math.max(1, Math.min(31, num(rows[0].day))) : 15;
    return fmtDate(y, m, d);
  }
  return null;
}

/** The date a team's developed parts became READY for a race: the target race
 *  of the earliest (non-scrapped) programme for that part — the very GP the
 *  console marks the part ready for (completeExpiredDevs flips a programme to
 *  'tested' at race weekend − 4 days). A part a team had ready for a GP must be
 *  attributed to a car for that GP, otherwise it shows 0 laps of "experience"
 *  even though it is the part bolted on the car. */
async function designReadyDatesForTeam(teamId) {
  var out = {};   // part_id -> 'YYYY-MM-DD'
  var progs = [];
  try { progs = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, select: 'part_id,status,target_race' }); }
  catch (e) { return out; }
  var cal = [];
  try { cal = await partsCalendar(); } catch (e) { cal = []; }
  var byRound = {};
  cal.forEach(function (c) { byRound[num(c.round)] = str(c.race_date).slice(0, 10); });
  progs.forEach(function (pr) {
    if (str(pr.status) === 'scrapped') return;
    var pt = num(pr.part_id);
    var date = byRound[num(pr.target_race)];
    if (!pt || !date) return;
    if (!out[pt] || date < out[pt]) out[pt] = date;
  });
  return out;
}

/** The parts a team had READY for a race: every developed design that exists
 *  for one of its parts (designed / tested / introduced — not still in design,
 *  not scrapped), paired with the GP its programme was built for (the target
 *  race of the earliest programme first). A team that had a part ready for a GP
 *  runs it on at least one car for that GP, so the design is attributed to the
 *  car from that race onward even when nobody logged a fit. */
async function readyDesignsForTeam(teamId) {
  var out = {};   // part_id -> [{ design_id, ready }]
  var des = [];
  try { des = await pg('GET', 'part_designs', { team_id: 'eq.' + teamId, select: 'design_id,part_id,status' }); }
  catch (e) { return out; }
  var progs = [];
  try { progs = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, select: 'part_id,status,version,target_race' }); }
  catch (e) { progs = []; }
  var cal = [];
  try { cal = await partsCalendar(); } catch (e) { cal = []; }
  var byRound = {};
  cal.forEach(function (c) { byRound[num(c.round)] = str(c.race_date).slice(0, 10); });
  var progByPart = {};
  progs.forEach(function (pr) {
    if (str(pr.status) === 'scrapped') return;
    var pt = num(pr.part_id);
    if (!pt) return;
    if (!progByPart[pt]) progByPart[pt] = [];
    progByPart[pt].push({ version: num(pr.version), date: byRound[num(pr.target_race)] || null });
  });
  Object.keys(progByPart).forEach(function (pt) {
    progByPart[pt].sort(function (a, b) { return a.version - b.version; });
  });
  var ready = {};
  des.forEach(function (d) {
    var st = str(d.status);
    if (st !== 'designed' && st !== 'tested' && st !== 'introduced') return;
    var pt = num(d.part_id);
    if (!pt) return;
    if (!ready[pt]) ready[pt] = [];
    ready[pt].push({ design_id: num(d.design_id), status: st });
  });
  Object.keys(ready).forEach(function (pt) {
    var list = progByPart[pt] || [];
    var withDates = list.filter(function (p) { return !!p.date; });
    ready[pt].sort(function (a, b) { return a.design_id - b.design_id; });
    ready[pt].forEach(function (d, i) {
      // v2 (the first programme) belongs to the first design row, v3 to the
      // next, and so on; a design without a programme of its own falls back to
      // the earliest GP-date we know for the part.
      var p = withDates[i] || withDates[0] || null;
      d.ready = p ? p.date : null;
    });
    out[pt] = ready[pt];
  });
  return out;
}

/** Laps each design of a team has ACTUALLY RUN — PER PART, from real sessions.
 *
 *  A design's laps are the laps its car turned while it was fitted:
 *   • race laps     — race_results.laps,
 *   • practice laps — race_practice.laps,
 *  both real session data. They are counted for the car the design sat on
 *  (car 1 / car 2, from the driving seats), so a part fitted to one car never
 *  collects the other car's laps. Laps of drivers who cannot be placed on a car
 *  are still real laps of that part and go to the design in force at that race.
 *
 *  Fit windows come from part_equip_history (per car) plus the current fitments
 *  in team_part_stats, so a design earns laps only in sessions that really ran
 *  while it was on the car. The base (…-01) specification additionally carries
 *  the team's pre-season testing mileage, PRE_SEASON_TEST_LAPS per part. */
async function designLapsForTeam(teamId, calendar, baseDesignByPart) {
  var out = {};
  var fitDates = {};
  var empty = { laps: out, fittedDesign: {}, fitDates: fitDates };
  var races = [];
  try { races = await pg('GET', 'races', { select: 'race_id,race_date' }); } catch (e) { return empty; }
  var raceDate = {};
  races.forEach(function (r) { raceDate[num(r.race_id)] = str(r.race_date).slice(0, 10); });

  // Which driver sits in which car (Contracts seats 1/2, team_staff fallback).
  var carOf = {};
  var seats = [];
  try { seats = await pg('GET', 'Contracts', { team_id: 'eq.' + teamId, select: 'seat,driver_id,driver_name' }); } catch (e) { seats = []; }
  seats.forEach(function (c) {
    var s = num(c.seat);
    if (s !== 1 && s !== 2) return;
    if (num(c.driver_id)) carOf['id:' + num(c.driver_id)] = s;
    var nm = normName(str(c.driver_name));
    if (nm) carOf['n:' + nm] = s;
  });
  if (!Object.keys(carOf).length) {
    var staff = [];
    try { staff = await pg('GET', 'team_staff', { team_id: 'eq.' + teamId, select: 'staff_id,driver_name,pos_in_team' }); } catch (e) { staff = []; }
    staff.forEach(function (s) {
      var pos = num(s.pos_in_team);
      if (pos !== 1 && pos !== 2) return;
      carOf['id:' + num(s.staff_id)] = pos;
      var nm2 = normName(str(s.driver_name));
      if (nm2) carOf['n:' + nm2] = pos;
    });
  }
  function carOfRow(row) {
    if (num(row.driver_id) && carOf['id:' + num(row.driver_id)]) return carOf['id:' + num(row.driver_id)];
    var nm = normName(str(row.driver_name));
    return carOf['n:' + nm] || 0;                 // 0 = car unknown
  }

  // Real laps per race, split by car (0 = cannot be placed on a car).
  var lapsAt = {};
  function bucket(rid) { var k = num(rid); if (!lapsAt[k]) lapsAt[k] = { 1: 0, 2: 0, 0: 0 }; return lapsAt[k]; }
  var rr = [];
  try { rr = await pg('GET', 'race_results', { team_id: 'eq.' + teamId, select: 'race_id,driver_id,driver_name,laps' }); } catch (e) { rr = []; }
  rr.forEach(function (r) { bucket(r.race_id)[carOfRow(r)] += num(r.laps); });
  var pr = [];
  try { pr = await pg('GET', 'race_practice', { team_id: 'eq.' + teamId, select: 'race_id,driver_id,driver_name,laps' }); } catch (e) { pr = []; }
  pr.forEach(function (r) { bucket(r.race_id)[carOfRow(r)] += num(r.laps); });

  /** Real laps the given car ran in [from, to); car 0 = unplaced-driver laps. */
  function lapsBetween(car, from, to) {
    var t = 0;
    Object.keys(lapsAt).forEach(function (rid) {
      var d = raceDate[num(rid)] || '';
      if (!d) return;
      if (from && d < from) return;
      if (to && d >= to) return;
      t += num(lapsAt[rid][car]);
    });
    return t;
  }

  var hist = [];
  try { hist = await pg('GET', 'part_equip_history', { team_id: 'eq.' + teamId, select: 'part_id,design_id,car,equipped_at' }); } catch (e) { hist = []; }
  var tpsRows = [];
  try { tpsRows = await pg('GET', 'team_part_stats', { team_id: 'eq.' + teamId, select: 'part_type,design_id,car1_design_id,car2_design_id' }); } catch (e) { tpsRows = []; }
  // Laps are keyed by (part, design). A design id is only unique inside the part
  // it belongs to: a starting-specification id from team_part_stats can equal a
  // developed design id of a different part (McLaren's chassis base is 31 and
  // its rear-wing design is also 31), so the part has to be part of the key.
  function key(pt, design) { return num(pt) + ':' + num(design); }
  var seasonStart = calendar && calendar.length ? str(calendar[0].race_date).slice(0, 10) : null;
  var readyDates = await designReadyDatesForTeam(teamId);
  var fitted = {};

  tpsRows.forEach(function (row) {
    var pt = num(row.part_type);
    if (pt < 3 || pt > 8) return;
    var baseId = num(row.design_id) || num(baseDesignByPart[pt]);
    /** Fits of this part on one car, earliest first: [{ at, design }]. */
    function timeline(carNo) {
      var list = [];
      function push(design, at) {
        if (!design || !at) return;
        for (var i = 0; i < list.length; i++) {
          if (num(list[i].design) === num(design) && list[i].at === at) return;
        }
        list.push({ at: str(at).slice(0, 10), design: num(design) });
      }
      hist.forEach(function (h) {
        if (num(h.part_id) !== pt) return;
        if ((num(h.car) || 1) !== carNo) return;
        push(num(h.design_id), str(h.equipped_at).slice(0, 10));
      });
      // A design on the car now whose fit was never logged starts at the GP it
      // was built for — that is the weekend it went on the car.
      var did = num(carNo === 1 ? row.car1_design_id : row.car2_design_id);
      if (did && did !== baseId && !list.some(function (e) { return num(e.design) === num(did); })) {
        push(did, readyDates[pt] || seasonStart);
      }
      return list.sort(function (a, b) { return a.at < b.at ? -1 : (a.at > b.at ? 1 : 0); });
    }
    var windows = [];               // { car, design, from, to }
    var bestFit = null;             // latest design change across both cars
    [1, 2].forEach(function (carNo) {
      var list = timeline(carNo);
      if (baseId && seasonStart && (!list.length || list[0].at > seasonStart)) {
        windows.push({ car: carNo, design: baseId, from: seasonStart, to: list.length ? list[0].at : null });
      }
      list.forEach(function (e, i) {
        windows.push({ car: carNo, design: e.design, from: e.at, to: (i + 1 < list.length ? list[i + 1].at : null) });
        if (e.design && (!bestFit || e.at > bestFit.at)) bestFit = { at: e.at, design: num(e.design) };
      });
    });
    // The fitted design is the one actually on the car right now: the latest
    // change on EITHER car. Car 1 used to win unconditionally, so a part only
    // developed for car 2 was credited against car 1's (stale) spec.
    fitted[pt] = (bestFit && bestFit.design) || baseId;
    windows.forEach(function (w) {
      if (w.design) out[key(pt, w.design)] = num(out[key(pt, w.design)]) + lapsBetween(w.car, w.from, w.to);
      if (w.design && w.design !== baseId && (!fitDates[key(pt, w.design)] || (w.from && w.from < fitDates[key(pt, w.design)]))) {
        fitDates[key(pt, w.design)] = w.from;
      }
    });
    // Laps of a driver we cannot place on a car are still this part's real
    // laps: credit each such race to the design the part was in force with.
    Object.keys(lapsAt).forEach(function (rid) {
      var unk = num(lapsAt[rid][0]);
      if (!unk) return;
      var d = raceDate[num(rid)] || '';
      if (!d || (seasonStart && d < seasonStart)) return;
      var owner = baseId;
      windows.forEach(function (w) {
        if (w.car !== 1) return;
        if (w.from && d < w.from) return;
        if (w.to && d >= w.to) return;
        owner = w.design;
      });
      if (owner) out[key(pt, owner)] = num(out[key(pt, owner)]) + unk;
    });
  });

  // Pre-season testing mileage sits with the STARTING specification of every
  // part and nowhere else — it can never reach a design built later in 2024.
  Object.keys(baseDesignByPart || {}).forEach(function (pid) {
    var id = num(baseDesignByPart[pid]);
    if (id) out[key(pid, id)] = num(out[key(pid, id)]) + PRE_SEASON_TEST_LAPS;
  });
  return { laps: out, fittedDesign: fitted, fitDates: fitDates };
}

/** The base (…-01) design id of every designed part of a team. */
async function baseDesignByPartFor(teamId) {
  var out = {};
  var rows = [];
  try { rows = await pg('GET', 'team_part_stats', { team_id: 'eq.' + teamId, select: 'part_type,design_id' }); }
  catch (e) { return out; }
  rows.forEach(function (r) { var pt = num(r.part_type); if (pt >= 3 && pt <= 8 && !num(out[pt])) out[pt] = num(r.design_id); });
  return out;
}

/** Laps-equivalent knowledge a completed research programme put on a part —
 *  same effort curve partsResearchContinue uses, so a recompute never throws
 *  research away. */
function researchLapsFor(rows) {
  var out = {};
  (rows || []).forEach(function (r) {
    if (str(r.status) !== 'complete') return;
    var effort = num(r.cfd_alloc) + num(r.wth_alloc) / RESEARCH_TUNE.wthPerCfd + num(r.target_weeks) / RESEARCH_TUNE.weeksPerCfd;
    var gain = Math.round(Math.pow(Math.max(0, effort), RESEARCH_TUNE.dimish) * RESEARCH_TUNE.knowledgePerEffort);
    var pid = num(r.part_id);
    out[pid] = num(out[pid]) + gain;
  });
  return out;
}

/** Recompute + persist laps_completed for every team part state. The laps on a
 *  part are the laps of the DESIGN ACTUALLY ON THE CAR (the base specification
 *  starts the season with the pre-season testing mileage), so the console's
 *  live knowledge matches the Knowledge tab's per-design figure. Research
 *  knowledge is preserved on top. */
async function recomputeTeamPartLaps(teamId) {
  var rows = [];
  try { rows = await pg('GET', 'team_part_state', { team_id: 'eq.' + teamId, select: '*' }); } catch (e) { return; }
  var cal = await partsCalendar();
  var base = await baseDesignByPartFor(teamId);
  var dl = await designLapsForTeam(teamId, cal, base);
  var research = {};
  try { research = researchLapsFor(await pg('GET', 'part_research', { team_id: 'eq.' + teamId, select: 'part_id,status,cfd_alloc,wth_alloc,target_weeks' })); }
  catch (e) { research = {}; }
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var pid = num(r.part_id);
    var baseId = num(base[pid]);
    var fittedId = num(dl.fittedDesign[pid]) || baseId;
    var laps = num(dl.laps[pid + ':' + num(fittedId)]) + num(research[pid]);
    var equippedAt = (fittedId && fittedId !== baseId) ? (dl.fitDates[pid + ':' + num(fittedId)] || null) : null;
    if (laps !== num(r.laps_completed) || str(r.equipped_at) !== str(equippedAt)) {
      try {
        await pg('PATCH', 'team_part_state',
          { team_id: 'eq.' + teamId, part_id: 'eq.' + pid },
          { laps_completed: laps, equipped_at: equippedAt, updated_at: new Date().toISOString() });
      } catch (e) {}
    }
  }
}

/* â”€â”€ Real part â†’ car performance math (F1 Manager 2024, from the Save Viewer)
   â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
   Raw car stat v = Î£ over parts of (partStatValue Ã— PSF[v][partType]).
   Inverted weight = (20000 âˆ’ durability) / 20. Then each car performance row:
     calc = Î£ over contributors v of (contributionValue[v] Ã— rawStat[v] / 1000)
     base = calc Ã— (bounds[1] âˆ’ bounds[0]) + bounds[0]
   Each team gets its own base from the parts actually on the car â€” there is no
   single fixed base, which is why cars legitimately differ (e.g. Mercedes vs
   Williams). Only the RANGE (uncertainty of a part being designed) changes. */
var PSF_2024 = {
  0: { 4: 0.6, 6: 0.2, 8: 0.2 },       // Airflow Front
  1: { 4: 0.4, 5: 0.3, 7: 0.3 },       // Airflow Tolerance
  2: { 4: 0.2, 8: 0.8 },               // Tyre Preservation
  3: { 3: 0.3, 5: 0.7 },               // DRS Delta
  4: { 3: 0.3, 5: 0.2, 6: 0.2, 7: 0.1, 8: 0.2 }, // Drag Reduction
  5: { 3: 0.2, 6: 0.8 },               // Engine Cooling
  7: { 4: 0.5, 5: 0.1, 7: 0.3, 8: 0.1 }, // Low Speed Downforce
  8: { 4: 0.1, 5: 0.5, 7: 0.3, 8: 0.1 }, // Med Speed Downforce
  9: { 4: 0.2, 5: 0.2, 7: 0.5, 8: 0.1 }, // High Speed Downforce
  10: { 0: 1.0 },                       // Power
  15: { 1: 0, 2: 0, 3: 5, 4: 2, 5: 3, 6: 5, 7: 4, 8: 1 } // Durability/lifespan
};
var CAR_STATS_2024 = [
  { key: 'topSpeed',      bounds: [313, 328],   contrib: { 4: 1 } },
  { key: 'acceleration',  bounds: [1.8, 1.9],   contrib: { 10: 0.5, 4: 0.5, 1500: 0.15 } },
  { key: 'drsEff',        bounds: [0, 100],     contrib: { 3: 1 } },
  { key: 'cornerLow',     bounds: [2, 3],       contrib: { 0: 0.6, 7: 1, 1500: 0.24 } },
  { key: 'cornerMed',     bounds: [3, 4],       contrib: { 0: 0.4, 13: 0.4, 8: 1, 1500: 0.27 } },
  { key: 'cornerHigh',    bounds: [4, 5.5],     contrib: { 13: 0.6, 9: 1, 1500: 0.24 } },
  { key: 'dirtyAir',      bounds: [0, 100],     contrib: { 1: 1 } },
  { key: 'tyrePres',      bounds: [0, 100],     contrib: { 2: 1 } },
  { key: 'engineCooling', bounds: [0, 100],     contrib: { 5: 1 } }
];
/** Per-team car performance base from the real parts on the car (team_part_stats).
 *  Maps to the console's car_performance_rows by row_key; extra weight (kg) and
 *  part life (races) derive from the durability stat. */
// Live team_part_stats is a WIDE table (one column per stat, real game data).
// Column name â†’ F1M stat_id (in the order they appear in the game save).
var PART_STAT_COLUMNS = [
  ['Airflow Front', 0], ['Airflow Sensitivity', 1], ['Tyre Preservation', 2], ['DRS Delta', 3],
  ['Drag Reduction', 4], ['Engine Cooling', 5], ['Fuel Efficiency', 6], ['Low Speed Downforce', 7],
  ['Med Speed Downforce', 8], ['High Speed Downforce', 9], ['Power', 10], ['Power Loss Threshold', 11],
  ['Wear Resistance', 12], ['Airflow Middle', 13], ['Thermal Resistance', 14], ['Minimum Lifespan', 15]
];
var PART_STAT_SELECT = 'part_type,' + PART_STAT_COLUMNS.map(function (c) { return '"' + c[0] + '"'; }).join(',');
// Range widths (as a fraction of each team's base) validated from the game's
// real per-team ranges. Uniform across teams â€” every team's uncertainty band is
// the same SHAPE; only its CENTRE is seeded per team + row from the team's own
// part data (below), so ranges are "seeded, not exactly middle" and each team's
// range differs. Design (tunable): Top Speed and Acceleration tighten the MOST
// with lap knowledge (smallest known width); Part Life is inherently uncertain
// and ALWAYS keeps a range (known width stays well above zero). Rows without an
// entry (extraWeight) show no range.
var RANGE_START_PCT = { topSpeed: 0.0150, acceleration: 0.0150, drsEff: 0.0150, cornerLow: 0.0150, cornerMed: 0.0150, cornerHigh: 0.0150, dirtyAir: 0.0150, tyrePres: 0.0150, engineCooling: 0.0150, partLife: 0.1000 };
var RANGE_KNOWN_PCT = { topSpeed: 0.0060, acceleration: 0.0065, drsEff: 0.0080, cornerLow: 0.0070, cornerMed: 0.0070, cornerHigh: 0.0070, dirtyAir: 0.0090, tyrePres: 0.0090, engineCooling: 0.0095, partLife: 0.0600 };
// Fitted-part stat uncertainty the TP sees (never the true value): Â±6% at 0
// knowledge narrowing to Â±0.4% at full knowledge (a real part's "actual" value
// always stays just out of reach). The true value stays server-side.
var PART_STAT_START_W = 0.06;
var PART_STAT_KNOWN_W = 0.004;
/** Deterministic hash of a team's real part stats â€” stable seed per team. Two
 *  teams with identical parts get identical ranges; different parts re-seed. */
function hashParts(stats) {
  var h = 2166136261;
  stats.forEach(function (s) {
    PART_STAT_COLUMNS.forEach(function (c) {
      var v = s[c[0]];
      if (v == null) return;
      h = Math.imul(h ^ Math.floor(num(v) * 1000), 16777619) >>> 0;
    });
    h = Math.imul(h ^ (num(s.part_type) & 0xff), 16777619) >>> 0;
  });
  return h >>> 0;
}
/** Deterministic PRNG (mulberry32) â€” same seed always yields the same numbers. */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Knowledge 0..1 from laps completed on the fitted parts. Bell-shaped gain
 *  (diminishing returns): 4 GPs Ã— 2 cars â‰ˆ 456 team-laps â†’ ~90%, and 100% is
 *  only approached asymptotically â€” never reached within a single season.
 *  KNOWLEDGE_HALF_LAPS is the team-laps at 50% knowledge (50). Computed
 *  SERVER-side â€” the client never sees it, otherwise it could reconstruct the
 *  true values. */
var KNOWLEDGE_HALF_LAPS = 50;
/** Pre-season testing mileage: every team ran its base (…-01) specification
 *  before the first race, so the base design of each part starts the season
 *  with that mileage already on the stopwatch. */
var PRE_SEASON_TEST_LAPS = 500;
function knowledgeFromLaps(laps) {
  var l = Math.max(0, num(laps));
  return l / (l + KNOWLEDGE_HALF_LAPS);
}
async function teamKnowledge(teamId) {
  var tps = await pg('GET', 'team_part_state', { team_id: 'eq.' + teamId, select: 'laps_completed' });
  var total = 0, count = 0;
  tps.forEach(function (t) { var l = num(t.laps_completed); if (l > 0) { total += l; count++; } });
  var laps = count ? total / count : 0;
  return knowledgeFromLaps(laps);
}

/** Deterministic per-row seed in -1..1 for a team's car (used to offset range
 *  centres so the range is "not exactly middle" â€” the midpoint is not truth). */
function carRowSeed(teamSeed, idx) {
  var rnd = mulberry32(teamSeed ^ Math.imul(idx + 1, 2654435761));
  return rnd() * 2 - 1;
}
/** Per-part quality seed (âˆ’1..1): "how good THIS part is", deterministic from
 *  the team's real part data + part type + stat. It shifts the part's true stat
 *  value within its uncertainty band and stays SERVER-side â€” the client only
 *  ever receives the band, so it must gain knowledge to pin the true value. */
function partStatSeed(teamSeed, partType, statId) {
  var rnd = mulberry32(teamSeed ^ Math.imul(partType + 1, 2654435761) ^ Math.imul(statId + 7, 2246822519));
  return rnd() * 2 - 1;
}

/** Car performance VIEW for the player: ONLY the current uncertain range per
 *  row (lo/hi). The TRUE values, the seeds and the fully-known bounds all stay
 *  on the server â€” the client must never receive them or the uncertainty
 *  feature is trivially bypassed. Ranges are seeded "not exactly middle" so a
 *  player cannot read the midpoint as the true value. */
async function carView(teamId) {
  var cpRows = await pg('GET', 'car_performance_rows', { select: '*', order: 'row_id.asc' });
  var stats = await pg('GET', 'team_part_stats', { team_id: 'eq.' + teamId, select: PART_STAT_SELECT });
  var trueCar = carFromPartRows(stats);
  var teamSeed = hashParts(stats);
  var k = await teamKnowledge(teamId);
  return cpRows.map(function (r, i) {
    var base = trueCar[r.row_key];
    var startPct = RANGE_START_PCT[r.row_key];
    var out = { row_key: r.row_key, label: r.label, unit: r.unit, dec: r.dec, grp: r.grp, lo: null, hi: null, has: false };
    if (base == null || startPct == null) return out;
    var knownPct = RANGE_KNOWN_PCT[r.row_key] || startPct;
    var startHalf = base * startPct;
    var knownHalf = base * knownPct;
    var centre = carRowSeed(teamSeed, i) * startHalf * 0.5;
    var knownCentre = centre * 0.2;
    var lo0 = base + centre - startHalf, hi0 = base + centre + startHalf;
    var lo1 = base + knownCentre - knownHalf, hi1 = base + knownCentre + knownHalf;
    out.lo = pRound(lo0 + (lo1 - lo0) * k, 4);
    out.hi = pRound(hi0 + (hi1 - hi0) * k, 4);
    out.has = true;
    return out;
  });
}

/* â”€â”€ PARTS KNOWLEDGE MODEL (design philosophy) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
   Parts quality is built on how well a team KNOWS its car â€” not on how many
   parts it has produced. The currently fitted part of each type is the
   "expertise base": every new part is derived from it, so the next car always
   stands on the previous part. Knowledge of a part comes from UNDERSTANDING
   the car (laps on the part, or research CFD/WTH/time), never from spamming
   designs â€” that is why this system is called KNOWLEDGE, not expertise.
   500 team-laps (2 cars Ã— 250) = full knowledge of a part. */
/* â”€â”€ Designed part generation (staff + facilities + CFD/WTH hours) â”€â”€â”€â”€â”€â”€â”€â”€â”€
   A designed part is a REAL part: its stat values live on the same raw scale
   as team_part_stats (the same 16 stat columns). Starting from the currently
   fitted part of that type, staff skill (Technical Chief part skill + Head of
   Aero aero skill), facility levels and allocated CFD/WTH hours push the stat
   values up. CFD/WTH follow DIMINISHING RETURNS â€” 2x CFD is not 2x better.
   Each stat carries its own variance (wide at 0 knowledge â†’ known as laps
   accumulate). The part is stored in part_designs and shown virtually on the
   car alongside the fitted parts. */
var DESIGN_TUNE = {
  staffPctPerPoint: 0.0005,      // staff: +0.05% per rating point (100 â†’ +5% per chief, +10% combined)
  designCentrePctPerLevel: 0.01, // Design Centre: +1%/level on every non-durability stat
  testCentrePctPerLevel: 0.01,   // Car Part Test Centre: +1%/level on cooling/drag/DRS
  suspensionSimPctPerLevel: 0.04, // Suspension Sim: +4%/level (â†’ +20% at level 5), Suspension part only
  wthPerCfd: 10,                 // 10 WTH hours â‰ˆ 1 CFD MAU (from the game reference)
  weeksPerCfd: 4,                // 4 development weeks â‰ˆ 1 CFD MAU (tunable)
  devDiminish: 0.5,              // ONE shared curve for CFD+WTH+time: 2x effort = 1.41x better, no cap
  devPctScale: 0.015,            // dev curve magnitude: +1.5% per unit of effort^0.5 (time + CFD + WTH)
  focusMaxSelf: 0.15,            // F1M23/24 slider max self-effect: 15% Ã— (1 âˆ’ (stat%Ã·100)Â²)
  weightFocusStrength: 0.15,     // Â±15% on part life / weight at full weight focus
  variancePct: 0.04,             // designed part stat variance at 0 knowledge
  knownVariancePct: 0.015,       // (legacy) designed part stat variance at full knowledge
  knowledgeBoostPct: 0.20        // full-knowledge lift on a future part's base stat (bell curve)
};
/** Manufacturing time per part (days) â€” the per-part "Time" from the design
 *  guide, sped up by the Factory level. ONE source of truth: the design window
 *  reserves exactly this, and a manufacture order builds in exactly this.
 *  (An older, longer range was reserved in the design window, which hid races
 *  the team could genuinely have built for â€” e.g. every part pointed at
 *  Barcelona when Montreal was already reachable.) */
var PART_BUILD_DAYS = { 3: 20, 4: 7, 5: 4, 6: 7, 7: 14, 8: 14 };
var MIN_DESIGN_WEEKS = 3; // minimum design time before manufacturing
function buildDaysFor(partType, factoryLevel) {
  var base = num(PART_BUILD_DAYS[num(partType)]);
  if (!base) return 0;
  var lvl = Math.max(1, Math.min(5, num(factoryLevel) || 1));
  var factor = 1 - 0.2 * (lvl - 1) / 4; // level 1 = base, level 5 = âˆ’20%
  return Math.max(1, Math.round(base * factor));
}

/** Part naming: 3-letter team code + last two digits of the season year + a
 *  part code + zero-padded version, e.g. "RBR24-FW01". Stored on manufacture
 *  orders and inventory so the naming lives in the DB, not just the UI. */
var TEAM_CODES = {
  'Red Bull': 'RBR', 'Mercedes': 'MER', 'Ferrari': 'FER', 'McLaren': 'MCL',
  'Aston Martin': 'AST', 'Alpine': 'ALP', 'Williams': 'WIL', 'Racing Bulls': 'VCB',
  'Sauber': 'SAU', 'Haas': 'HAA'
};
function teamCode(key) {
  var k = str(key);
  if (TEAM_CODES[k]) return TEAM_CODES[k];
  return (k.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'TBD').toUpperCase();
}
var PART_CODES = { 3: 'CH', 4: 'FW', 5: 'RW', 6: 'SP', 7: 'UF', 8: 'SU' };
function partCode(partId) { return PART_CODES[num(partId)] || 'PT'; }
function partDesignName(teamKey, partId, version, year) {
  var yy = String(num(year) || 2024).slice(-2);
  var v = num(version) || 1;
  var vv = v < 10 ? '0' + v : String(v);
  return teamCode(teamKey) + yy + '-' + partCode(partId) + vv;
}
/** Development programme name: same as the finished part name but with a 'D'
 *  after the part code (e.g. Sau24-FWD02), plus a .rev suffix when retrying a
 *  scrapped version (e.g. Sau24-FWD02.2). */
function programDevName(teamKey, partId, version, revision, year) {
  var yy = String(num(year) || 2024).slice(-2);
  var v = num(version) || 1;
  var vv = v < 10 ? '0' + v : String(v);
  var name = teamCode(teamKey) + yy + '-' + partCode(partId) + 'D' + vv;
  if (num(revision) > 1) name += '.' + num(revision);
  return name;
}

/** Name each DEVELOPED design row with ITS OWN programme version. The part's
 *  design rows (by design_id) are paired with its non-scrapped programmes (by
 *  version), so the design that is actually on the car keeps its own version
 *  number — naming every row after the newest programme made a fitted FW02 show
 *  up as FW03 (and a spare design row duplicate that name with 0 laps).
 *  Returns a function (partId, designId) -> name. */
function devDesignNamer(teamKey, devRows, desRows, year) {
  var progsByPart = {}, idsByPart = {}, progByDesign = {};
  (devRows || []).forEach(function (pr) {
    if (str(pr.status) === 'scrapped') return;
    var pid = num(pr.part_id);
    if (!pid) return;
    if (!progsByPart[pid]) progsByPart[pid] = [];
    progsByPart[pid].push(pr);
    var designId = num(pr.design_id);
    if (designId) {
      var key = pid + ':' + designId;
      if (!progByDesign[key] || num(pr.version) > num(progByDesign[key].version)) progByDesign[key] = pr;
    }
  });
  Object.keys(progsByPart).forEach(function (pid) {
    progsByPart[pid].sort(function (a, b) { return num(a.version) - num(b.version); });
  });
  (desRows || []).forEach(function (d) {
    var pid = num(d.part_id);
    if (!pid) return;
    if (!idsByPart[pid]) idsByPart[pid] = [];
    idsByPart[pid].push(num(d.design_id));
  });
  Object.keys(idsByPart).forEach(function (pid) {
    idsByPart[pid].sort(function (a, b) { return a - b; });
  });
  return function (partId, designId) {
    var linked = progByDesign[num(partId) + ':' + num(designId)];
    if (linked) return partDesignName(teamKey, num(partId), Math.max(1, num(linked.final_version) || num(linked.version)), year);
    var list = progsByPart[num(partId)] || [];
    if (!list.length) return null;
    var ids = idsByPart[num(partId)] || [];
    var idx = ids.indexOf(num(designId));
    var pr = idx >= 0 ? (list[idx] || list[list.length - 1]) : list[list.length - 1];
    return partDesignName(teamKey, num(partId), Math.max(1, num(pr.final_version) || num(pr.version)), year);
  };
}
// Research converts CFD/WTH + time into CAR KNOWLEDGE about an existing part.
// Knowledge is NOT gained from designing/building parts â€” only from laps on the
// car and from researching existing parts. One unit of effort (1 CFD MAU, or
// 10 WTH hours, or 4 weeks) yields 150 laps-equivalent knowledge points; full
// knowledge is 500 team-laps, so an effort-4 programme fully reveals a part.
var RESEARCH_TUNE = {
  wthPerCfd: 10,                 // 10 WTH hours â‰ˆ 1 CFD MAU (same as design)
  weeksPerCfd: 4,                // 4 research weeks â‰ˆ 1 CFD MAU
  dimish: 0.5,                   // shared diminishing curve (2x effort = 1.41x knowledge)
  knowledgePerEffort: 150        // laps-equivalent knowledge per unit of effort^0.5
};
var PART_SKILL_KEY = { 3: 'Chassis', 4: 'FrontWingAndNose', 5: 'RearWing', 6: 'SidePods', 7: 'FloorAndDiffuser', 8: 'Suspension' };
var STAT_AERO_KEY = { 0: 'AirflowManagement', 1: 'Sensitivity', 3: 'DRS', 4: 'Drag', 5: 'Cooling', 7: 'LowSpeedDownforce', 8: 'MediumSpeedDownforce', 9: 'HighSpeedDownforce' };
var DESIGN_FACILITY_TYPES = [2, 3, 5, 6, 7, 8]; // Design Centre, Factory (manufacturing), Wind Tunnel, CFD Sim, Suspension Sim, Car Part Test Centre

async function teamDesignContext(teamId) {
  var staff = await pg('GET', 'team_staff', { team_id: 'eq.' + teamId, select: 'stats' });
  var partSkills = {}, aeroSkills = {};
  staff.forEach(function (s) {
    var st = s.stats || {};
    Object.keys(PART_SKILL_KEY).forEach(function (pt) {
      var key = PART_SKILL_KEY[pt];
      if (st[key] != null) partSkills[pt] = num(st[key]);
    });
    Object.keys(STAT_AERO_KEY).forEach(function (sid) {
      var key = STAT_AERO_KEY[sid];
      if (st[key] != null) aeroSkills[sid] = num(st[key]);
    });
  });
  var fac = await pg('GET', 'team_facilities', { team_id: 'eq.' + teamId, building_type: 'in.(' + DESIGN_FACILITY_TYPES.join(',') + ')', select: 'building_type,building_name,level' });
  var facLevels = 0, facilities = {};
  fac.forEach(function (f) { facLevels += num(f.level); facilities[str(f.building_name)] = num(f.level); });
  var fitted = await pg('GET', 'team_part_stats', { team_id: 'eq.' + teamId, select: PART_STAT_SELECT });
  return { partSkills: partSkills, aeroSkills: aeroSkills, facLevels: facLevels, facilities: facilities, fitted: fitted };
}

/** Resolve a team's chosen ready design as the actual baseline, not just its mileage. */
async function designContextForBase(teamId, partId, designId) {
  var ctx = await teamDesignContext(teamId);
  if (!num(designId)) return ctx;
  var base = await pg('GET', 'team_part_stats', { team_id: 'eq.' + teamId, part_type: 'eq.' + partId, design_id: 'eq.' + num(designId), select: PART_STAT_SELECT + ',design_id,day_completed' });
  if (base.length) {
    var team = teamById((await teamsCache()).byId, teamId);
    var today = await partsToday(team ? team.series : 'F1');
    var completedDay = num(base[0].day_completed);
    if (!(completedDay > 0) || completedDay > serialDay(today)) return null;
    // A fitted/imported design is a valid base, but it must replace that part
    // in the context. Returning the current fitted context here made every
    // base selection produce the same estimate.
    var baseStats = {};
    PART_STAT_COLUMNS.forEach(function (column) { baseStats[column[1]] = base[0][column[0]]; });
    ctx.fitted = substitutePart(ctx.fitted, partId, baseStats);
    return ctx;
  }
  var rows = await pg('GET', 'part_designs', { team_id: 'eq.' + teamId, design_id: 'eq.' + num(designId), select: '*' });
  var d = rows[0];
  if (!d || (num(d.part_id) !== partId && num(d.part_type) !== partId)
      || ['designed', 'tested', 'introduced'].indexOf(str(d.status)) === -1) return null;
  ctx.fitted = substitutePart(ctx.fitted, partId, d.stats || {});
  return ctx;
}

/** ONE shared development curve for CFD + WTH + time. Total effort (normalised
 *  to CFD MAu) goes through a sublinear curve with NO cap: more is always
 *  better but 2x effort is not 2x better, and CFD/WTH/time combine (not add). */
function devEffect(cfd, wth, weeks) {
  var effort = num(cfd) + num(wth) / DESIGN_TUNE.wthPerCfd + num(weeks) / DESIGN_TUNE.weeksPerCfd;
  return Math.pow(Math.max(0, effort), DESIGN_TUNE.devDiminish);
}

/** Derive a designed part's stat values (real raw scale) + per-stat variance.
 *  Built from the team's real staff + facilities + the CFD/WTH/time development
 *  curve, all as flat PERCENTAGES on the current fitted part (the expertise
 *  base). Focus sliders use the real F1M23/24 formula (15% Ã— (1âˆ’(stat%Ã·100)Â²)
 *  self effect + cross-stat matrix). Each stat's TRUE value is seeded per part
 *  (partStatSeed) inside its uncertainty band â€” only the band ships to clients.
 *  Stat 15 (durability â†’ part life / weight) responds ONLY to weight focus. */
function deriveDesignStats(ctx, part, cfd, wth, weeks, focus, teamSeed, k) {
  var stats = {}, lo = {}, hi = {};
  var partType = num(part.part_id);
  var matrix = (part.config && part.config.matrix) || {};
  var fac = ctx.facilities || {};
  var dc = num(fac['Design Centre']), cptc = num(fac['Car Part Test Centre']), susp = num(fac['Suspension Simulator']);
  var skillKey = PART_SKILL_KEY[partType];
  var partSkill = skillKey && ctx.partSkills[partType] != null ? num(ctx.partSkills[partType]) : 0;
  var staffPart = pClamp(partSkill, 0, 100) * DESIGN_TUNE.staffPctPerPoint;
  var devPct = devEffect(cfd, wth, weeks) * DESIGN_TUNE.devPctScale;
  function focusOf(sid) { return focus && focus[sid] != null ? pClamp(num(focus[sid]), 0, 1) : 0.5; }
  function focusMod(sid) {
    var m = 0;
    Object.keys(matrix).forEach(function (srcId) {
      var row = matrix[srcId];
      if (row && row[sid] !== undefined) m += num(row[sid]) * (2 * focusOf(srcId) - 1);
    });
    return m;
  }
  var fittedRow = null;
  ctx.fitted.forEach(function (r) { if (num(r.part_type) === num(partType)) fittedRow = r; });
  if (!fittedRow) return { stats: stats, lo: lo, hi: hi };
  PART_STAT_COLUMNS.forEach(function (c) {
    var statId = c[1], col = c[0];
    var fittedVal = fittedRow[col];
    if (fittedVal == null) return;
    var value;
    if (statId === 15) {
      var mod15 = (focusOf(15) - 0.5) * 2;
      value = num(fittedVal) * (1 + mod15 * DESIGN_TUNE.weightFocusStrength);
    } else {
      var aeroKey = STAT_AERO_KEY[statId];
      var aeroSkill = aeroKey && ctx.aeroSkills[statId] != null ? num(ctx.aeroSkills[statId]) : 0;
      var staffPct = staffPart + pClamp(aeroSkill, 0, 100) * DESIGN_TUNE.staffPctPerPoint;
      var facPct = dc * DESIGN_TUNE.designCentrePctPerLevel;
      if (partType === 8) facPct += susp * DESIGN_TUNE.suspensionSimPctPerLevel;
      if (statId === 3 || statId === 4 || statId === 5) facPct += cptc * DESIGN_TUNE.testCentrePctPerLevel;
      // Real slider formula: the max adjustment falls off as the stat's own
      // value rises (15% at 0% â†’ 0% at 100%), so focus is powerful on weak
      // stats and marginal on already-strong ones.
      var falloff = 1 - Math.pow(pClamp(num(fittedVal) / 1000, 0, 1), 2);
      var focusPct = focusMod(statId) * DESIGN_TUNE.focusMaxSelf * falloff;
      // Knowledge of the fitted part makes the NEXT part of this type better
      // (a flat % lift on the base), on a bell curve that never reaches 100%
      // within a season. It does NOT narrow this part's own uncertainty band.
      var knowledgePct = pClamp(num(k) || 0, 0, 1) * DESIGN_TUNE.knowledgeBoostPct;
      value = num(fittedVal) * (1 + knowledgePct + staffPct + facPct + devPct + focusPct);
    }
    // TRUE value is seeded within the uncertainty band (server-side only); the
    // band is centred on it and the client sees the band, never the value.
    var range = value * DESIGN_TUNE.variancePct;
    var seed = partStatSeed(teamSeed || 0, partType, statId);
    var trueVal = value * (1 + seed * DESIGN_TUNE.variancePct);
    stats[statId] = pRound(trueVal, 3);
    lo[statId] = pRound(trueVal - range, 3);
    hi[statId] = pRound(trueVal + range, 3);
  });
  return { stats: stats, lo: lo, hi: hi };
}

/** Car performance from a set of part rows (same real F1M 2024 math). */
function carFromPartRows(partRows) {
  var raw = {};
  partRows.forEach(function (s) {
    PART_STAT_COLUMNS.forEach(function (c) {
      var statId = c[1], v = s[c[0]];
      if (v == null) return;
      var f = PSF_2024[statId] ? PSF_2024[statId][s.part_type] : undefined;
      if (f == null) return;
      raw[statId] = (raw[statId] || 0) + num(v) * f;
    });
  });
  raw[1500] = (20000 - (raw[15] || 0)) / 20;
  var computed = {};
  CAR_STATS_2024.forEach(function (cs) {
    var tot = 0; Object.keys(cs.contrib).forEach(function (v) { tot += cs.contrib[v]; });
    var calc = 0;
    Object.keys(cs.contrib).forEach(function (v) { calc += (cs.contrib[v] / tot) * (raw[v] || 0) / 1000; });
    computed[cs.key] = calc * (cs.bounds[1] - cs.bounds[0]) + cs.bounds[0];
  });
  computed.extraWeight = ((raw[15] || 0) * 2) / 1000;
  computed.partLife = ((raw[15] || 0) / 10000) * 6.0;
  return computed;
}

function substitutePart(fitted, partType, stats) {
  return fitted.map(function (r) {
    if (num(r.part_type) !== num(partType)) return r;
    var out = Object.assign({}, r);
    PART_STAT_COLUMNS.forEach(function (c) {
      var statId = c[1], col = c[0];
      if (stats[statId] != null) out[col] = stats[statId];
    });
    return out;
  });
}

/** Projected car impact VIEW for a designed part: ONLY the current uncertain
 *  delta range per car row (lo/hi). The true improvement, the raw designed
 *  stats and the variance all stay on the server. The band is seeded "not
 *  exactly middle" so its midpoint is not the true delta, and it narrows as
 *  knowledge (laps on the part) grows. */
function designImpactView(fitted, design, k, rowSeedFn) {
  var fittedCar = carFromPartRows(fitted);
  var mid = carFromPartRows(substitutePart(fitted, design.part_type, design.stats));
  var loCar = carFromPartRows(substitutePart(fitted, design.part_type, design.stats_lo));
  var hiCar = carFromPartRows(substitutePart(fitted, design.part_type, design.stats_hi));
  var out = {};
  CAR_STATS_2024.forEach(function (cs, idx) {
    var key = cs.key;
    var dMid = mid[key] - fittedCar[key];
    var dLo = loCar[key] - fittedCar[key];
    var dHi = hiCar[key] - fittedCar[key];
    var band = Math.abs(dHi - dLo) * (1 - pClamp(num(k), 0, 1));
    var centre = (rowSeedFn ? rowSeedFn(key, idx) : 0) * band * 0.5;
    out[key] = { lo: pRound(dMid + centre - band / 2, 4), hi: pRound(dMid + centre + band / 2, 4) };
  });
  ['extraWeight', 'partLife'].forEach(function (key, idx) {
    var dMid = mid[key] - fittedCar[key];
    var dLo = loCar[key] - fittedCar[key];
    var dHi = hiCar[key] - fittedCar[key];
    var band = Math.abs(dHi - dLo) * (1 - pClamp(num(k), 0, 1));
    var centre = (rowSeedFn ? rowSeedFn(key, idx + 20) : 0) * band * 0.5;
    out[key] = { lo: pRound(dMid + centre - band / 2, 3), hi: pRound(dMid + centre + band / 2, 3) };
  });
  return out;
}

async function driverOptimizationEnabled() {
  return (await siteFeatureFlags()).car_optimization === true;
}
var DRIVER_OPT_ATTRIBUTES = ['cornering', 'braking', 'reactions', 'accuracy', 'control', 'smoothness', 'overtaking', 'defending'];
async function optimizationSeats(teamId, today) {
  var year = Number(str(today).slice(0, 4));
  var contracts = await pg('GET', 'Contracts', { team_id: 'eq.' + teamId, select: 'driver_id,driver_name,seat,from_year,till_year' });
  var candidates = [];
  for (var seat = 1; seat <= 2; seat++) {
    var matches = contracts.filter(function (c) { return num(c.seat) === seat && c.from_year != null && c.till_year != null && num(c.from_year) <= year && num(c.till_year) >= year; });
    var possible = [];
    for (var i = 0; i < matches.length; i++) {
      var contract = matches[i];
      var rows = contract.driver_id ? await pg('GET', 'Drivers', { driver_id: 'eq.' + num(contract.driver_id) }) : await pg('GET', 'Drivers', { full_name: 'eq.' + str(contract.driver_name) });
      if (rows.length !== 1 || !num(rows[0].driver_id)) continue;
      var values = DRIVER_OPT_ATTRIBUTES.map(function (key) { var v = rows[0][key]; return v === null || v === '' || v === undefined ? NaN : Number(v); });
      if (values.some(function (v) { return !Number.isFinite(v) || v < 0 || v > 100; })) continue;
      var mean = values.reduce(function (a, b) { return a + b; }, 0) / values.length;
      var driver = { driverId: num(rows[0].driver_id), name: str(rows[0].full_name), profile: values.map(function (v) { return (v - mean) / 100; }) };
      if (!possible.some(function (d) { return d.driverId === driver.driverId; })) possible.push(driver);
    }
    candidates.push(possible);
  }
  var pairs = [];
  candidates[0].forEach(function (one) { candidates[1].forEach(function (two) { if (one.driverId !== two.driverId) pairs.push([one, two]); }); });
  return pairs.length ? pairs[0] : null;
}
async function optimizationRoster(teamId, today) {
  var year = Number(str(today).slice(0, 4));
  var contracts = await pg('GET', 'Contracts', { team_id: 'eq.' + teamId, select: 'driver_id,driver_name,seat,from_year,till_year' });
  var ids = {};
  contracts.filter(function(c) { return c.from_year != null && c.till_year != null && num(c.from_year) <= year && num(c.till_year) >= year; }).forEach(function(c) { if (num(c.driver_id)) ids[num(c.driver_id)] = true; });
  var roster = [];
  for (var id of Object.keys(ids)) {
    var rows = await pg('GET', 'Drivers', { driver_id: 'eq.' + num(id) });
    if (rows.length !== 1) continue;
    var values = DRIVER_OPT_ATTRIBUTES.map(function(key) { var v=rows[0][key]; return v==null||v===''?NaN:Number(v); });
    if (values.some(function(v) { return !Number.isFinite(v)||v<0||v>100; })) continue;
    var mean=values.reduce(function(a,b){return a+b;},0)/values.length;
    roster.push({ id:num(id), name:str(rows[0].full_name), profile:values.map(function(v){return (v-mean)/100;}) });
  }
  return roster;
}
function optimizationWeights(value) {
  if (!Array.isArray(value) || value.length !== 3 || value.some(function (v) { return typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1; })) return null;
  var sum = value.reduce(function (a, b) { return a + b; }, 0);
  return Math.abs(sum - 1) <= 1e-6 ? value.map(function (v) { return v / sum; }) : null;
}
// Vertical distance from the simulated optimum: 100% at the top, 90% on
// the driver edge. Horizontal movement changes preference, not this factor.
function optimizationPerformance(weights) {
  var valid = optimizationWeights(weights);
  if (!valid) throw new Error('invalid_optimization');
  return 0.9 + 0.1 * valid[2];
}
// Attribute combinations are an initial tuning model, not game telemetry.
// Opposing attributes make driver allocation differences produce tradeoffs.
var OPTIMIZATION_TRAITS = {
  0: [0, 3], 1: [0, 3], 2: [4, 2], 3: [6, 7], 4: [6, 7],
  5: [4, 2], 7: [0, 3], 8: [0, 3], 9: [0, 3], 13: [0, 3]
};
function optimizationStatFactor(snapshot, statId) {
  var weights = optimizationWeights(snapshot && snapshot.weights);
  if (!weights || !snapshot.seats || snapshot.seats.length !== 2) throw new Error('invalid_optimization');
  var pair = OPTIMIZATION_TRAITS[statId];
  if (!pair) return 1;
  var first = snapshot.focusProfiles && snapshot.focusProfiles[0] || snapshot.seats[0].profile;
  var second = snapshot.focusProfiles && snapshot.focusProfiles[1] || snapshot.seats[1].profile;
  if (!Array.isArray(first) || !Array.isArray(second) || first.length !== 8 || second.length !== 8 || first.concat(second).some(function (n) { return typeof n !== 'number' || !Number.isFinite(n); })) throw new Error('invalid_optimization');
  var differences = Object.keys(OPTIMIZATION_TRAITS).map(function (key) {
    var p = OPTIMIZATION_TRAITS[key];
    return (first[p[0]] - first[p[1]]) - (second[p[0]] - second[p[1]]);
  });
  var max = Math.max.apply(null, differences.map(function (n) { return Math.abs(n); }));
  var contrast = (first[pair[0]] - first[pair[1]]) - (second[pair[0]] - second[pair[1]]);
  return optimizationPerformance(weights) * (1 + (max > 0 ? 0.05 * (weights[0] - weights[1]) * contrast / max : 0));
}
function applyOptimizationToDesign(design, snapshot, basePart) {
  if (!basePart) throw new Error('optimization_base_missing');
  // Scale the design's change relative to its selected base, not its entire
  // raw stat. This keeps 90% of a gain rather than discarding 10% of the car.
  ['stats', 'stats_lo', 'stats_hi'].forEach(function (key) {
    var stats = design[key] || {};
    Object.keys(stats).forEach(function (sid) {
      var column = PART_STAT_COLUMNS.filter(function (c) { return c[1] === Number(sid); })[0];
      if (column && basePart[column[0]] != null && ((Number(sid) >= 0 && Number(sid) <= 10) || Number(sid) === 13)) {
        var baseline = num(basePart[column[0]]);
        var factor = optimizationStatFactor(snapshot, Number(sid));
        stats[sid] = pRound(baseline + (num(stats[sid]) - baseline) * factor, 3);
      }
    });
  });
  return design;
}
async function optimizationForDesign(teamId, designId) {
  if (!designId) return null;
  var rows = await pg('GET', 'part_driver_optimization_private', { team_id: 'eq.' + teamId, design_id: 'eq.' + designId, select: 'snapshot' });
  return rows.length ? rows[0].snapshot : null;
}

async function partsCatalog(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team) return { ok: false, error: 'no_team' };
  if (team.series !== 'F1') return { ok: false, error: 'not_an_f1_team', series: team.series };
  
  // Reconcile development only if the league clock advanced since last load.
  // We do this lazily: check for due programmes first; only run the full pass if needed.
  var today = await partsToday('F1');
  if (today) {
    try {
      var cal = await partsCalendar();
      var hasDueProgs = false;
      var byRound = {};
      cal.forEach(function (c) { byRound[num(c.round)] = str(c.race_date).slice(0, 10); });
      var progs = await pg('GET', 'part_dev_programs', { status: 'in.(developing,tested)', select: '*' });
      for (var i = 0; i < progs.length; i++) {
        var pr = progs[i];
        var sd = str(pr.start_date);
        var raceDate = byRound[num(pr.target_race)];
        var anchored = raceDate && /^\d{4}-\d{2}-\d{2}$/.test(raceDate) && sd && /^\d{4}-\d{2}-\d{2}$/.test(sd);
        var readyDate = anchored ? shiftDate(raceDate, -4) : null;
        if (anchored && daysBetween(readyDate, today) >= 0) {
          hasDueProgs = true;
          break;
        }
      }
      // If we found due programmes, run the full pass; otherwise skip (date hasn't advanced enough)
      if (hasDueProgs) {
        try { await completeExpiredDevs(); } catch (e) { console.error('partsCatalog dev pass', e && e.message); }
      }
    } catch (e) { console.error('partsCatalog calendar lookup failed', e && e.message); }
  }
  
  var catalog = await pg('GET', 'part_catalog', { series: 'eq.F1', select: '*' });
  var meta = await pg('GET', 'part_stat_meta', { select: '*' });
  var carRows = await carView(team.teamId);
  var calendar = await partsCalendar();
  var today = await partsToday(team.series);
  var allowance = await partsStandingResources(team.teamId);
  var resources = await partsResources(team.teamId);
  var teamState = {};
  await recomputeTeamPartLaps(team.teamId);
  var tps = await pg('GET', 'team_part_state', { team_id: 'eq.' + team.teamId, select: '*' });
  tps.forEach(function (r) { teamState[r.part_id] = { baselines: r.baselines || {}, fitted: !!r.fitted, laps_completed: num(r.laps_completed) || 0, equipped_at: str(r.equipped_at) || null }; });
  var devRows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + team.teamId, select: '*' });
  var outDev = {};
  var devList = [];
  devRows.forEach(function (d) {
    var prog = {
      program_id: num(d.program_id), part_id: num(d.part_id), design_id: d.design_id != null ? num(d.design_id) : null,
      status: str(d.status), focus: d.focus || {}, focus_share: num(d.focus_share) != null ? num(d.focus_share) : 50,
      name: str(d.name) || null, version: num(d.version) || 0, revision: num(d.revision) || 1, final_version: d.final_version != null ? num(d.final_version) : null, note: str(d.note) || null,
      cfd_alloc: num(d.cfd_alloc), wth_alloc: num(d.wth_alloc),
      target_race: d.target_race != null ? num(d.target_race) : null, target_weeks: num(d.target_weeks),
      base_design_id: d.base_design_id != null ? num(d.base_design_id) : null,
      weeks_elapsed: num(d.weeks_elapsed), extend_count: num(d.extend_count),
      aero_test: d.aero_test || null, correlation_mod: d.correlation_mod != null ? num(d.correlation_mod) : null,
      actual: d.actual != null ? num(d.actual) : null, started_at: str(d.started_at) || null, start_date: str(d.start_date) || null
    };
    outDev[String(d.program_id)] = prog;
    devList.push(prog);
  });
  var dilution = await partsDilution(team.teamId);
  var activeProgs = await partsActivePrograms(team.teamId);
  var researchRows = [];
  try { researchRows = await pg('GET', 'part_research', { team_id: 'eq.' + team.teamId, select: '*' }); } catch (e) { /* table not created yet */ }
  var outResearch = {};
  researchRows.forEach(function (r) {
    outResearch[r.part_id] = {
      status: str(r.status), focus: r.focus || {}, cfd_alloc: num(r.cfd_alloc), wth_alloc: num(r.wth_alloc),
      target_weeks: num(r.target_weeks), weeks_elapsed: num(r.weeks_elapsed)
    };
  });
  var orderRows = [];
  try { orderRows = await pg('GET', 'part_orders', { team_id: 'eq.' + team.teamId, select: '*', order: 'order_id.asc' }); } catch (e) { /* table not created yet */ }
  var invRows = [];
  try { invRows = await pg('GET', 'part_inventory', { team_id: 'eq.' + team.teamId, select: '*', order: 'inventory_id.asc' }); } catch (e) { /* table not created yet */ }
  var outOrders = orderRows.map(function (o) {
    return {
      order_id: num(o.order_id), part_id: num(o.part_id), design_id: o.design_id != null ? num(o.design_id) : null,
      name: str(o.name) || null, status: str(o.status), quantity: num(o.quantity) || 1, build_days: num(o.build_days),
      build_total_days: num(o.build_total_days), cost: num(o.cost),
      start_date: str(o.start_date) || null, completion_date: str(o.completion_date) || null
    };
  });
  var outInventory = invRows.map(function (i) {
    return {
      inventory_id: num(i.inventory_id), part_id: num(i.part_id),
      design_id: i.design_id != null ? num(i.design_id) : null,
      name: str(i.name) || null,
      allocated_to: i.allocated_to != null ? num(i.allocated_to) : null
    };
  });
  // Virtual part designs: for each catalog part, ship a LOCAL model the client
  // evaluates instantly on slider changes (no round-trip): the reference
  // uncertain impact range at neutral focus/0 effort + per-row shift
  // coefficients for each focus stat and the shared CFD/WTH/time development
  // curve. The true designed-part stats and staff quality never leave the
  // server; facility levels DO ship (visible to the player).
  var dctx = await teamDesignContext(team.teamId);
  var teamSeed = hashParts(dctx.fitted);
  var partLaps = {};
  Object.keys(teamState).forEach(function (pid) { partLaps[num(pid)] = num(teamState[pid].laps_completed) || 0; });
  // The team's actual part designs live in team_part_stats (one row per part,
  // each with its own design_id and stat values). These are what a TP can
  // manufacture into physical copies.
  var tpsRows = [];
  try { tpsRows = await pg('GET', 'team_part_stats', { team_id: 'eq.' + team.teamId, select: '*' }); } catch (e) { /* table not present */ }
  var year = num(String(today || '').slice(0, 4)) || 2024;
  var completedThrough = serialDay(today);
  var catNames = {};
  catalog.forEach(function (c) { catNames[num(c.part_id)] = str(c.name); });
  var designsList = [];
  tpsRows.forEach(function (r) {
    var pt = num(r.part_type);
    if (pt < 3 || pt > 8) return; // engine/ERS/gearbox aren't designed parts
    if (num(r.day_completed) <= 0 || num(r.day_completed) > completedThrough) return; // only designs that have actually completed
    designsList.push({ design_id: num(r.design_id), part_id: pt, part_name: str(r.part_name), name: partDesignName(team.teamKey, pt, 1, year), status: 'designed', introduced: true, quantity: num(r.quantity) || 0, note: str(r.note) || null, source: 'fitted' });
  });
  // Developed designs (finished + ready dev programs) are also manufacturable:
  // their copies live on the part_designs row and building more adds to that
  // row's quantity. Only ready designs (not scrapped/designing) are listed.
  var desRows = [];
  try { desRows = await pg('GET', 'part_designs', { team_id: 'eq.' + team.teamId, select: '*' }); } catch (e) {}
  // Each developed design row is named after ITS OWN programme version.
  var devNameFor = devDesignNamer(team.teamKey, devRows, desRows, year);
  desRows.forEach(function (d) {
    var pt = num(d.part_id);
    if (pt < 3 || pt > 8) return;
    var st = str(d.status);
    if (st === 'scrapped' || st === 'designing') return;
    if (d.introduced === false && st !== 'designed' && st !== 'tested') return; // not ready yet
    var dup = designsList.some(function (x) { return num(x.design_id) === num(d.design_id); });
    if (dup) return;
    designsList.push({ design_id: num(d.design_id), part_id: pt, part_name: catNames[pt] || ('Part ' + pt), name: devNameFor(pt, d.design_id) || ('Design #' + num(d.design_id)), status: st, introduced: d.introduced !== false, quantity: num(d.quantity) || 0, note: str(d.note) || null, source: 'developed' });
  });
  // Laps each design has actually covered (fitted windows), so the console can
  // show the team's real knowledge per design — not just the newest one.
  var baseDesignByPart = await baseDesignByPartFor(team.teamId);
  var dl = await designLapsForTeam(team.teamId, calendar, baseDesignByPart);
  designsList.forEach(function (d) { d.laps = num(dl.laps[num(d.part_id) + ':' + num(d.design_id)]) || 0; });
  var designs = {};
  catalog.forEach(function (part, idx) {
    var k = knowledgeFromLaps(partLaps[part.part_id] || 0);
    designs[part.part_id] = buildDesignModel(dctx, part, teamSeed, idx, k);
  });
  var teamRow = teamById((await teamsCache()).byId, team.teamId);
  var optimizationEnabled = await driverOptimizationEnabled();
  var optimizationDrivers = optimizationEnabled ? await optimizationSeats(team.teamId, today) : null;
  var optimizationRosterData = optimizationEnabled ? await optimizationRoster(team.teamId, today) : [];
  return {
    ok: true, series: team.series, teamKey: team.teamKey, teamId: team.teamId,
    position: allowance.position, resources: { cfd: resources.cfd, wth: resources.wth },
    today: today, catalog: catalog, meta: meta, carView: carRows, calendar: calendar,
    teamState: teamState, dev: outDev, devList: devList, devDilution: dilution, activeProgramCount: activeProgs.length,
    designs: designs, designsList: designsList, facilities: dctx.facilities, fittedDesign: dl.fittedDesign,
    teamColors: { primary: teamRow ? str(teamRow.c1) : null, secondary: teamRow ? str(teamRow.c2) : null },
    admin: ctx.role === 'admin',
    driverOptimization: optimizationEnabled ? { enabled: true, drivers: optimizationRosterData.map(function(d) { return {id:d.id,name:d.name}; }) } : { enabled: false },
    research: outResearch, orders: outOrders, inventory: outInventory
  };
}

/** Rebuild ONE part's local design model on a chosen base design, so picking a
 *  different design to base a new part on immediately re-estimates the car
 *  performance impact (the knowledge of that design sets the uncertainty). */
async function partsDesignModel(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var partId = num(p.partId);
  if (!partId) return { ok: false, error: 'missing_fields' };
  var catalog = await pg('GET', 'part_catalog', { series: 'eq.F1', select: '*' });
  var idx = -1;
  catalog.forEach(function (c, i) { if (num(c.part_id) === partId) idx = i; });
  if (idx < 0) return { ok: false, error: 'part_not_found' };
  var part = catalog[idx];
  var laps = 0;
  var baseDesignId = num(p.baseDesignId);
  if (baseDesignId) {
    var dl = await designLapsForTeam(team.teamId, await partsCalendar(), await baseDesignByPartFor(team.teamId));
    laps = dl.laps[partId + ':' + num(baseDesignId)] != null ? num(dl.laps[partId + ':' + num(baseDesignId)]) : 0;
  } else {
    var tps = await pg('GET', 'team_part_state', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, select: 'laps_completed' });
    laps = tps[0] ? num(tps[0].laps_completed) : 0;
  }
  var dctx = await designContextForBase(team.teamId, partId, baseDesignId);
  if (!dctx) return { ok: false, error: 'design_not_found' };
  var optimization = null;
  if (p.driverOptimization != null) {
    if (!(await driverOptimizationEnabled())) return { ok: false, error: 'optimization_disabled' };
    var weights = optimizationWeights(p.driverOptimization.weights);
    var roster = await optimizationRoster(team.teamId, await partsToday(team.series));
    var ids = p.driverOptimization.driverIds;
    if (!weights || !Array.isArray(ids) || ids.length !== 2 || num(ids[0]) === num(ids[1])) return { ok: false, error: 'optimization_drivers_unavailable' };
    var chosen = ids.map(function(id) { return roster.filter(function(d) { return d.id === num(id); })[0]; });
    if (!chosen[0] || !chosen[1]) return { ok: false, error: 'optimization_drivers_unavailable' };
    optimization = { weights: weights, seats: chosen.map(function(d) { return { driverId:d.id, profile:d.profile }; }) };
  }
  return {
    ok: true, partId: partId, baseDesignId: baseDesignId || null, laps: laps,
    model: buildDesignModel(dctx, part, hashParts(dctx.fitted), idx, knowledgeFromLaps(laps), optimization)
  };
}

/** Real game conversion: raw part stat â†’ display unit (Save Viewer
 *  valueToUnitValue). The client shows the REAL fitted part stat and its REAL
 *  shifts in these units â€” no invented baselines. */
function statDisplayValue(statId, rawValue) {
  var x = num(rawValue);
  switch (num(statId)) {
    case 0: case 1: case 2: case 3: case 4: case 5: case 13: return x / 10;
    case 6: case 10: return 90 + x / 1000 * 10;
    case 7: return 0.002 * x + 3;
    case 8: return 0.002 * x + 5;
    case 9: return 0.001 * x + 7;
    case 11: return 85 - x / 1000 * 20;
    case 12: return 70 + x / 1000 * 15;
    case 14: return 85 + x / 1000 * 15;
    case 15: return 40 + x / 1000 * 30;
    default: return x;
  }
}

/** Local design model for one part: reference ranges (neutral focus, 0 hours)
 *  + per-row midpoint shift coefficients for each focus stat and for CFD/WTH
 *  at full allocation, plus the REAL per-stat display view (fitted value and
 *  focus/CFD/WTH shifts). The client applies the shifts locally with
 *  diminishing returns. Truth (true stats/base) never ships. */
function buildDesignModel(dctx, part, teamSeed, idx, k, optimization) {
  var partType = num(part.part_id);
  var matrix = (part.config && part.config.matrix) || {};
  var refFocus = { 15: 0.5 };
  Object.keys(matrix).forEach(function (sid) { refFocus[sid] = 0.5; });
  function derive(focus, cfd, wth, weeks) {
    var d = deriveDesignStats(dctx, part, cfd, wth, weeks, focus, teamSeed, k);
    if (optimization) {
      var base = dctx.fitted.filter(function (row) { return num(row.part_type) === partType; })[0];
      var adjusted = { stats: d.stats, stats_lo: d.lo, stats_hi: d.hi };
      applyOptimizationToDesign(adjusted, optimization, base);
    }
    return d;
  }
  function impactOf(d) {
    return designImpactView(dctx.fitted, { part_type: partType, stats: d.stats, stats_lo: d.lo, stats_hi: d.hi }, k,
      function (key, i) { return carRowSeed(teamSeed, i + idx * 40); });
  }
  function midOf(view, rowKey) { return (view[rowKey].lo + view[rowKey].hi) / 2; }
  var dRef = derive(refFocus, 0, 0, 0);
  var ref = impactOf(dRef);
  // Per-stat display view: real fitted value (display units) + shifts.
  var fittedRow = null;
  dctx.fitted.forEach(function (r) { if (num(r.part_type) === partType) fittedRow = r; });
  var statView = {};
  if (fittedRow) {
    PART_STAT_COLUMNS.forEach(function (c) {
      var statId = c[1], col = c[0];
      if (fittedRow[col] == null) return;
      var raw = num(fittedRow[col]);
      var w = PART_STAT_START_W * (1 - k) + PART_STAT_KNOWN_W * k;
      statView[statId] = {
        fitted: pRound(statDisplayValue(statId, raw), 3),
        lo: pRound(statDisplayValue(statId, raw * (1 - w)), 3),
        hi: pRound(statDisplayValue(statId, raw * (1 + w)), 3),
        focusShift: {}, devShift: 0
      };
    });
  }
  var focusSens = {};
  Object.keys(refFocus).forEach(function (sid) {
    var f1 = Object.assign({}, refFocus); f1[sid] = 1;
    var f0 = Object.assign({}, refFocus); f0[sid] = 0;
    var d1 = derive(f1, 0, 0, 0), d0 = derive(f0, 0, 0, 0);
    var c1 = impactOf(d1), c0 = impactOf(d0);
    var perRow = {};
    Object.keys(ref).forEach(function (rowKey) {
      perRow[rowKey] = pRound(midOf(c1, rowKey) - midOf(c0, rowKey), 4);
    });
    focusSens[sid] = perRow;
    Object.keys(statView).forEach(function (tStat) {
      if (d1.stats[tStat] != null && d0.stats[tStat] != null) {
        statView[tStat].focusShift[sid] = pRound(statDisplayValue(tStat, d1.stats[tStat]) - statDisplayValue(tStat, d0.stats[tStat]), 3);
      }
    });
  });
  // Single development coefficient: shift per 1.0 devEffect (effort = 1).
  var dDev = derive(refFocus, 1, 0, 0);
  var devSens = {};
  Object.keys(ref).forEach(function (rowKey) {
    devSens[rowKey] = pRound(midOf(impactOf(dDev), rowKey) - midOf(ref, rowKey), 4);
  });
  Object.keys(statView).forEach(function (tStat) {
    if (dDev.stats[tStat] != null) statView[tStat].devShift = pRound(statDisplayValue(tStat, dDev.stats[tStat]) - statDisplayValue(tStat, dRef.stats[tStat]), 3);
  });
  return {
    car: ref,
    model: {
      focus: focusSens, dev: devSens,
      wthPerCfd: DESIGN_TUNE.wthPerCfd, weeksPerCfd: DESIGN_TUNE.weeksPerCfd, devDiminish: DESIGN_TUNE.devDiminish,
      stats: statView
    }
  };
}

/** Laps a programme's chosen base design has covered (null = fall back to the
 *  fitted part state). A design that was never fitted carries no knowledge. */
async function baseLapsForDesign(teamId, calendar, partId, baseDesignId) {
  var id = num(baseDesignId);
  if (!id) return null;
  var dl = await designLapsForTeam(teamId, calendar, await baseDesignByPartFor(teamId));
  var k = num(partId) + ':' + id;
  return dl.laps[k] != null ? num(dl.laps[k]) : 0;
}

/** Compute a designed part's stats (staff + facilities + focus + the shared
 *  CFD/WTH/time curve, each stat seeded within its band) and store them in
 *  part_designs. Used on commit AND on extend/reallocate so "more time / more
 *  CFD improves the part" actually takes effect on the stored design. */
async function preparePartDesign(team, part, cfd, wth, weeks, focus, baseLaps, baseDesignId, optimization) {
  var dctx = await designContextForBase(team.teamId, num(part.part_id), baseDesignId);
  if (!dctx) throw new Error('design_not_found');
  var k;
  if (baseLaps != null) {
    // Knowledge of the design this one is based on.
    k = knowledgeFromLaps(baseLaps);
  } else {
    var lapsRows = await pg('GET', 'team_part_state', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + part.part_id, select: 'laps_completed' });
    k = knowledgeFromLaps(lapsRows[0] ? lapsRows[0].laps_completed : 0);
  }
  var d = deriveDesignStats(dctx, part, cfd, wth, weeks, focus || {}, hashParts(dctx.fitted), k);
  var nowStr = new Date().toISOString();
  var desBody = {
    team_id: team.teamId, part_id: part.part_id, part_type: part.part_id, status: 'designing',
    cfd_alloc: cfd, wth_alloc: wth, stats: d.stats, stats_lo: d.lo, stats_hi: d.hi,
    laps_completed: 0, updated_at: nowStr
  };
  desBody.introduced = false;
  desBody.created_at = nowStr;
  if (optimization) {
    var basePart = dctx.fitted.filter(function (row) { return num(row.part_type) === num(part.part_id); })[0];
    applyOptimizationToDesign(desBody, optimization, basePart);
  }
  return desBody;
}

/** Narrow a resumed design using half the team's current expertise. */
function narrowPartDesign(d, knowledge) {
  var effK = pClamp(num(knowledge) * 0.5, 0, 1);
  var stats = d.stats || {}, lo = d.stats_lo || {}, hi = d.stats_hi || {};
  Object.keys(stats).forEach(function (sid) {
    if (lo[sid] == null || hi[sid] == null) return;
    var value = num(stats[sid]);
    var range = Math.max(0, Math.min(Math.abs(value - num(lo[sid])), Math.abs(num(hi[sid]) - value))) * (1 - effK);
    lo[sid] = pRound(value - range, 3);
    hi[sid] = pRound(value + range, 3);
  });
}

async function partsCommit(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var optimization = null;
  var optimizationEnabled = await driverOptimizationEnabled();
  if (!optimizationEnabled && p.driverOptimization != null) return { ok: false, error: 'optimization_disabled' };
  if (optimizationEnabled) {
    var weights = optimizationWeights(p.driverOptimization && p.driverOptimization.weights);
    if (!weights) return { ok: false, error: 'invalid_optimization' };
    var optimizationDrivers = await optimizationSeats(team.teamId, await partsToday(team.series));
    if (!optimizationDrivers) return { ok: false, error: 'optimization_drivers_unavailable' };
    var roster = await optimizationRoster(team.teamId, await partsToday(team.series));
    var ids = p.driverOptimization.driverIds;
    if (!Array.isArray(ids) || ids.length !== 2 || num(ids[0]) === num(ids[1])) return { ok: false, error: 'optimization_drivers_unavailable' };
    var chosen = ids.map(function(id) { return roster.filter(function(d) { return d.id === num(id); })[0]; });
    if (!chosen[0] || !chosen[1]) return { ok: false, error: 'optimization_drivers_unavailable' };
    optimization = { version: 1, weights: weights, seats: chosen.map(function(d) { return { driverId:d.id, profile:d.profile }; }) };
  }
  var partId = num(p.partId);
  if (!partId) return { ok: false, error: 'missing_fields' };
  var part = await partsPartById('F1', partId);
  if (!part) return { ok: false, error: 'part_not_found' };
  if (part.locked) return { ok: false, error: 'part_locked' };
  var existing = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, select: '*' });
  // "2 versions in development" counts work still to do (developing/delayed) or
  // finished and awaiting introduction (tested). A version already introduced
  // to the car is not in development, so it must not block the next one — this
  // matches the console's own limit check.
  var activeCount = existing.filter(function (r) { return PARTS_LIMIT_STATUSES.indexOf(str(r.status)) !== -1; }).length;
  if (activeCount >= 2) return { ok: false, error: 'two_already_developing' };

  // Part number: the fitted part on the car is version 1 (FW01), so the first
  // developed part is version 2 (FWD02). Scrapped programmes stay in the data
  // and retries use a .rev suffix.
  var maxVer = 1, maxRev = 0;  // fitted part counts as version 1
  existing.forEach(function (r) { maxVer = Math.max(maxVer, num(r.version) || 0); });
  var top = existing.filter(function (r) { return (num(r.version) || 0) === maxVer; });
  var allScrapped = maxVer > 1 && top.length > 0 && top.every(function (r) { return str(r.status) === 'scrapped'; });
  var version, revision;
  if (maxVer <= 1) { version = 2; revision = 1; }
  else if (allScrapped) {
    version = maxVer;
    top.forEach(function (r) { maxRev = Math.max(maxRev, num(r.revision) || 1); });
    revision = maxRev + 1;
  } else { version = maxVer + 1; revision = 1; }
  var pYear = num(String(await partsToday(team.series)).slice(0, 4)) || 2024;
  var pName = programDevName(team.teamKey, partId, version, revision, pYear);

  // Never create the same version twice. A double-click (or a second tab, or a
  // retry after a timeout) used to insert a second identical programme — the
  // team saw "2 buttons on the same part" and paid the design cost twice.
  // The DB also carries a unique key on (team, part, version, revision).
  var clash = existing.filter(function (r) {
    return (num(r.version) || 0) === version && (num(r.revision) || 1) === revision;
  })[0];
  if (clash) return { ok: false, error: 'already_exists', programId: num(clash.program_id) };

  if (!validPartsResources(p)) return { ok: false, error: 'invalid_resources' };
  var cfd = num(p.cfd) || 0, wth = num(p.wth) || 0;
  var targetRace = num(p.targetRace) || 1;
  var now = new Date(await partsToday());
  var cal = await partsCalendar();
  var race = cal.filter(function (c) { return num(c.round) === targetRace; })[0];
  if (!race || !/^\d{4}-\d{2}-\d{2}$/.test(str(race.race_date))) return { ok: false, error: 'race_not_found' };
  if (!(await designContextForBase(team.teamId, partId, p.baseDesignId))) return { ok: false, error: 'design_not_found' };
  var targetWeeks = MIN_DESIGN_WEEKS;
  if (race) {
    // Design time = time to the target race MINUS the time needed to build the
    // part (the same build time a manufacture order takes) with a hard floor of
    // MIN_DESIGN_WEEKS.
    var dctxMfg = await teamDesignContext(team.teamId);
    var facLvl = num(dctxMfg.facilities && dctxMfg.facilities['Factory']) || 1;
    var totalDays = Math.max(0, Math.round((new Date(race.race_date) - now) / (24 * 3600 * 1000)));
    var mfgDays = buildDaysFor(partId, facLvl);
    var designDays = totalDays - mfgDays;
    // Longest whole-week design that still leaves time to manufacture before the
    // race. Floored: the weeks feed `weeks * 7 + mfgDays <= totalDays`, so
    // rounding up would require days that don't exist and falsely reject races.
    targetWeeks = Math.max(MIN_DESIGN_WEEKS, Math.floor(designDays / 7));
    // Only selectable when the whole design (weeks) + manufacturing actually fit
    // before the target race — never let a team pick a race it can't make in time.
    if (targetWeeks * 7 + mfgDays > totalDays) return { ok: false, error: 'target_too_soon', targetRace: targetRace };
  }

  var resources = await partsResources(team.teamId);
  if (cfd > resources.cfd || wth > resources.wth) return { ok: false, error: 'over_resources' };
  var scale = pClampScale(num(part.default_weeks), targetWeeks);
  var designCost = Math.round(num(part.design_cost) * scale);
  var nowStr = new Date().toISOString();
  var startDate = await partsToday(team.series);
  // Generate the designed part (real stat values + per-stat seed + variance)
  // from staff, facilities, the shared CFD/WTH/time curve and the focus
  // sliders, and store it in its own table â€” it does NOT overwrite the fitted
  // part in team_part_stats.
  var design = await preparePartDesign(team, part, cfd, wth, targetWeeks, p.focus || {}, await baseLapsForDesign(team.teamId, cal, num(part.part_id), p.baseDesignId), p.baseDesignId, optimization);
  var body = {
    team_id: team.teamId, part_id: partId, status: 'developing', focus: p.focus || {},
    name: pName, version: version, revision: revision, note: str(p.note || '').slice(0, 200),
    focus_share: p.focusShare != null ? num(p.focusShare) : 50,
    cfd_alloc: cfd, wth_alloc: wth, target_race: targetRace, target_weeks: targetWeeks,
    base_design_id: p.baseDesignId != null ? num(p.baseDesignId) || null : null,
    weeks_elapsed: 0, extend_count: 0, aero_test: null, correlation_mod: null, actual: null,
    started_at: nowStr, start_date: startDate, created_at: nowStr, updated_at: nowStr
  };
  // The budget, CFD/WTH and both rows commit together, or all roll back.
  var created = optimization
    ? await rpc('start_part_development_optimized', { p_team_id: team.teamId, p_cost: designCost, p_design: design, p_program: body, p_snapshot: optimization })
    : await rpc('start_part_development', { p_team_id: team.teamId, p_cost: designCost, p_design: design, p_program: body });
  var result = created[0] || {};
  if (!result.ok) return { ok: false, error: result.error || 'development_failed', designCost: designCost };
  var programId = num(result.program_id);
  try { await logMoney(team.series, team.teamId, null, 'part', 'Development — ' + str(part.name), -designCost, startDate); }
  catch (e) { console.error('development money log', e && e.message); }
  await partsNormalizeFocus(team.teamId);
  return { ok: true, designCost: designCost, targetWeeks: targetWeeks, status: 'developing', programId: programId };
}

async function partsUpdate(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var programId = num(p.programId);
  if (!programId) return { ok: false, error: 'missing_fields' };
  var rows = await pg('GET', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var prog = rows[0];
  var partId = num(prog.part_id);
  var part = await partsPartById('F1', partId);
  var op = str(p.op || p.action);
  var fields = {};
  var preparedDesign = null;
  var snapshot = await optimizationForDesign(team.teamId, num(prog.design_id));
  if (op === 'reallocate') {
    if (['developing', 'delayed'].indexOf(str(prog.status)) === -1) return { ok: false, error: 'invalid_state' };
    if (!validPartsResources(p)) return { ok: false, error: 'invalid_resources' };
    var cfd = num(p.cfd), wth = num(p.wth);
    var deltaCfd = cfd - num(prog.cfd_alloc);
    var deltaWth = wth - num(prog.wth_alloc);
    var resources = await partsResources(team.teamId);
    if (deltaCfd > resources.cfd || deltaWth > resources.wth) return { ok: false, error: 'over_resources' };
    fields.cfd_alloc = cfd; fields.wth_alloc = wth;
    if (part) preparedDesign = await preparePartDesign(team, part, cfd, wth, num(prog.target_weeks), prog.focus || {}, await baseLapsForDesign(team.teamId, await partsCalendar(), num(part.part_id), prog.base_design_id), prog.base_design_id, snapshot);
  } else if (op === 'retarget') {
    // Push the target race LATER only (never earlier). Recomputes the design
    // window from the calendar; the new window must be strictly longer.
    if (str(prog.status) !== 'developing') return { ok: false, error: 'invalid_state' };
    var targetRace = num(p.targetRace);
    if (!targetRace) return { ok: false, error: 'missing_fields' };
    var cal = await partsCalendar();
    var race = cal.filter(function (c) { return num(c.round) === targetRace; })[0];
    if (!race) return { ok: false, error: 'race_not_found' };
    if (str(race.race_date) <= str(await partsToday())) return { ok: false, error: 'target_too_soon' };
    var now = new Date(prog.start_date || await partsToday());
    var dctxMfg = await teamDesignContext(team.teamId);
    var facLvl = num(dctxMfg.facilities && dctxMfg.facilities['Factory']) || 1;
    var totalDays = Math.max(0, Math.round((new Date(race.race_date) - now) / (24 * 3600 * 1000)));
    var mfgDays = buildDaysFor(partId, facLvl);
    var designDays = totalDays - mfgDays;
    var targetWeeks = Math.max(MIN_DESIGN_WEEKS, Math.floor(designDays / 7));
    if (targetWeeks * 7 + mfgDays > totalDays) return { ok: false, error: 'target_too_soon', targetRace: targetRace };
    if (targetWeeks <= num(prog.target_weeks)) return { ok: false, error: 'target_not_later' };
    if (targetRace <= num(prog.target_race)) return { ok: false, error: 'target_not_later' };
    fields.target_race = targetRace;
    fields.target_weeks = targetWeeks;
    fields.weeks_elapsed = Math.min(num(prog.weeks_elapsed), targetWeeks);
    // More development time improves the part — recompute with the new window.
    if (part) preparedDesign = await preparePartDesign(team, part, num(prog.cfd_alloc), num(prog.wth_alloc), targetWeeks, prog.focus || {}, await baseLapsForDesign(team.teamId, cal, num(part.part_id), prog.base_design_id), prog.base_design_id, snapshot);
  } else if (op === 'resume') {
    if (str(prog.status) !== 'delayed' && str(prog.status) !== 'scrapped') return { ok: false, error: 'invalid_state' };
    if (str(prog.status) === 'scrapped') {
      // Respect the same "only 2 in development per part" rule.
      var activeAll = await partsActivePrograms(team.teamId);
      var samePartActive = activeAll.filter(function (r) { return num(r.part_id) === partId && PARTS_LIMIT_STATUSES.indexOf(str(r.status)) !== -1; }).length;
      if (samePartActive >= 2) return { ok: false, error: 'two_already_developing' };
      if (part) {
        // Continued from scrapped: re-derive with current staff/facilities,
        // then fold in the expertise gained since at a lower amount.
        preparedDesign = await preparePartDesign(team, part, num(prog.cfd_alloc), num(prog.wth_alloc), num(prog.target_weeks), prog.focus || {}, await baseLapsForDesign(team.teamId, await partsCalendar(), num(part.part_id), prog.base_design_id), prog.base_design_id, snapshot);
        narrowPartDesign(preparedDesign, await teamKnowledge(team.teamId));
      }
    }
    fields.status = 'developing';
  } else if (op === 'scrap') {
    if (['developing', 'delayed'].indexOf(str(prog.status)) === -1) return { ok: false, error: 'invalid_state' };
    // Keep the programme in the data (scrapped) so it can be continued later,
    // and so its part number is retained for the next revision.
    fields.status = 'scrapped';
  } else {
    return { ok: false, error: 'invalid_action' };
  }
  fields.updated_at = new Date().toISOString();
  var changed = (await rpc('change_part_development', { p_team_id: team.teamId, p_program_id: programId,
    p_operation: op, p_expected_updated_at: prog.updated_at || null, p_fields: fields, p_design: preparedDesign }))[0] || {};
  if (!changed.ok) return { ok: false, error: changed.error || 'development_failed' };
  if (op === 'scrap' || op === 'resume') await partsNormalizeFocus(team.teamId);
  return { ok: true };
}

async function partsContinue(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var programId = num(p.programId);
  if (!programId) return { ok: false, error: 'missing_fields' };
  var rows = await pg('GET', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var prog = rows[0];
  if (str(prog.status) !== 'developing') return { ok: false, error: 'invalid_state' };
  var partId = num(prog.part_id);
  var target = num(prog.target_weeks) || 8;
  var weeks = num(prog.weeks_elapsed) + Math.min(2, target - num(prog.weeks_elapsed));
  var nowISO = new Date().toISOString();
  await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId }, { weeks_elapsed: weeks, updated_at: nowISO });
  await completeExpiredDevs();
  var updated = await pg('GET', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId, select: 'weeks_elapsed,status,aero_test' });
  var result = updated[0] || {};
  return { ok: true, weeks_elapsed: num(result.weeks_elapsed), status: str(result.status) || 'developing', aero_test: result.aero_test || null };
}

async function partsSetFocus(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var shares = p.shares || {};
  var nowStr = new Date().toISOString();
  for (var pid in shares) {
    var share = pClamp(num(shares[pid]), 0, 100);
    await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + pid, team_id: 'eq.' + team.teamId }, { focus_share: share, updated_at: nowStr });
  }
  return { ok: true };
}

/** Set a TP note (flair) on a programme, a design, or a ready part. The note
 *  can be added/edited at any point â€” while designing, mid-development, and on
 *  ready parts â€” and is shown underneath the name. */
async function partsSetNote(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var note = str(p.note || '').slice(0, 200);
  var nowStr = new Date().toISOString();
  var programId = num(p.programId);
  var designId = num(p.designId);
  var partId = num(p.partId);
  if (programId) {
    await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId }, { note: note, updated_at: nowStr });
  } else if (designId) {
    await pg('PATCH', 'part_designs', { design_id: 'eq.' + designId, team_id: 'eq.' + team.teamId }, { note: note, updated_at: nowStr });
  } else if (partId) {
    var tps = await pg('GET', 'team_part_stats', { team_id: 'eq.' + team.teamId, part_type: 'eq.' + partId, select: 'id', order: 'season_id.desc', limit: 1 });
    if (!tps.length) return { ok: false, error: 'not_found' };
    await pg('PATCH', 'team_part_stats', { id: 'eq.' + num(tps[0].id) }, { note: note, updated_at: nowStr });
  } else {
    return { ok: false, error: 'missing_fields' };
  }
  return { ok: true, note: note };
}

/** Start researching an existing fitted part. Research spends CFD/WTH + money
 *  and converts effort into CAR KNOWLEDGE about that part, narrowing its
 *  uncertainty range on the car. Knowledge is NEVER earned from building parts. */
async function partsResearchStart(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var partId = num(p.partId);
  if (!partId) return { ok: false, error: 'missing_fields' };
  var part = await partsPartById('F1', partId);
  if (!part) return { ok: false, error: 'part_not_found' };
  var existing = await pg('GET', 'part_research', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, select: '*' });
  if (existing.length && str(existing[0].status) === 'researching') return { ok: false, error: 'already_researching' };

  var cfd = num(p.cfd) || 0, wth = num(p.wth) || 0;
  var targetRace = num(p.targetRace) || 1;
  var now = new Date(await partsToday());
  var cal = await partsCalendar();
  var race = cal.filter(function (c) { return num(c.round) === targetRace; })[0];
  var targetWeeks = 8;
  if (race) {
    var total = Math.max(0, Math.round((new Date(race.race_date) - now) / (7 * 24 * 3600 * 1000)));
    targetWeeks = Math.max(1, total);
  }

  var resources = await partsResources(team.teamId);
  if (cfd > resources.cfd || wth > resources.wth) return { ok: false, error: 'over_resources' };
  await spendResources(team.teamId, cfd, wth);

  // Research cost scales with the part's design cost, shortened/lengthened by time.
  var scale = pClampScale(num(part.default_weeks), targetWeeks);
  var researchCost = Math.round(num(part.design_cost) * scale * 0.5);
  var okMoney = await rpc('debit_team_finance', { p_team_id: team.teamId, p_amount: researchCost });
  if (!okMoney.length || !okMoney[0]) return { ok: false, error: 'over_budget', researchCost: researchCost };
  await logMoney(team.series, team.teamId, null, 'part', 'Research â€” ' + str(part.name), -researchCost, await partsToday(team.series));

  var nowStr = new Date().toISOString();
  var body = {
    team_id: team.teamId, part_id: partId, status: 'researching', focus: p.focus || {},
    cfd_alloc: cfd, wth_alloc: wth, target_weeks: targetWeeks, weeks_elapsed: 0,
    created_at: nowStr, updated_at: nowStr
  };
  if (existing.length) await pg('PATCH', 'part_research', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId }, body);
  else await pg('POST', 'part_research', null, body);
  return { ok: true, researchCost: researchCost, targetWeeks: targetWeeks };
}

/** Advance a research programme. On completion, the accumulated effort converts
 *  to laps-equivalent knowledge on the part (team_part_state.laps_completed),
 *  which narrows the part's (and therefore the car's) uncertainty range. */
async function partsResearchContinue(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var partId = num(p.partId);
  var rows = await pg('GET', 'part_research', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var prog = rows[0];
  if (str(prog.status) !== 'researching') return { ok: false, error: 'invalid_state' };
  var target = num(prog.target_weeks) || 8;
  var weeks = num(prog.weeks_elapsed) + Math.min(2, target - num(prog.weeks_elapsed));
  var fields = { weeks_elapsed: weeks, updated_at: new Date().toISOString() };
  if (weeks >= target) {
    // effort = CFD MAUs + WTH hours + research weeks, on one shared diminishing curve
    var effort = num(prog.cfd_alloc) + num(prog.wth_alloc) / RESEARCH_TUNE.wthPerCfd + num(prog.target_weeks) / RESEARCH_TUNE.weeksPerCfd;
    var gain = Math.round(Math.pow(Math.max(0, effort), RESEARCH_TUNE.dimish) * RESEARCH_TUNE.knowledgePerEffort);
    var tps = await pg('GET', 'team_part_state', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, select: '*' });
    var laps = num(tps[0] ? tps[0].laps_completed : 0) + gain;
    var nowStr = new Date().toISOString();
    if (tps.length) await pg('PATCH', 'team_part_state', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId }, { laps_completed: laps, updated_at: nowStr });
    else await pg('POST', 'team_part_state', null, { team_id: team.teamId, part_id: partId, baselines: {}, fitted: true, laps_completed: laps, updated_at: nowStr });
    fields.status = 'complete';
    await pg('PATCH', 'part_research', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId }, fields);
    return { ok: true, status: 'complete', knowledgeGained: gain, laps_completed: laps };
  }
  await pg('PATCH', 'part_research', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId }, fields);
  return { ok: true, weeks_elapsed: weeks, status: 'researching' };
}

async function partsIntroduce(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var prog = await partsProgram(team.teamId, num(p.programId));
  if (!prog) return { ok: false, error: 'not_found' };
  var today = await partsToday(team.series);
  var result = (await rpc('introduce_part_development', { p_team_id: team.teamId, p_program_id: num(p.programId), p_auto_fit: false, p_ready_from: today }))[0] || {};
  if (!result.ok) return result;
  result.buildCost = 0;
  result.name = partDesignName(team.teamKey, num(prog.part_id), result.finalVersion, num(String(today).slice(0, 4)) || 2024);
  return result;
}

/** Realise a development that has completed its running on the car. The gain
 *  applied is the aero test's own predicted value — there is NO random roll —
 *  and it only lands once the part has actually completed laps on the car.
 *  A development is finished by the part completing, not by a dice roll. */
async function applyRealisedGain(teamId, partId, prog, programId) {
  var part = await partsPartById('F1', partId);
  if (!part) return { ok: false, error: 'part_not_found' };
  var actual = num(prog && prog.aero_test && prog.aero_test.likely);
  var factor = 1 + actual / 100;
  var cfg = part.config || {};
  var baselines = cfg.baselines || {};
  var newBaselines = {};
  Object.keys(baselines).forEach(function (k) {
    if (Number(k) === 15) { newBaselines[k] = num(baselines[k]); return; }
    newBaselines[k] = pRound(num(baselines[k]) * factor, 3);
  });
  var nowStr = new Date().toISOString();
  var tps = [];
  try { tps = await pg('GET', 'team_part_state', { team_id: 'eq.' + teamId, part_id: 'eq.' + partId, select: '*' }); } catch (e) { tps = []; }
  if (tps.length) await pg('PATCH', 'team_part_state', { team_id: 'eq.' + teamId, part_id: 'eq.' + partId }, { baselines: newBaselines, updated_at: nowStr });
  else await pg('POST', 'team_part_state', null, { team_id: teamId, part_id: partId, baselines: newBaselines, updated_at: nowStr });
  await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + teamId },
    { status: 'revealed', correlation_mod: 0, actual: pRound(actual, 2), updated_at: nowStr });
  return { ok: true, actual: pRound(actual, 2), baselines: newBaselines };
}

/** Realise every introduced development of a team whose part has now completed
 *  real laps on the car (race + practice laps, per part). */
async function realiseTeamIntroduced(teamId) {
  var moved = [];
  var progs = [];
  try { progs = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + teamId, status: 'eq.introduced', select: 'program_id,part_id,design_id,status,aero_test' }); }
  catch (e) { return moved; }
  if (!progs.length) return moved;
  var base = await baseDesignByPartFor(teamId);
  var cal = await partsCalendar();
  var dl = await designLapsForTeam(teamId, cal, base);
  for (var i = 0; i < progs.length; i++) {
    var prog = progs[i];
    var partId = num(prog.part_id);
    var designId = num(prog.design_id);
    var laps = designId ? num(dl.laps[partId + ':' + designId]) : 0;
    if (!(laps > 0)) continue;                       // has not completed a lap yet
    var res = await applyRealisedGain(teamId, partId, prog, num(prog.program_id));
    if (res && res.ok) moved.push({ part_id: partId, laps: laps, actual: res.actual });
  }
  return moved;
}

/** Every team with an introduced development gets one pass (used on clock
 *  changes) so parts realise themselves once they have completed laps. */
async function realiseAllIntroduced() {
  var teams = [];
  try { teams = await pg('GET', 'part_dev_programs', { status: 'eq.introduced', select: 'team_id' }); } catch (e) { return 0; }
  var seen = {};
  var moved = 0;
  for (var i = 0; i < teams.length; i++) {
    var tid = num(teams[i].team_id);
    if (!tid || seen[tid]) continue;
    seen[tid] = true;
    try { moved += (await realiseTeamIntroduced(tid)).length; } catch (e) { console.error('realiseTeam', e && e.message); }
  }
  return moved;
}

async function partsRunTrack(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var programId = num(p.programId);
  if (!programId) return { ok: false, error: 'missing_fields' };
  var rows = await pg('GET', 'part_dev_programs', { program_id: 'eq.' + programId, team_id: 'eq.' + team.teamId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var prog = rows[0];
  if (str(prog.status) !== 'introduced') return { ok: false, error: 'invalid_state' };
  var partId = num(prog.part_id);
  // The part must have actually completed laps on the car before the
  // development is realised — no roll, no instant click-and-win.
  var base = await baseDesignByPartFor(team.teamId);
  var cal = await partsCalendar();
  var dl = await designLapsForTeam(team.teamId, cal, base);
  var laps = num(prog.design_id) ? num(dl.laps[partId + ':' + num(prog.design_id)]) : 0;
  if (!(laps > 0)) return { ok: false, error: 'no_laps_yet', laps: 0 };
  var res = await applyRealisedGain(team.teamId, partId, prog, programId);
  if (!res.ok) return res;
  res.laps = laps;
  return res;
}

/** Order parts to be built (a manufacture order). Build time is the per-part
 *  base time scaled by Factory level (âˆ’20% at level 5), times quantity, times
 *  the approach. Two approaches: 'normal' = in-house at base build time
 *  (1.5x cost); 'outsource' = 2Ã— slower at base cost. Finished parts are
 *  moved into team_part_stats automatically when the season clock passes the
 *  order's completion date. */
async function partsManufacture(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var designId = num(p.designId);
  var partId = num(p.partId);
  if (!designId || !partId) return { ok: false, error: 'missing_fields' };
  // Minimum build quantities: 2 of every part, but 4 front wings (part 4) and
  // 3 rear wings (part 5) so teams always carry enough spares.
  var MIN_BUILD_QTY = { 4: 4, 5: 3 };
  var minQty = MIN_BUILD_QTY[num(partId)] || 2;
  var requestedQty = p.quantity == null ? minQty : Number(p.quantity);
  if (!Number.isInteger(requestedQty) || requestedQty < minQty || requestedQty > 10) return { ok: false, error: 'invalid_quantity' };
  var quantity = requestedQty;
  var approach = str(p.approach || 'normal').toLowerCase(); // normal = fast, outsource = standard
  if (approach !== 'normal' && approach !== 'outsource') return { ok: false, error: 'invalid_approach' };
  // The design must be one of this team's actual parts (team_part_stats row)
  // OR a ready developed design (part_designs row). A granted dev spec is
  // manufacturable too — building adds copies to its part_designs.quantity.
  var tpsRows = await pg('GET', 'team_part_stats', { team_id: 'eq.' + team.teamId, part_type: 'eq.' + partId, design_id: 'eq.' + designId, select: '*' });
  var isDeveloped = false;
  var devFinal = 0;
  if (!tpsRows.length) {
    var ddRows = [];
    try { ddRows = await pg('GET', 'part_designs', { team_id: 'eq.' + team.teamId, design_id: 'eq.' + designId, select: '*' }); } catch (e) {}
    var dd = ddRows[0] || null;
    var ddStatus = dd ? str(dd.status) : '';
    // Any finished design is buildable again — including the spec that has just
    // been introduced to the car (teams keep building copies of a spec in use).
    var ddReady = dd && (num(dd.part_id) === partId || num(dd.part_type) === partId)
      && ddStatus !== 'scrapped' && ddStatus !== 'designing'
      && (dd.introduced !== false || ddStatus === 'designed' || ddStatus === 'tested' || ddStatus === 'introduced');
    if (!ddReady) return { ok: false, error: 'design_not_found' };
    isDeveloped = true;
    var dpRows = [];
    try { dpRows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + team.teamId, part_id: 'eq.' + partId, design_id: 'eq.' + designId, status: 'neq.scrapped', select: 'final_version,version' }); } catch (e) {}
    dpRows.forEach(function (pr) { devFinal = Math.max(devFinal, num(pr.final_version) || num(pr.version) || 0); });
  } else if (num(tpsRows[0].day_completed) <= 0) {
    return { ok: false, error: 'in_development' }; // only developed parts can be built
  }
  var part = await partsPartById('F1', partId);
  if (!part) return { ok: false, error: 'part_not_found' };
  var dctx = await teamDesignContext(team.teamId);
  var facLvl = num(dctx.facilities && dctx.facilities['Factory']) || 1;
  var baseDays = buildDaysFor(partId, facLvl);
  var fast = approach !== 'outsource'; // normal (default) = in-house at base days; outsource = 2Ã— slower
  var totalDays = Math.max(1, Math.round(baseDays * (fast ? 1 : 2) * quantity));
  var cost = Math.round(num(part.build_cost) * (fast ? 1.5 : 1) * quantity);
  var nowStr = new Date().toISOString();
  var today = await partsToday(team.series);
  var startDate = today || nowStr.slice(0, 10);
  var completionDate = shiftDate(startDate, totalDays);
  var year = num(String(today || '').slice(0, 4)) || 2024;
  var name = partDesignName(team.teamKey, partId, isDeveloped ? Math.max(1, devFinal) : 1, year);
  var order = {
    team_id: team.teamId, part_id: partId, design_id: designId, name: name, status: 'building',
    quantity: quantity, build_days: 0, build_total_days: totalDays, cost: cost,
    start_date: startDate, completion_date: completionDate,
    created_at: nowStr, updated_at: nowStr
  };
  var created = await rpc('create_part_build', { p_team_id: team.teamId, p_order: order });
  var result = created[0] || {};
  if (!result.ok) return { ok: false, error: result.error || 'build_failed', cost: cost };
  try { await logMoney(team.series, team.teamId, null, 'part', 'Manufacture ' + str(part.name) + ' ×' + quantity, -cost, today); }
  catch (e) { console.error('manufacture money log', e && e.message); }
  return { ok: true, order_id: num(result.order_id), build_total_days: totalDays, cost: cost, quantity: quantity, design_id: designId, name: name, completion_date: completionDate };
}

/** Advance a manufacture order by one week (kept as a manual fallback â€” orders
 *  also complete automatically when the season clock passes their completion
 *  date, see completeExpiredBuilds). */
async function partsBuildContinue(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var orderId = num(p.orderId);
  var rows = await pg('GET', 'part_orders', { order_id: 'eq.' + orderId, team_id: 'eq.' + team.teamId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var o = rows[0];
  if (str(o.status) !== 'building') return { ok: false, error: 'invalid_state' };
  var result = await rpc('advance_part_build', { p_team_id: team.teamId, p_order_id: orderId, p_today: await partsToday(team.series), p_expected_days: num(o.build_days) });
  return result[0] || { ok: false, error: 'build_failed' };
}

/** Cancel a build order that is still in progress: refund the full cost to the
 *  team and remove the order row (no parts were produced). */
async function partsCancelOrder(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var orderId = num(p.orderId);
  var rows = await pg('GET', 'part_orders', { order_id: 'eq.' + orderId, team_id: 'eq.' + team.teamId, select: '*' });
  if (!rows.length) return { ok: false, error: 'not_found' };
  var o = rows[0];
  if (str(o.status) !== 'building') return { ok: false, error: 'invalid_state' };
  var result = (await rpc('cancel_part_build', { p_team_id: team.teamId, p_order_id: orderId }))[0] || {};
  if (!result.ok) return { ok: false, error: result.error || 'build_failed' };
  var cost = num(result.refunded);
  var today = await partsToday(team.series);
  try { if (cost > 0) await logMoney(team.series, team.teamId, null, 'part', 'Cancel build: ' + str(o.name || 'order') + (num(o.quantity) > 1 ? ' ×' + num(o.quantity) : ''), cost, today); }
  catch (e) { console.error('cancel build money log', e && e.message); }
  return { ok: true, refunded: cost, order_id: orderId };
}

/** Days since 1900-01-01 â€” the same serial day the game uses for
 *  day_completed. */
function serialDay(dateStr) {
  var p = String(dateStr || '').split('-').map(Number);
  if (p.length !== 3 || !p[0]) return 45340;
  var epoch = Date.UTC(1900, 0, 1);
  return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - epoch) / 86400000);
}

/** Complete every build order whose completion date has passed â€” called after
 *  every season-clock time change. Finished parts are written into
 *  team_part_stats automatically (same format as game parts). */
async function completeExpiredBuilds() {
  var today = await partsToday('F1');
  if (!today) return { completed: 0 };
  var orders = [];
  try { orders = await pg('GET', 'part_orders', { status: 'eq.building', select: '*' }); } catch (e) { return { completed: 0 }; }
  var completed = 0;
  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    var cd = str(o.completion_date);
    if (!cd || cd > today) continue;
    var result = (await rpc('advance_part_build', { p_team_id: num(o.team_id), p_order_id: num(o.order_id), p_today: today, p_expected_days: null }))[0] || {};
    if (result.ok && num(result.quantity_added) > 0) completed++;
  }
  return { completed: completed };
}

/** Development is anchored to the RACE a part is designed for. A programme
 *  advances toward its target race and only becomes 'tested' (ready to
 *  Manufacture & introduce) once the league clock has reached that race's
 *  weekend - the 4-day run-in the league uses when stepping to a race. A part
 *  is therefore NEVER ready before the race it was designed for: a Suzuka
 *  upgrade does not appear "Testing complete" during the Australia weekend.
 *  Design weeks are paced across [start_date -> race weekend] so the console
 *  always shows honest weeks remaining instead of "Week X/X done" early.
 *  Mirrors completeExpiredBuilds - there is NO manual "Continue" magic button;
 *  development progresses with the season clock. */
async function completeExpiredDevs() {
  var today = await partsToday('F1');
  if (!today) return { completed: 0 };
  var cal = [];
  try { cal = await partsCalendar(); } catch (e) {
    console.error('development completion calendar lookup failed', e && e.message);
    return { completed: 0 };
  }
  var byRound = {};
  cal.forEach(function (c) { byRound[num(c.round)] = str(c.race_date).slice(0, 10); });
  var progs = [];
  try { progs = await pg('GET', 'part_dev_programs', { status: 'in.(developing,tested)', select: '*' }); } catch (e) {
    console.error('development completion program lookup failed', e && e.message);
    return { completed: 0 };
  }
  var completed = 0;
  var nowISO = new Date().toISOString();
  for (var i = 0; i < progs.length; i++) {
    var pr = progs[i];
    var programId = num(pr.program_id);
    var teamId = num(pr.team_id);
    var partId = num(pr.part_id);
    var target = Math.max(1, num(pr.target_weeks) || 1);
    var weeks = num(pr.weeks_elapsed) || 0;
    var sd = str(pr.start_date);
    var raceDate = byRound[num(pr.target_race)];
    var hasRaceTarget = num(pr.target_race) > 0;
    if (hasRaceTarget && (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate || '') || !/^\d{4}-\d{2}-\d{2}$/.test(sd))) {
      console.error('development completion skipped: target race or start date missing', programId);
      continue;
    }
    var anchored = raceDate && /^\d{4}-\d{2}-\d{2}$/.test(raceDate) && sd && /^\d{4}-\d{2}-\d{2}$/.test(sd);
    // Weekend a programme is allowed to complete = 4 days before its race.
    var readyDate = anchored ? shiftDate(raceDate, -4) : null;
    var due = anchored && daysBetween(readyDate, today) >= 0;
    if (anchored) {
      // Pace the design weeks across [start_date -> race weekend]: progress is
      // how far the season has travelled toward THIS race, so weeks_elapsed
      // reaches target_weeks exactly as the race weekend arrives.
      var span = daysBetween(sd, readyDate);
      var gone = daysBetween(sd, today);
      if (span > 0) {
        if (gone >= span) weeks = target;
        else weeks = Math.max(0, Math.min(target - 1, Math.floor(target * gone / span)));
      } else {
        // Committed at/after its race weekend (feasibility normally blocks it):
        // fall back to real elapsed weeks.
        var el = Math.floor(daysBetween(sd, today) / 7);
        if (el > weeks) weeks = el;
        weeks = Math.min(weeks, target);
      }
    } else if (sd) {
      var el2 = Math.floor(daysBetween(sd, today) / 7);
      if (el2 > weeks) weeks = el2;
      weeks = Math.min(weeks, target);
    }
    var status = str(pr.status);
    if (status !== 'developing' && status !== 'tested') continue;
    if (status === 'tested') {
      if (!due) {
        // Legacy tested programs retain their existing stock; do not make a
        // speculative quantity adjustment when the award's history is unknown.
      } else {
        // A development that finished under the old rule (the TP had to press
        // "Manufacture & introduce" themselves) and whose race weekend is here:
        // introduce it for that race now, so it stops sitting in stock unused
        // while the weekend it was built for goes by.
        try { await autoIntroduceForRace(teamId, partId, programId, raceDate); } catch (e) { console.error('autoIntroduce(legacy)', e && e.message); }
      }
      continue;
    }
    var done = (due && weeks >= target) || (!anchored && weeks >= target);
    if (!done) {
      if (weeks !== num(pr.weeks_elapsed)) {
        await pg('PATCH', 'part_dev_programs', { program_id: 'eq.' + programId }, { weeks_elapsed: weeks, updated_at: nowISO });
      }
      continue;
    }
    // Its race weekend is here and the design is complete -> ready to introduce.
    if (!num(pr.design_id)) {
      console.error('development completion skipped: missing design link', programId);
      continue;
    }
    var part = await partsPartById('F1', partId);
    var env = pFinalEnvelope(part, pr, target);
    var mul = partsFocusFactor(pr);
    env.worst = env.worst * mul; env.best = env.best * mul;
    var likely = pSampleSkewed(env.worst, env.best);
    var conf = pConfidenceLabel(pr);
    var band = (env.best - env.worst) * (conf === 'High' ? 0.28 : conf === 'Moderate' ? 0.4 : 0.55);
    var completedTest = {
      likely: pRound(likely, 2),
      lo: pRound(pClamp(likely - band / 2, env.worst, env.best), 2),
      hi: pRound(pClamp(likely + band / 2, env.worst, env.best), 2),
      confidence: conf
    };
    var claimed = await rpc('complete_part_dev_award', {
      p_program_id: programId,
      p_team_id: teamId,
      p_part_id: partId,
      p_design_id: num(pr.design_id),
      p_weeks_elapsed: target,
      p_aero_test: completedTest,
      p_now: nowISO
    });
    if (!claimed.length || claimed[0] !== true) continue;
    // …and the part is introduced FOR ITS RACE WEEKEND automatically. The
    // console promises "targeting introduction at the next available race
    // weekend"; teams that never pressed "Manufacture & introduce" were left
    // with finished parts that were in stock but on no car at all.
    try { await autoIntroduceForRace(teamId, partId, programId, raceDate); } catch (e) { console.error('autoIntroduce', e && e.message); }
    completed++;
  }
  // Any introduced part that has since completed real laps is realised here —
  // automatically, from the aero test's own prediction, with no random roll.
  try { await realiseAllIntroduced(); } catch (e) { console.error('realiseAll', e && e.message); }
  return { completed: completed };
}

/** Introduce a development for the race weekend it was designed for, without
 *  the TP having to press anything.
 *   • the programme becomes 'introduced' with the next final part number,
 *   • its design row becomes the introduced spec (the same bookkeeping the
 *     manual `partsIntroduce` does — introduction costs nothing),
 *   • if the team has not allocated anything for that part yet (both cars still
 *     on the base spec) the new spec goes on CAR 1, so at least one car always
 *     carries the part the team just finished (the league's rule) and its laps
 *     start counting from the race weekend it was ready for.
 *  Correlating it on track: the development is realised by the part completing
 *  laps on the car (see realiseTeamIntroduced) — there is no button and no
 *  random roll. */
async function autoIntroduceForRace(teamId, partId, programId, raceDate) {
  var result = (await rpc('introduce_part_development', { p_team_id: teamId, p_program_id: programId, p_auto_fit: true, p_ready_from: str(raceDate) || null }))[0] || {};
  if (result.ok && result.fitted) {
    try { await recomputeTeamPartLaps(teamId); } catch (e) { console.error('introduced part laps', e && e.message); }
  }
  return result;
}

/** Pay any monthly salary/sponsor obligations that have come due. Runs the
 *  server-side SQL function (idempotent via the monthly_payments ledger), so
 *  moving the date back never re-pays a month. Called on every date change.
 *  Falls back to looping pay_month per series/month when the SQL wrapper
 *  errors (e.g. an older deployed pay_monthly_obligations), keeping the same
 *  monthly_payments ledger for idempotency. */
async function payMonthlyNow() {
  try { await rpc('pay_monthly_obligations', {}); return; } catch (e) { /* fall through to JS loop */ }
  // JS fallback: replicate pay_monthly_obligations() over PostgREST.
  var series = [];
  try {
    var stRows = await pg('GET', 'app_state', { select: 'series' });
    stRows.forEach(function (r) { var s = str(r.series); if (s && series.indexOf(s) === -1) series.push(s); });
  } catch (e) { return; }
  for (var i = 0; i < series.length; i++) {
    var s = series[i];
    var cur = null;
    try {
      var rows = await pg('GET', 'app_state', { series: 'eq.' + s, select: 'year,month' });
      if (rows[0] && num(rows[0].year) > 0) cur = { y: num(rows[0].year), m: num(rows[0].month) || 1 };
    } catch (e) {}
    if (!cur) continue;
    // Last paid (series, year, month) from the ledger.
    var lastYm = 0;
    try {
      var paid = await pg('GET', 'monthly_payments', { series: 'eq.' + s, select: 'year,month' });
      paid.forEach(function (r) { var ym = num(r.year) * 100 + num(r.month); if (ym > lastYm) lastYm = ym; });
    } catch (e) {}
    var y, m;
    if (lastYm > 0) { y = Math.floor(lastYm / 100); m = (lastYm % 100) + 1; if (m > 12) { m = 1; y += 1; } }
    else { y = cur.y; m = 1; }
    var curYm = cur.y * 100 + cur.m;
    var ym = y * 100 + m;
    while (ym <= curYm) {
      // Claim the month FIRST. The old order ran pay_month and then recorded it
      // in monthly_payments, so a failure between the two (or a second run
      // before the record landed) paid the month twice. Inserting the marker
      // first makes a repeat run a no-op; if payment then fails we remove the
      // marker so the month can be retried.
      var alreadyPaid = false;
      try {
        var dup = await pg('GET', 'monthly_payments', { series: 'eq.' + s, year: 'eq.' + y, month: 'eq.' + m, select: 'series' });
        alreadyPaid = dup.length > 0;
      } catch (e) {}
      if (!alreadyPaid) {
        try {
          await pg('POST', 'monthly_payments', null, { series: s, year: y, month: m, paid_at: new Date().toISOString() });
          await rpc('pay_month', { p_series: s, p_year: y, p_month: m });
        } catch (e) {
          try { await pg('DELETE', 'monthly_payments', { series: 'eq.' + s, year: 'eq.' + y, month: 'eq.' + m }); } catch (e2) {}
        }
      }
      m += 1; if (m > 12) { m = 1; y += 1; }
      ym = y * 100 + m;
    }
  }
}

/** Append a money-log entry (best effort â€” the table may not exist yet). */
async function logMoney(series, teamId, driverId, type, label, amount, leagueDate) {
  try {
    await pg('POST', 'money_log', null, {
      series: str(series || 'F1'),
      team_id: teamId != null ? num(teamId) : null,
      driver_id: driverId != null ? num(driverId) : null,
      type: str(type), label: str(label), amount: num(amount),
      league_date: leagueDate || null, created_at: new Date().toISOString()
    });
  } catch (e) { /* money_log not present */ }
}

/** Read the money log for the current user: drivers see their own, TPs see
 *  their team(s), admins see everything (or one team). */
async function moneyLog(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var rows = [];
  try {
    if (ctx.role === 'driver') {
      // Salary outflows are team expenses. They retain driver_id for audit and
      // team-payee attribution, but are not transactions against the driver's
      // wallet. Only rows without team_id belong in the driver's personal log.
      rows = await pg('GET', 'money_log', { driver_id: 'eq.' + ctx.driverId, team_id: 'is.null', select: '*', order: 'log_id.desc', limit: 300 });
    } else if (ctx.role === 'tp') {
      var ids = (ctx.teamIds || []).filter(function (id) { return id > 0; });
      rows = ids.length ? await pg('GET', 'money_log', { team_id: 'in.(' + ids.join(',') + ')', select: '*', order: 'log_id.desc', limit: 300 }) : [];
    } else {
      var teamId = num(p.teamId);
      rows = teamId > 0
        ? await pg('GET', 'money_log', { team_id: 'eq.' + teamId, select: '*', order: 'log_id.desc', limit: 300 })
        : await pg('GET', 'money_log', { select: '*', order: 'log_id.desc', limit: 400 });
    }
  } catch (e) { return { ok: true, rows: [] }; }
  return {
    ok: true, role: ctx.role,
    rows: rows.map(function (r) {
      return { id: num(r.log_id), team_id: r.team_id != null ? num(r.team_id) : null, driver_id: r.driver_id != null ? num(r.driver_id) : null, type: str(r.type), label: str(r.label), amount: num(r.amount), league_date: str(r.league_date), created_at: str(r.created_at) };
    })
  };
}

/** Only display ranges leave the server; mileage narrows each design's estimate. */
function allocationPerformance(row, developed, laps, config, meta) {
  var k = knowledgeFromLaps(laps);
  var stats = developed ? (row.stats || {}) : null;
  var allowed = {};
  ((config && config.categories) || []).forEach(function (cat) {
    (cat.stats || []).forEach(function (sid) { allowed[sid] = true; });
  });
  var values = [];
  PART_STAT_COLUMNS.forEach(function (c) {
    var sid = c[1];
    if (!allowed[sid]) return;
    var raw = developed ? stats[sid] : row[c[0]];
    if (raw == null || !isFinite(Number(raw))) return;
    raw = Number(raw);
    var width = PART_STAT_START_W * (1 - k) + PART_STAT_KNOWN_W * k;
    var half = Math.abs(raw) * width;
    if (developed && row.stats_lo && row.stats_hi && row.stats_lo[sid] != null && row.stats_hi[sid] != null) {
      half = Math.abs(num(row.stats_hi[sid]) - num(row.stats_lo[sid])) / 2 * (1 - k);
      half = Math.max(half, Math.abs(raw) * PART_STAT_KNOWN_W);
    }
    // Offset the estimate so the midpoint does not reveal the true stat.
    var offset = partStatSeed(num(row.design_id), num(row.part_type || row.part_id), sid) * half * 0.25;
    var a = statDisplayValue(sid, raw + offset - half);
    var b = statDisplayValue(sid, raw + offset + half);
    var m = meta[sid] || {};
    values.push({ stat_id: sid, label: (config.labels || {})[sid] || c[0],
      lo: pRound(Math.min(a, b), 3), hi: pRound(Math.max(a, b), 3),
      unit: str(m.unit), dec: m.dec == null ? 2 : num(m.dec) });
  });
  return { laps: Math.max(0, num(laps)), knowledge: Math.round(k * 100), stats: values };
}

/** TP parts-allocation view: both cars with the design fitted to each part,
 *  plus every design the team can fit (the fitted one + developed designs). */
async function partsAllocationView(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var catalog = await pg('GET', 'part_catalog', { series: 'eq.F1', select: 'part_id,name,config' });
  var configs = {}, meta = {};
  catalog.forEach(function (c) { configs[num(c.part_id)] = c.config || {}; });
  (await pg('GET', 'part_stat_meta', { select: 'stat_id,unit,dec' })).forEach(function (m) { meta[num(m.stat_id)] = m; });
  var names = {};
  catalog.forEach(function (c) { names[num(c.part_id)] = str(c.name); });
  var tps = [];
  try { tps = await pg('GET', 'team_part_stats', { team_id: 'eq.' + team.teamId, select: '*', order: 'part_type.asc' }); } catch (e) {}
  var desRows = [];
  try { desRows = await pg('GET', 'part_designs', { team_id: 'eq.' + team.teamId, select: 'design_id,part_id,part_type,status,introduced,quantity,stats,stats_lo,stats_hi', order: 'design_id.asc' }); } catch (e) {}
  var progRows = [];
  try { progRows = await pg('GET', 'part_dev_programs', { team_id: 'eq.' + team.teamId, select: 'part_id,design_id,version,final_version,status' }); } catch (e) {}
  var today = await partsToday('F1');
  var year = num(String(today || '').slice(0, 4)) || 2024;
  var designLaps = await designLapsForTeam(team.teamId, await partsCalendar(), await baseDesignByPartFor(team.teamId));
  // Each developed spec keeps its OWN version name (a fitted FW02 must not be
  // labelled FW03 just because a newer programme exists).
  var devNameFor = devDesignNamer(team.teamKey, progRows, desRows, year);
  // Who is in each car: driving seats (1 and 2) from the Contracts table.
  var seatRows = [];
  try { seatRows = await pg('GET', 'Contracts', { team_id: 'eq.' + team.teamId, select: 'seat,driver_name,from_year,till_year' }); } catch (e) {}
  var car1Driver = '', car2Driver = '';
  var inWindow = seatRows.filter(function (c) {
    var s = num(c.seat);
    if (s !== 1 && s !== 2) return false;
    if (!str(c.driver_name)) return false;
    return (c.from_year == null || num(c.from_year) <= year) && (c.till_year == null || num(c.till_year) >= year);
  });
  if (!inWindow.length) inWindow = seatRows.filter(function (c) { var s = num(c.seat); return (s === 1 || s === 2) && str(c.driver_name); });
  inWindow.forEach(function (c) {
    var s = num(c.seat);
    if (s === 1 && !car1Driver) car1Driver = str(c.driver_name);
    if (s === 2 && !car2Driver) car2Driver = str(c.driver_name);
  });
  var parts = [];
  tps.forEach(function (r) {
    var pt = num(r.part_type);
    if (pt < 3 || pt > 8) return;                 // engine/ERS/gearbox aren't allocatable
    if (num(r.day_completed) <= 0) return;        // only developed parts
    var baseDesign = num(r.design_id);
    var baseQty = Math.max(0, num(r.quantity) || 0);
    var car1Design = r.car1_design_id != null ? num(r.car1_design_id) : baseDesign;
    var car2Design = r.car2_design_id != null ? num(r.car2_design_id) : baseDesign;
    function stockFor(designId, quantity) {
      var installed = (car1Design === num(designId) ? 1 : 0) + (car2Design === num(designId) ? 1 : 0);
      return { quantity: Math.max(0, num(quantity) || 0), installed: installed,
        available: Math.max(0, (num(quantity) || 0) - installed) };
    }
    var baseStock = stockFor(baseDesign, baseQty);
    var designs = [{ design_id: baseDesign, name: partDesignName(team.teamKey, pt, 1, year), source: 'fitted',
      quantity: baseStock.quantity, installed: baseStock.installed, available: baseStock.available,
      performance: allocationPerformance(r, false, designLaps.laps[pt + ':' + baseDesign] || 0, configs[pt] || {}, meta) }];
    desRows.forEach(function (d) {
      if (num(d.part_type) !== pt && num(d.part_id) !== pt) return;
      // A finished development (granted spec) shows here automatically once
      // development ends â€” it is NOT a manufacture option, it arrives ready.
      var st = str(d.status);
      if (st === 'scrapped' || st === 'designing') return;
      var ready = d.introduced !== false || st === 'designed' || st === 'tested';
      if (!ready) return;
      var nm = devNameFor(pt, d.design_id) || ('Design #' + num(d.design_id));
      var stock = stockFor(d.design_id, d.quantity);
      designs.push({ design_id: num(d.design_id), name: nm, source: 'developed', quantity: stock.quantity,
        installed: stock.installed, available: stock.available,
        performance: allocationPerformance(d, true, designLaps.laps[pt + ':' + num(d.design_id)] || 0, configs[pt] || {}, meta) });
    });
    parts.push({
      part_id: pt, part_name: str(r.part_name), catalog_name: names[pt] || ('Part ' + pt),
      quantity: baseQty,
      car1_design_id: car1Design,
      car2_design_id: car2Design,
      designs: designs
    });
  });
  var ordRows = [];
  try { ordRows = await pg('GET', 'part_orders', { team_id: 'eq.' + team.teamId, status: 'eq.building', select: '*', order: 'order_id.asc' }); } catch (e) {}
  return {
    ok: true, parts: parts, car1Driver: car1Driver, car2Driver: car2Driver,
    orders: ordRows.map(function (o) {
      var name = str(o.name) || (names[num(o.part_id)] || ('Part ' + num(o.part_id)));
      return { order_id: num(o.order_id), part_id: num(o.part_id), design_id: o.design_id != null ? num(o.design_id) : null, part_name: name, status: str(o.status), build_days: num(o.build_days), build_total_days: num(o.build_total_days), quantity: num(o.quantity) || 1 };
    })
  };
}

/** Fit a design to one car (car 1 or car 2) for a part. A car runs ONE part
 *  per component â€” this chooses which design is on that car. */
async function partsAllocate(p) {
  var ctx = await authCtx(p);
  if (!ctx) return { ok: false, error: 'unauthorized' };
  var team = await partsTeam(ctx, p);
  if (!team || team.series !== 'F1') return { ok: false, error: 'forbidden' };
  var partType = num(p.partType);
  var car = num(p.car);
  var designId = num(p.designId);
  if (!partType || (car !== 1 && car !== 2) || !designId) return { ok: false, error: 'missing_fields' };
  var result = (await rpc('allocate_part_design', { p_team_id: team.teamId, p_part_id: partType, p_car: car, p_design_id: designId, p_today: await partsToday('F1') }))[0] || {};
  if (result.ok && result.changed) {
    try { await recomputeTeamPartLaps(team.teamId); } catch (e) { console.error('allocated part laps', e && e.message); }
  }
  return result;
}


/* â”€â”€ HTTP entrypoint â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

/**
 * Tables exposed by the public snapshot.
 *
 * IMPORTANT: this list must stay a superset of the keys the daily cache builder
 * reads (BTG_Site/scripts/build-db-cache.js → TABLES) and must return the same
 * COLUMNS as the direct anon read (`select=*`). The builder only falls back to
 * this snapshot for tables the anon read could not get — so a narrower list or
 * a narrowed column set silently strips data from the live site (team colours
 * and logos, driver nations, contract history, the car/seat map, …) instead of
 * failing loudly. Keep `select: '*'` parity with the direct read.
 */
const PUBLIC_DATA_TABLES = [
  { key: 'series', table: 'series', cols: '*' },
  { key: 'teams', table: 'Teams', cols: '*' },
  { key: 'team_season_names', table: 'team_season_names', cols: '*' },
  { key: 'team_identity', table: 'Team Identity', cols: '*' },
  { key: 'drivers', table: 'public_drivers', cols: '*' },
  { key: 'race_seasons', table: 'race_seasons', cols: '*' },
  { key: 'races', table: 'races', cols: '*' },
  { key: 'app_state', table: 'app_state', cols: '*' },
  { key: 'race_results', table: 'race_results', cols: '*' },
  { key: 'race_sprints', table: 'race_sprints', cols: '*' },
  { key: 'race_qualifying', table: 'race_qualifying', cols: '*' },
  { key: 'race_pit_stops', table: 'race_pit_stops', cols: '*' },
  { key: 'race_practice', table: 'race_practice', cols: '*' },
  { key: 'race_grid_penalties', table: 'race_grid_penalties', cols: '*' },
  { key: 'season_driver_standings', table: 'season_driver_standings', cols: '*' },
  { key: 'season_team_standings', table: 'season_team_standings', cols: '*' },
  { key: 'series_points', table: 'series_points', cols: '*' },
  { key: 'series_bonus_points', table: 'series_bonus_points', cols: '*' },
  { key: 'race_car_performance', table: 'race_car_performance', cols: '*' },
  { key: 'team_engine_history', table: 'team_engine_history', cols: '*' },
  { key: 'team_staff', table: 'team_staff', cols: '*' },
  { key: 'team_part_stats', table: 'team_part_stats', cols: '*' },
  { key: 'contract_history', table: 'contract_history', cols: '*' }
];

/** Public, read-only snapshot of the exported race/roster data. No auth â€”
 *  the service_role is used server-side. The daily GitHub cache script
 *  fetches this and commits it so the static site needs no DB at runtime. */
async function publicData() {
  var out = { generatedAt: new Date().toISOString(), version: 1 };
  try { out.lineup_series_settings = await pg('GET','lineup_series_settings',{select:'*'}); } catch (e) { out.lineup_series_settings=[]; }
  try { out.lineup_seasons = await pg('GET','lineup_seasons_public',{select:'series,year,season_number,display_name'}); } catch (e) { out.lineup_seasons=[]; }
  for (var i = 0; i < PUBLIC_DATA_TABLES.length; i++) {
    var t = PUBLIC_DATA_TABLES[i];
    try {
      out[t.key] = await pg('GET', t.table, { select: t.cols, limit: 100000 });
    } catch (e) { out[t.key] = []; }
  }
  // Salaries and contract money are private. The static cache is public.
  var PRIVATE_FIELDS = { contract_history: ['salary', 'signing_bonus', 'buyout_multiplier', 'loan_percent'], team_staff: ['salary'] };
  Object.keys(PRIVATE_FIELDS).forEach(function (key) {
    (out[key] || []).forEach(function (row) {
      PRIVATE_FIELDS[key].forEach(function (field) { delete row[field]; });
    });
  });

  // Car/seat map — who drives which car (Contracts.seat: 1-2 are the race cars,
  // 3+ reserve/junior/affiliate). The static site orders every team's drivers
  // by car from this (car 1 first) instead of contract-creation/alphabetical
  // order. Names + seat only: never salaries or other contract terms.
  try {
    var carContracts = await pg('GET', 'Contracts', { select: 'driver_name,team_id,seat,from_year,till_year' });
    var carTeams = await pg('GET', 'Teams', { select: 'team_id,team_key,team_name,series' });
    var teamById = {};
    carTeams.forEach(function (x) { teamById[str(x.team_id)] = x; });
    out['driver_cars'] = carContracts.filter(function (c) {
      return str(c.driver_name) && num(c.seat) >= 1;
    }).map(function (c) {
      var tm = teamById[str(c.team_id)] || {};
      return {
        series: str(tm.series),
        team_id: num(c.team_id),
        team_key: str(tm.team_key),
        team_name: str(tm.team_name),
        driver_name: str(c.driver_name),
        seat: num(c.seat),
        from_year: c.from_year == null ? null : num(c.from_year),
        till_year: c.till_year == null ? null : num(c.till_year)
      };
    });
  } catch (e) { out['driver_cars'] = []; }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method === 'GET') {
    var u = new URL(req.url);
    if (u.searchParams.get('data') === 'branding' || u.searchParams.get('data') === 'lineups') {
      try { return json(await publicBranding(u.searchParams.get('data') === 'lineups'),200); }
      catch (e) { return json({ok:false,error:'branding_unavailable'},503); }
    }
    if (u.searchParams.get('data') === 'cache') {
      return json(await publicData(), 200);
    }
    return json({ ok: true, service: 'btg-api' }, 200);
  }
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

  let body;
  try { body = await req.json(); } catch (e) { return json({ ok: false, error: 'invalid_json' }, 400); }

  resetCaches();
  const action = body && body.action;
  try {
    const result = await call(action, body || {});
    return json(result, 200);
  } catch (e) {
    console.error('btg api error', e && e.message, e);
    return json({ ok: false, error: 'internal_error' }, 500);
  }
});

// BEGIN SHARED RADIO POLICY
/* Shared authorization and canonical radio payload; caller supplies a verified actor. */
(function(root){'use strict';
const norm=v=>String(v||'').trim().toLowerCase();
const swear=new Set(('arse arses ass asshole assholes bastard bastards bitch bitches bitching bitchy bollocks bugger bullshit horseshit shit shits shitty shitting shithead shitheads dumbass dumbasses jackass jackasses smartass smartasses cunt cunts crap crapped crappy crapping damn damned dammit damnit goddamn goddammit dick dicks dickhead dickheads fuck fucked fucker fuckers fucking fucks fuckup fuckups fuckwit fuckwits motherfucker motherfuckers motherfucking hell piss pissed pissing pisses prick pricks slut sluts twat twats wanker wankers whore whores').split(/\s+/));
const swearPattern=Array.from(swear).sort((a,b)=>b.length-a.length).join('|');
let swearRe;try{swearRe=new RegExp('(^|[^\\p{L}\\p{N}_])('+swearPattern+')(?=$|[^\\p{L}\\p{N}_])','giu');}catch(e){swearRe=new RegExp('(^|[^A-Za-z0-9_])('+swearPattern+')(?=$|[^A-Za-z0-9_])','gi');}
function censor(text){return String(text==null?'':text).replace(swearRe,(all,prefix,word)=>prefix+word.charAt(0)+'*'.repeat(Math.max(0,word.length-1)));}
function roster(data,actor){
 if(!actor||!['driver','tp','admin'].includes(actor.role))return [];
 const teams=data.teams||[],people=data.drivers||[],states=data.app_state||[];
 const out=[];
 for(const c of data.driver_cars||[]){
  const team=teams.find(t=>String(t.team_id)===String(c.team_id));if(!team||Number(team.team_id)===999||!team.series||team.series==='GT1')continue;
  const year=Number((states.find(s=>(s.series||s.series_id)===team.series)||states[0]||{}).year)||Number(actor.year);
  if(c.from_year==null||c.till_year==null||Number(c.from_year)>year||Number(c.till_year)<year)continue;
  const d=people.find(d=>norm(d.full_name||d.driver_name)===norm(c.driver_name));if(!d)continue;
  if(actor.role==='driver'&&norm(d.full_name)!==norm(actor.driverName))continue;
  if(actor.role==='tp'&&!(actor.teamIds||[]).map(String).includes(String(team.team_id)))continue;
  if(out.some(x=>x.driverId===d.driver_id&&x.teamId===team.team_id))continue;
  out.push({driverId:d.driver_id,fullName:d.full_name,number:d.driver_number,teamId:team.team_id,team:team.team_name,teamKey:team.team_key,series:team.series,year,colour:team.color_primary||'#777777',logo:team.logo?'logos/teams/'+team.logo:''});
 }
 if(actor.role==='admin')for(const d of people){if(!out.some(x=>x.driverId===d.driver_id))out.push({driverId:d.driver_id,fullName:d.full_name,number:d.driver_number,teamId:null,team:'',teamKey:'',series:'',colour:'#777777',logo:''});}
 return out;
}
function raceOptions(data){
 const seasons=data.raceSeasons||data.race_seasons||[],races=data.races||[];
 return races.map(r=>{const season=seasons.find(s=>String(s.season_id)===String(r.season_id));if(!season)return null;return {raceId:r.race_id,series:season.series_id,year:Number(season.year),round:Number(r.round_number)||0,name:r.name||r.circuit||('Race '+r.race_id),date:r.race_date||null};}).filter(Boolean);
}
function prepare(data,actor,request){
 if(!actor||!['driver','tp','admin'].includes(actor.role))return {ok:false,error:'forbidden'};
 const target=roster(data,actor).find(x=>String(x.driverId)===String(request.driverId)&&String(x.teamId||'')===String(request.teamId||''));
 if(!target)return {ok:false,error:'forbidden_driver'};
 if(!target.series)return {ok:false,error:'no_active_series'};
 const from=actor.role==='driver'?'driver':actor.role==='tp'?'engineer':request.from==='driver'?'driver':'engineer';
 const sender=actor.role==='admin'?(from==='driver'?target.fullName:'ENGINEER'):actor.role==='driver'?actor.driverName:actor.identity;
 const raceRaw=request.raceId==null||String(request.raceId).trim()===''?null:Number(request.raceId),raceId=raceRaw;
 if(raceId!==null){const race=raceOptions(data).find(r=>Number(r.raceId)===raceId);if(!Number.isSafeInteger(raceId)||!race||race.series!==target.series)return {ok:false,error:'invalid_race'};}
 const sessionRaw=String(request.session||'').trim(),session=sessionRaw||null;
 if(session!==null&&!['Practice','Qualifying','Sprint','Race','Feature Race'].includes(session))return {ok:false,error:'invalid_session'};
 const lapRaw=request.lap==null||String(request.lap).trim()===''?null:Number(request.lap),lap=lapRaw==null?null:lapRaw;
 if(lap!==null&&(!Number.isInteger(lap)||lap<0||lap>1000))return {ok:false,error:'invalid_lap'};
 const lapSource=lap===null?'unknown':request.lapSource==='timing'?'timing':'sender';
 if(!Array.isArray(request.lines))return {ok:false,error:'bad_payload'};
 const lines=request.lines.map(l=>({from,label:from==='engineer'?sender.slice(0,24).toUpperCase():'',text:censor(String(l.text||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim())}));
 if(!lines.length||lines.length>4||lines.some(l=>!l.text||l.text.length>140))return {ok:false,error:'bad_payload'};
 const payload={name:target.fullName.split(/\s+/).pop().toUpperCase(),number:String(target.number||''),team:target.team.toUpperCase(),colour:target.colour,textColour:'#ffffff',logo:target.logo,lines};
 return {ok:true,series:target.series,driverId:target.driverId,teamId:target.teamId,raceId,session,lap,lapSource,senderName:sender,payload};
}
const policy={roster,prepare,raceOptions,censor};if(typeof module!=='undefined')module.exports=policy;root.BTGRadioPolicy=policy;
})(typeof globalThis!=='undefined'?globalThis:this);
// END SHARED RADIO POLICY

async function radioContext(p){
 var ctx=await authCtx(p);if(!ctx)return {error:'unauthorized'};
 if(!['admin','tp','driver'].includes(ctx.role))return {error:'forbidden'};
 var teams=(await teamsCache()).byId;
 var data={teams:await pg('GET','Teams',{select:'*'}),drivers:await pg('GET','Drivers',{select:'driver_id,full_name,driver_number,team_id'}),driver_cars:await pg('GET','Contracts',{select:'driver_name,team_id,seat,from_year,till_year'}),app_state:await pg('GET','app_state',{select:'series,year'}),races:await pg('GET','races',{select:'race_id,season_id,round_number,name,race_date'}),raceSeasons:await pg('GET','race_seasons',{select:'season_id,series_id,year'})};
 return {ctx:ctx,data:data,actor:{role:ctx.role,username:ctx.user.username,identity:ctx.identity,driverName:ctx.driverName,teamIds:ctx.teamIds||[],year:(await appState()).year}};
}
async function radioRoster(p){var c=await radioContext(p);if(c.error)return {ok:false,error:c.error};return {ok:true,targets:BTGRadioPolicy.roster(c.data,c.actor),races:BTGRadioPolicy.raceOptions(c.data),senderName:c.actor.identity,role:c.actor.role};}
async function radioPrepare(p){var c=await radioContext(p);if(c.error)return {ok:false,error:c.error};var result=BTGRadioPolicy.prepare(c.data,c.actor,p.request||{});if(result.ok){result.username=c.actor.username;result.role=c.actor.role;}return result;}
