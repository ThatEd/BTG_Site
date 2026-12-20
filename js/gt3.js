/* ═══════════════════════════════════════════════════════════════════════════
   BTG GT frontend (mountable dashboard module)

   Standalone:  BTG.GT3.mount(document.getElementById('gt3-root'));
   Dashboard:   BTG.GT3.mount(el, { identityKind:'driver'|'tp', identityName:'…', compact:true });
   ═══════════════════════════════════════════════════════════════════════════ */
window.BTG = window.BTG || {};
(function () {
  'use strict';

  var S = null;
  var GT3_EDGE = 'https://jocmjietuviegelluiev.supabase.co/functions/v1/gt';
  function gt3LocalApi() { return location.port === '8080'; }
  function gt3Token() {
    try {
      var saved = JSON.parse(localStorage.getItem('btg_session') || 'null');
      return (saved && saved.token) || null;
    } catch (e) { return null; }
  }
  function gt3Remote(op, payload) {
    return fetch(GT3_EDGE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ action: 'gt3', op: op, token: gt3Token() }, payload || {}))
    }).then(function (r) { return r.json(); });
  }
  var tab = 'overview';
  var identityId = '';
  var activeEntryKey = localStorage.getItem('btg.gt3.entry') || '';
  var discountQuery = '';
  var discountFilter = 'all';
  var discountPage = 0;
  var ownerCarQuery = '';
  var ownerCarFilter = 'all';
  var ownerCarPage = 0;
  var selectedGarageLocation = null;
  var mapLibPromise = null;
  var mapInstance = null;
  var mapMarkers = [];

  var options = {};
  var rootEl = null;
  var app = null;
  var entryBar = null;
  var walletEl = null;
  var walletNoteEl = null;
  var modal = null;
  var toastEl = null;
  var bound = false;

  /* ── Utilities ─────────────────────────────────────────────────────────── */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    return '€' + Math.round(Number(n) || 0).toLocaleString('en-GB');
  }
  function compact(n) {
    var v = Number(n) || 0;
    if (Math.abs(v) >= 1000000) return '€' + (v / 1000000).toFixed(v % 1000000 ? 2 : 0) + 'M';
    if (Math.abs(v) >= 1000) return '€' + Math.round(v / 1000) + 'k';
    return money(v);
  }
  function parseDate(s) { return new Date(s + 'T12:00:00Z'); }
  function fmtDate(s) {
    return parseDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  function timeLeftText(iso) {
    var ms = Date.parse(iso) - Date.now();
    if (!(ms > 0)) return 'ended';
    var days = Math.floor(ms / 86400000);
    var hours = Math.floor((ms % 86400000) / 3600000);
    var mins = Math.floor((ms % 3600000) / 60000);
    if (days > 0) return days + 'd ' + hours + 'h';
    if (hours > 0) return hours + 'h ' + mins + 'm';
    return Math.max(1, mins) + 'm';
  }
  function monthShort(s) {
    return parseDate(s).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase();
  }
  function daysUntil(s) {
    var today = (S && S.meta && S.meta.currentDate) ? S.meta.currentDate : new Date().toISOString().slice(0, 10);
    return Math.ceil((parseDate(s) - parseDate(today)) / 86400000);
  }
  function haversineKm(a, b) {
    var R = 6371, toRad = function (x) { return x * Math.PI / 180; };
    var dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
    var lat1 = toRad(a.lat), lat2 = toRad(b.lat);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function fleetFactorLocal(n) {
    n = Math.max(1, Number(n) || 1);
    if (n >= 5) return 0.62;
    if (n === 4) return 0.72;
    if (n === 3) return 0.8;
    if (n === 2) return 0.9;
    return 1;
  }
  function addDaysLocal(dateStr, days) {
    var d = parseDate(dateStr || new Date().toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + Math.max(0, Number(days) || 0));
    return d.toISOString().slice(0, 10);
  }
  function carInTransitLocal(car) {
    if (!car || !car.transit) return false;
    if (car.transit.readyAt) return Date.parse(car.transit.readyAt) > Date.now();
    return String(car.transit.arriveAt) > new Date().toISOString().slice(0, 10);
  }
  function shippingQuoteLocal(from, to) {
    if (!from || !to || from.lat == null || to.lat == null) return null;
    var direct = Math.round(haversineKm(from, to));
    var fromCode = String(from.countryCode || '').toUpperCase();
    var toCode = String(to.countryCode || '').toUpperCase();
    var sameCountry = !!fromCode && !!toCode && fromCode === toCode;
    var sameContinent = from.continent && to.continent ? from.continent === to.continent : true;
    var roadKm = Math.round(direct * Number(S.meta.transport.roadFactor));
    var mode = 'air';
    if (sameCountry && direct <= Number(S.meta.transport.road.maxKm || 4000)) mode = 'road';
    else if (sameContinent && direct <= 8000) mode = 'sea';
    var cfg = S.meta.transport[mode] || {};
    var km = mode === 'road' ? roadKm : direct;
    var speeds = S.meta.transport.speeds || {};
    var days = mode === 'road'
      ? Math.max(1, Math.ceil(roadKm / Number(speeds.roadKmPerDay || 750)) + Number(speeds.roadBaseDays == null ? 1 : speeds.roadBaseDays))
      : mode === 'sea'
        ? Number(speeds.seaBaseDays == null ? 10 : speeds.seaBaseDays) + Math.ceil(direct / Number(speeds.seaKmPerDay || 700))
        : (direct > 8000 ? Number(speeds.airLongDays || 4) : Number(speeds.airBaseDays || 2));
    return { mode: mode, cost: Math.round(Number(cfg.fixed) + km * Number(cfg.perKm)), days: days, distanceKm: km };
  }

  /* ── Store lookups ─────────────────────────────────────────────────────── */
  function identities() {
    if (!S) return [];
    // Every GT3 identity is a racing person. A driver can own a team (TP), and a
    // real TP is also given a racing identity so they can drive as a privateer
    // or for their own team.
    return S.drivers.map(function (d) {
      return {
        kind: 'driver',
        id: d.id,
        name: d.name,
        role: d.gt3Role === 'tp' ? 'tp' : 'driver',
        wallet: d.wallet,
        tpTeams: d.tpTeams || [],
        note: d.gt3Role === 'tp' ? 'Team principal · GT driver' : (d.baseSeries ? d.baseSeries + (d.team && d.team !== 'Privateer' ? ' · ' + d.team : '') : 'GT eligible'),
        team: d.team || '',
        nation: d.nation || ''
      };
    }).concat(S.users.map(function (u) {
      return { kind: 'user', id: u.id, name: u.name, role: u.role, wallet: u.wallet, note: u.role === 'tp' ? 'Team principal' : 'League user', team: '' };
    }));
  }
  function me() {
    return identities().find(function (x) { return x.id === identityId; }) || identities()[0];
  }
  function findRace(id) { return S.races.find(function (r) { return r.id === id; }); }
  function findCar(id) { return S.cars.find(function (c) { return c.id === id; }); }
  function findTeam(id) { return S.teams.find(function (t) { return t.id === id; }); }
  function findDriver(id) { return S.drivers.find(function (d) { return d.id === id; }); }
  function findGarage(id) { return S.ownedGarages.find(function (g) { return g.id === id; }); }
  function findLocation(id) { return S.garageLocations.find(function (l) { return l.id === id; }); }
  function findOwnedCar(id) { return S.ownedCars.find(function (c) { return c.id === id; }); }
  function driverName(id) { var d = findDriver(id); return d ? d.name : id; }

  function myTeams() {
    var m = me();
    if (!m) return [];
    return S.teams.filter(function (t) { return t.ownerId === m.id; });
  }
  /*
   * The GT Racing module works on one entry at a time. Teams come first, the
   * privateer entry second, matching the dashboard order.
   */
  function entryOptions() {
    var out = [];
    myTeams().forEach(function (t) {
      out.push({ ownerType: 'team', ownerId: t.id, name: t.name, short: 'Team', label: 'Team · ' + t.name, wallet: t.budget, team: t });
    });
    var m = me();
    if (m && m.kind === 'driver') {
      out.push({ ownerType: 'driver', ownerId: m.id, name: m.name, short: 'Privateer', label: 'Privateer · ' + m.name, wallet: m.wallet });
    }
    return out;
  }
  function entryCode(o) { return o.ownerType + ':' + o.ownerId; }
  /* GT car sales are temporarily open to free agents only. */
  function carTypeOf(carId) {
    var model = findCar(carId) || {};
    return String(model.type || model.class || 'GT3').toUpperCase();
  }
  function privateerCarCount() {
    var entry = activeEntry();
    if (!entry || entry.ownerType !== 'driver') return 0;
    return (S.ownedCars || []).filter(function (c) {
      return c.ownerType === 'driver' && c.ownerId === entry.ownerId && carTypeOf(c.carId) === 'GT3';
    }).length;
  }
  function carBuyingBlockedMessage(carId) {
    if (carId && carTypeOf(carId) === 'TCR') return '';
    var entry = activeEntry();
    if (entry && entry.ownerType === 'team') return 'GT3 car sales are open to privateers only for now. TCR cars can be bought by teams.';
    var d = S && S.drivers ? S.drivers.find(function (x) { return x.id === identityId; }) : null;
    var series = d ? String(d.baseSeries || '').toUpperCase() : '';
    if (series === 'F1' || series === 'F2' || series === 'XGT') return 'GT3 car sales are open to privateers only for now. TCR cars can be bought by drivers from any series.';
    if (entry && entry.ownerType === 'driver' && privateerCarCount() >= 2) {
      return 'A privateer can own at most 2 GT cars. Move one to a team or sell one to buy another.';
    }
    return '';
  }
  function carBuyingBlocked(carId) { return !!carBuyingBlockedMessage(carId); }
  var CAR_BUYING_RESTRICTED = 'GT3 car sales are open to privateers only for now. TCR cars are open to everyone — privateers, teams and drivers from any series.';

  function activeEntry() {
    var opts = entryOptions();
    if (!opts.length) return null;
    var found = opts.find(function (o) { return entryCode(o) === activeEntryKey; });
    if (!found) { found = opts[0]; activeEntryKey = entryCode(found); }
    return found;
  }
  function setActiveEntry(code) {
    activeEntryKey = code;
    localStorage.setItem('btg.gt3.entry', code);
    render();
  }

  function garageCapacity(ownerType, ownerId) {
    return S.ownedGarages.filter(function (g) { return g.ownerType === ownerType && g.ownerId === ownerId; })
      .reduce(function (n, g) { return n + Number(g.size); }, 0);
  }
  function garageOccupancy(gid) {
    return S.ownedCars.filter(function (c) { return c.homeGarageId === gid; }).length;
  }
  function freeSlots(garage) { return Math.max(0, Number(garage.size) - garageOccupancy(garage.id)); }
  function carsFor(ownerType, ownerId) {
    return S.ownedCars.filter(function (c) { return c.ownerType === ownerType && c.ownerId === ownerId; });
  }
  function availableListings(carId, condition) {
    return (S.carListings || []).filter(function (l) {
      return l.carId === carId && l.status === 'available' && (!condition || l.condition === condition)
        && !(l.condition === 'used' && l.source !== 'resale' && l.published === false);
    });
  }
  function garagesFor(ownerType, ownerId) {
    return S.ownedGarages.filter(function (g) { return g.ownerType === ownerType && g.ownerId === ownerId; });
  }
  function seasonEntryForCar(carId) {
    return (S.seasonEntries || []).find(function (e) {
      return e.ownedCarId === carId && String(e.season) === String(S.meta.season) && e.status !== 'withdrawn';
    });
  }
  function garageSizeName(size) {
    var g = S.meta.garageSizes && S.meta.garageSizes[String(size)];
    return g && g.name ? g.name : size + '-car';
  }
  function teamHasHq(teamId) {
    return garagesFor('team', teamId).some(function (g) { return Number(g.size) === 8; });
  }
  function teamFreeSlots(teamId) {
    return garagesFor('team', teamId).reduce(function (n, g) { return n + freeSlots(g); }, 0);
  }
  function teamEntryDrivers(team, race) {
    var list = (team.driverIds || []).filter(function (id) { return gt3ContractCovers(team.id, id, race); }).map(findDriver).filter(Boolean);
    var owner = findDriver(team.ownerId);
    if (owner && !list.some(function (d) { return d.id === owner.id; })) list.unshift(owner);
    return list;
  }
  function gt3ContractCovers(teamId, driverId, race) {
    return (S.gt3Contracts || []).some(function (c) {
      if (c.teamId !== teamId || c.driverId !== driverId || c.status !== 'active') return false;
      if (c.type === 'season') return String(c.season) === String(S.meta.season);
      if (c.type === 'race') return c.raceId === race.id;
      return false;
    });
  }
  function driverNeedsPermission(driver) {
    if (!driver || driver.gt3Role === 'tp') return false;
    var series = String(driver.baseSeries || '').toUpperCase();
    if (series !== 'F1' && series !== 'XGT') return false;
    var team = String(driver.team || '').trim();
    return !!team && !/^(privateer|none|no team|free agent)$/i.test(team);
  }
  function driverPolicyLocal(driver) {
    if (!driver || driver.gt3Role === 'tp') return null;
    var key = driver.driverId != null ? String(driver.driverId) : driver.id;
    var p = (S.gt3Permissions || {})[key];
    if (p === 'no' || p === 'ask' || p === 'auto' || p === 'full') return p;
    if ((S.gt3Controlled || {})[key]) return 'ask';
    return driverNeedsPermission(driver) ? 'ask' : null;
  }
  function mainSeriesConflictLocal(driver, race) {
    if (!driver) return false;
    var key = driver.driverId != null ? String(driver.driverId) : driver.id;
    var list = (S.gt3DriverSeries || {})[key] || [String(driver.baseSeries || '').toUpperCase()];
    var start = String(race.startDate || '').slice(0, 10);
    var end = String(race.endDate || race.startDate || '').slice(0, 10);
    return list.some(function (series) {
      return (S.mainRaces && S.mainRaces[series] || []).some(function (r) { return r.date >= start && r.date <= end; });
    });
  }
  function permissionTeamLocal(driver) {
    if (!driver) return '';
    var key = driver.driverId != null ? String(driver.driverId) : driver.id;
    return (S.gt3PermissionTeams || {})[key] || driver.team || '';
  }
  function driverDiscounts(d) {
    if (!d) return { garage: { enabled: false, used: false }, GT3: { enabled: false, used: false }, TCR: { enabled: false, used: false } };
    var out = d.discounts;
    if (!out) {
      var legacy = !!d.firstPurchaseDiscount;
      out = {
        garage: { enabled: legacy, used: legacy ? !!d.discountUsedGarage : false },
        GT3: { enabled: legacy, used: legacy ? !!d.discountUsedCar : false },
        TCR: { enabled: false, used: false }
      };
    }
    ['garage', 'GT3', 'TCR'].forEach(function (k) { if (!out[k]) out[k] = { enabled: false, used: false }; });
    return out;
  }
  function discountAvailable(ownerType, ownerId, kind) {
    if (ownerType !== 'driver') return false;
    var d = findDriver(ownerId);
    if (!d) return false;
    var disc = driverDiscounts(d);
    var key = kind === 'garage' ? 'garage' : (String(kind).toUpperCase() === 'TCR' ? 'TCR' : 'GT3');
    return !!(disc[key] && disc[key].enabled && !disc[key].used);
  }
  function teamKeyNorm(v) {
    return String(v || '').toLowerCase()
      .replace(/^(f1|f2|xgt|gpp2|gt1)\s+/, '')
      .replace(/[^a-z0-9]+/g, '');
  }
  function permissionFor(driverId, raceId) {
    return (S.permissionRequests || []).find(function (r) {
      return r.driverId === driverId && r.raceId === raceId && r.status === 'approved';
    });
  }
  function diffDays(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function addMonthsLocal(dateStr, months) {
    var d = parseDate(dateStr || new Date().toISOString().slice(0, 10));
    d.setUTCMonth(d.getUTCMonth() + Number(months || 0));
    return d.toISOString().slice(0, 10);
  }
  function isIslandCodeLocal(code) {
    return (S.meta.islandCountryCodes || []).indexOf(String(code || '').toUpperCase()) !== -1;
  }
  function isIslandRoadLinkedLocal(code, continent) {
    var links = S.meta.roadLinkedIslands || {};
    return (links[String(code || '').toUpperCase()] || []).indexOf(String(continent || '')) !== -1;
  }
  function travelDaysLocal(a, b) {
    var km = haversineKm(a, b);
    var fromCode = String(a.countryCode || '').toUpperCase();
    var toCode = String(b.countryCode || '').toUpperCase();
    var sameCountry = !!fromCode && !!toCode && fromCode === toCode;
    var fromIsland = isIslandCodeLocal(fromCode);
    var toIsland = isIslandCodeLocal(toCode);
    var islandMove = !sameCountry && (fromIsland || toIsland);
    if (islandMove) {
      if (fromIsland && !toIsland && isIslandRoadLinkedLocal(fromCode, b.continent)) islandMove = false;
      else if (toIsland && !fromIsland && isIslandRoadLinkedLocal(toCode, a.continent)) islandMove = false;
    }
    var same = a.continent && b.continent ? a.continent === b.continent : true;
    var days = (islandMove || !same) ? (km > 8000 ? 3 : (km > 3000 ? 2 : 1)) : Math.max(1, Math.ceil((km * 1.22) / 900));
    return days + 1;
  }
  function f2TravelCheck(driver, race) {
    if (!driver || String(driver.baseSeries || '').toUpperCase() !== 'F2') return { ok: true, reasons: [] };
    var races = (S.f2Races || []).slice().sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });
    var clash = races.find(function (r) { return r.startDate >= race.startDate && r.startDate <= (race.endDate || race.startDate); });
    if (clash) return { ok: false, reasons: ['This GT round overlaps F2 ' + clash.name + ' in ' + clash.city + '.'] };
    var prev = null, next = null;
    races.forEach(function (r) {
      if (r.startDate < race.startDate) prev = r;
      else if (r.startDate > race.startDate && !next) next = r;
    });
    var reasons = [];
    var reportBy = race.arrivalDeadline || race.startDate;
    if (prev) {
      var g1 = diffDays(prev.startDate, reportBy);
      var n1 = travelDaysLocal(prev, race);
      if (g1 < n1) reasons.push('Only ' + g1 + ' days after F2 ' + prev.name + ' in ' + prev.city + ' (needs ' + n1 + ' days to report by ' + reportBy + ').');
    }
    if (next) {
      var g2 = diffDays(race.endDate || race.startDate, next.startDate);
      var n2 = travelDaysLocal(race, next);
      if (g2 < n2) reasons.push('Only ' + g2 + ' days before F2 ' + next.name + ' in ' + next.city + ' (needs ' + n2 + ' days).');
    }
    return { ok: reasons.length === 0, reasons: reasons, previous: prev, next: next };
  }
  function entriesForRace(id) {
    return S.entries.filter(function (e) { return e.raceId === id && e.status !== 'withdrawn'; });
  }
  function nextRace() {
    var today = (S.meta && S.meta.currentDate) ? S.meta.currentDate : new Date().toISOString().slice(0, 10);
    return S.races.find(function (r) { return r.startDate >= today; }) || S.races[S.races.length - 1];
  }

  /* ── API ───────────────────────────────────────────────────────────────── */
  function api(action, payload) {
    if (!gt3LocalApi()) return gt3Remote(action, payload);
    return fetch('/api/gt3/action', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ action: action, identityId: identityId }, payload || {}))
    }).then(function (r) { return r.json(); });
  }
  function applyResponse(res, okMessage) {
    if (!res || !res.ok) {
      toast((res && (res.message || res.error)) || 'Action failed.', 'bad');
      return false;
    }
    S = res.state;
    render();
    if (okMessage) toast(okMessage, 'good');
    return true;
  }
  function act(action, payload, okMessage) {
    return api(action, payload).then(function (res) { applyResponse(res, okMessage); return res; });
  }

  /* ── Mail integration (GT permission questions) ───────────────────────── */
  var mailLoadPromise = null;
  var mailIdentityCache = {};
  function ensureLoaded() {
    if (S) return Promise.resolve(S);
    if (mailLoadPromise) return mailLoadPromise;
    mailLoadPromise = (gt3LocalApi()
      ? fetch('/api/gt3/state', { cache: 'no-store' }).then(function (r) { return r.json(); })
      : gt3Remote('state')
    ).then(function (res) {
      if (!res.ok) throw new Error(res.error || 'state failed');
      S = res.state;
      if (res.identityId) identityId = res.identityId;
      return S;
    });
    return mailLoadPromise;
  }
  function localDriverByName(name) {
    var n = String(name || '').trim().toLowerCase();
    return (S && S.drivers || []).find(function (d) { return String(d.name).trim().toLowerCase() === n; });
  }
  function ensureMailIdentity(opts) {
    if (!gt3LocalApi()) return ensureLoaded().then(function () { return identityId; });
    var name = String(opts.name || 'GT User').trim();
    var kind = opts.kind === 'tp' ? 'tp' : 'driver';
    var key = kind + ':' + name.toLowerCase();
    if (mailIdentityCache[key]) return Promise.resolve(mailIdentityCache[key]);
    return api('ensureIdentity', { kind: kind, name: name, teams: opts.teams || [] }).then(function (res) {
      if (!res.ok) throw new Error(res.message || res.error);
      mailIdentityCache[key] = res.result.identityId;
      return res.result.identityId;
    });
  }
  function mailItemsFor(opts) {
    if (!S) return [];
    var role = opts.role;
    var teams = (opts.teams || []).map(function (t) { return String(t).toLowerCase(); });
    var out = [];
    (S.permissionRequests || []).forEach(function (req) {
      var isTeam = teams.some(function (t) { return teamKeyNorm(t) === teamKeyNorm(req.baseTeam); });
      var include = false;
      if (role === 'admin') include = req.status === 'pending';
      else if (role === 'tp') include = req.status === 'pending' && (opts.allTeams || isTeam);
      else if (role === 'driver') {
        var d = localDriverByName(opts.name);
        include = !!d && req.driverId === d.id;
      }
      if (!include) return;
      out.push({
        kind: 'gt3permission',
        row: Number(String(req.id).replace(/\D/g, '')) || 0,
        requestId: req.id,
        from: req.driverName,
        to: opts.mailboxName || 'Team principal',
        subject: 'GT race permission · ' + req.raceName,
        body: req.driverName + ' (' + req.baseTeam + ') requests permission to race ' + req.raceName + ' for ' + (req.targetEntrantName || 'a GT entry') + '.\nStatus: ' + req.status + '.',
        status: req.status,
        tags: ['Pending'].concat(isTeam ? ['Team Mail'] : []),
        request: req
      });
    });
    return out;
  }
  function decidePermissionMail(requestId, decision, opts) {
    return ensureMailIdentity(opts).then(function (id) {
      return api('decidePermission', { requestId: requestId, decision: decision, identityId: id });
    }).then(function (res) {
      if (!res.ok) throw new Error(res.message || res.error);
      S = res.state;
      return true;
    });
  }
  function toast(message, kind) {
    var el = document.createElement('div');
    el.className = 'gt3-toast__item ' + (kind === 'bad' ? 'gt3-toast__item--bad' : 'gt3-toast__item--good');
    el.textContent = message;
    toastEl.appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  /* ── Modal ─────────────────────────────────────────────────────────────── */
  function openModal(title, body, bind, wide) {
    modal.innerHTML = '<div class="gt3-modal__box' + (wide ? ' gt3-modal__box--wide' : '') + '" role="dialog" aria-modal="true">'
      + '<div class="gt3-modal__head"><div class="gt3-modal__title">' + esc(title) + '</div><button class="gt3-modal__close" type="button" aria-label="Close">✕</button></div>'
      + '<div class="gt3-modal__body">' + body + '</div></div>';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    modal.querySelector('.gt3-modal__close').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); }, { once: true });
    if (bind) bind(modal.querySelector('.gt3-modal__body'));
  }
  function closeModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '';
  }

  function openLightbox(src, alt) {
    var box = document.getElementById('gt3-lightbox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'gt3-lightbox';
      box.className = 'gt3-lightbox';
      box.addEventListener('click', function () { box.classList.remove('open'); });
      document.body.appendChild(box);
    }
    box.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '">';
    box.classList.add('open');
  }

  function visibleTabs() {
    var mode = options.mode || 'full';
    if (mode === 'facilities') {
      var tabs = [['garages', 'Garage Network'], ['cars', 'GT3 Cars'], ['cars-tcr', 'TCR Cars'], ['garage', 'My Garage'], ['teams', 'My Team']];
      if (options.isAdmin) { tabs.push(['ownership', 'Car Ownership']); tabs.push(['discounts', 'Discounts']); }
      return tabs;
    }
    if (mode === 'racing') {
      return [['overview', 'Overview'], ['entries', 'Race Entries']];
    }
    return [['overview', 'Overview'], ['cars', 'GT3 Cars'], ['cars-tcr', 'TCR Cars'], ['garages', 'Garage Network'], ['entries', 'Race Entries'], ['teams', 'Teams'], ['garage', 'My Garage']];
  }

  /* ── Shell ─────────────────────────────────────────────────────────────── */
  function shellHtml() {
    return '<header class="gt3-hero' + (options.compact ? ' gt3-hero--compact' : '') + '">'
      + '<div class="gt3-hero__main"><div class="gt3-kicker">BTG GT · ' + esc(S ? S.meta.season : '2024') + ' SEASON</div>'
      + '<h1 class="gt3-title">Global GT <span>Marketplace</span></h1>'
      + '<p class="gt3-sub">Buy a GT car as a privateer, set up a garage anywhere in the world and race — team car sales open later, then pay your entry and transport for every round you want to drive.</p>'
      + '<div class="gt3-hero__chips"><span class="gt3-chip" id="gt3-rounds-chip">0 rounds</span><span class="gt3-chip" id="gt3-date-chip">GT date · 1 Jun 2024</span></div></div>'
      + '<div class="gt3-hero__side"><div class="gt3-wallet"><span class="gt3-wallet__label">Available budget</span><strong id="gt3-wallet">—</strong><span id="gt3-wallet-note" class="gt3-wallet__note"></span></div>'
      + '<div class="gt3-hero__actions"><button class="btn btn-ghost btn-compact" id="gt3-refresh" type="button">Refresh</button></div>'
      + '</div></header>'
      + '<div class="gt3-tabs" role="tablist">'
      + visibleTabs().map(function (t) {
          return '<button class="gt3-tab' + (t[0] === tab ? ' active' : '') + '" data-tab="' + t[0] + '" type="button">' + t[1] + '</button>';
        }).join('')
      + '</div>'
      + '<div id="gt3-entrybar" class="gt3-entrybar hidden"></div>'
      + '<main id="gt3-app" class="gt3-main"><div class="gt3-loading">Loading GT data…</div></main>'
      + '<footer class="gt3-footer"><span>BTG GT · 2024 season</span><span>Transport: garage → circuit, or circuit → circuit when the gap is under 2 weeks.</span></footer>';
  }

  function renderShell() {
    var list = identities();
    if (!list.some(function (x) { return x.id === identityId; })) identityId = list[0] && list[0].id;
    var m = me();
    var entry = activeEntry();
    if (entryBar) {
      var entries = entryOptions();
      if (entries.length > 1) {
        entryBar.classList.remove('hidden');
        entryBar.innerHTML = entries.map(function (o) {
          var code = entryCode(o);
          return '<button class="gt3-entrychip' + (code === activeEntryKey ? ' active' : '') + '" data-entry="' + esc(code) + '" type="button"><span class="gt3-entrychip__k">' + esc(o.short) + '</span><span class="gt3-entrychip__v">' + esc(o.name) + '</span></button>';
        }).join('');
      } else {
        entryBar.classList.add('hidden');
        entryBar.innerHTML = '';
      }
    }
    var roundsChip = rootEl.querySelector('#gt3-rounds-chip');
    if (roundsChip) roundsChip.textContent = (S ? S.races.length : 0) + ' rounds';
    var dateChip = rootEl.querySelector('#gt3-date-chip');
    if (dateChip) dateChip.textContent = 'GT date · ' + (S && S.meta ? fmtDate(S.meta.currentDate) : '1 Jun 2024');
    walletEl.textContent = money(entry ? entry.wallet : (m ? m.wallet : 0));
    walletNoteEl.textContent = entry ? (entry.ownerType === 'team' ? 'Team budget' : 'Privateer wallet') : (m ? 'Wallet' : '');
  }

  function renderTabs() {
    rootEl.querySelectorAll('.gt3-tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
  }

  function render() {
    if (!S || !app) return;
    var vis = visibleTabs().map(function (t) { return t[0]; });
    if (vis.indexOf(tab) < 0) tab = vis[0] || 'overview';
    renderShell();
    renderTabs();
    if (tab === 'overview') app.innerHTML = viewOverview();
    else if (tab === 'cars') app.innerHTML = viewCars('GT3');
    else if (tab === 'cars-tcr') app.innerHTML = viewCars('TCR');
    else if (tab === 'garages') app.innerHTML = viewGarages();
    else if (tab === 'entries') app.innerHTML = viewEntries();
    else if (tab === 'teams') app.innerHTML = viewTeams();
    else if (tab === 'ownership') app.innerHTML = viewOwnership();
    else if (tab === 'discounts') app.innerHTML = viewDiscounts();
    else if (tab === 'garage') app.innerHTML = viewGarage();
    bindView();
  }

  /* ── Overview ──────────────────────────────────────────────────────────── */
  function viewOverview() {
    var m = me();
    var teams = myTeams();
    var entry = activeEntry();
    var cars = entry ? carsFor(entry.ownerType, entry.ownerId) : [];
    var garages = entry ? garagesFor(entry.ownerType, entry.ownerId) : [];
    var entries = entry ? S.entries.filter(function (e) {
      return e.status !== 'withdrawn' && e.entrantId === entry.ownerId && (e.entrantType === 'team') === (entry.ownerType === 'team');
    }) : [];
    var nr = nextRace();
    var capacity = entry ? garageCapacity(entry.ownerType, entry.ownerId) : 0;

    var stats = [
      ['Budget', compact(entry ? entry.wallet : 0), entry ? (entry.ownerType === 'team' ? 'Team budget' : 'Privateer wallet') : 'No entry selected'],
      ['Teams', teams.length, 'Owned by you'],
      ['Cars', cars.length, cars.filter(function (c) { return c.condition === 'new'; }).length + ' new · ' + cars.filter(function (c) { return c.condition === 'used'; }).length + ' used'],
      ['Garage slots', cars.length + ' / ' + capacity, 'Cars used'],
      ['Entries', entries.length, 'Across ' + S.races.length + ' rounds'],
      ['Next round', nr ? 'R' + nr.round : '—', nr ? fmtDate(nr.startDate) : '']
    ];

    var nextEntries = nr ? entriesForRace(nr.id) : [];
    var upcoming = S.races.filter(function (r) { return daysUntil(r.startDate) >= 0; }).slice(0, 6);

    return '<div class="gt3-grid gt3-grid--stats gt3-section">' + stats.map(function (s) {
      return '<div class="gt3-stat"><div class="gt3-stat__k">' + esc(s[0]) + '</div><div class="gt3-stat__v">' + esc(s[1]) + '</div><div class="gt3-stat__s">' + esc(s[2]) + '</div></div>';
    }).join('') + '</div>'
      + '<div class="gt3-grid gt3-grid--2 gt3-section">'
      + '<div class="gt3-card"><div class="gt3-card__head"><span class="gt3-card__title">Next round</span><span class="gt3-card__sub">Round ' + (nr ? nr.round : '—') + '</span></div>'
      + (nr ? '<div class="gt3-card__body"><div class="gt3-kicker" style="margin-bottom:5px">' + esc(nr.format) + ' · ' + esc(nr.racesPerWeekend === 2 ? 'two races' : 'one race') + '</div><div style="font-size:24px;font-weight:900;line-height:1.1;margin-bottom:6px">' + esc(nr.name) + '</div><div class="gt3-note">' + esc(nr.circuit) + ' · ' + esc(nr.city) + ', ' + esc(nr.countryCode) + '<br>' + esc(fmtDate(nr.startDate)) + (nr.days === 2 ? ' – ' + esc(fmtDate(nr.endDate)) : '') + ' · ' + esc(daysUntil(nr.startDate)) + ' days away</div><div class="gt3-inline" style="margin-top:12px"><span class="gt3-tag gt3-tag--accent">Entry ' + esc(money(nr.entryFee)) + '</span><span class="gt3-tag">' + nextEntries.length + ' entered</span>' + (entry ? '<button class="gt3-btn gt3-btn--primary" data-act="enter" data-race="' + esc(nr.id) + '">Enter this round</button>' : '') + '</div></div>' : '<div class="gt3-empty">No races in the calendar.</div>')
      + '</div>'
      + '<div class="gt3-card"><div class="gt3-card__head"><span class="gt3-card__title">Season calendar</span><span class="gt3-card__sub">' + S.races.length + ' rounds</span></div><div class="gt3-list">' + (upcoming.length ? upcoming.map(function (r) {
        var n = entriesForRace(r.id).length;
        return '<div class="gt3-row"><div class="gt3-row__main"><div class="gt3-row__title">' + esc(r.name) + '</div><div class="gt3-row__sub">' + esc(fmtDate(r.startDate)) + ' · ' + esc(r.city) + ' · ' + esc(r.format) + '</div></div><div class="gt3-row__right"><div class="gt3-row__val">' + n + ' entered</div><div class="gt3-row__sub">' + esc(money(r.entryFee)) + '</div></div></div>';
      }).join('') : '<div class="gt3-empty">No rounds scheduled yet.</div>') + '</div></div></div>'
      + '<div class="gt3-grid gt3-grid--2 gt3-section">'
      + '<div class="gt3-card"><div class="gt3-card__head"><span class="gt3-card__title">How the money works</span><span class="gt3-card__sub">Season costs</span></div><div class="gt3-card__body gt3-note">'
      + '<p style="margin-top:0"><strong>Entry fee</strong> per race: ' + esc(money(S.meta.entryFees.twoDay)) + ' for a 2-day round, ' + esc(money(S.meta.entryFees.oneDay)) + ' for a 1-day round.</p>'
      + '<p><strong>Transport</strong> is charged on every entry. If the car raced within the last ' + esc(S.meta.transport.raceToRaceWindowDays) + ' days, it moves circuit → circuit. Otherwise it moves from its home garage → circuit. Cross-continent moves are priced as air freight.</p>'
      + '<p><strong>Race support</strong> (tyres, fuel, mechanics, engine/gearbox wear, brakes, spares) is optional at checkout: ' + esc(money(S.meta.supportPackages['2-day'].total)) + ' for a 2-day round, ' + esc(money(S.meta.supportPackages['1-day'].total)) + ' for a 1-day round.</p>'
      + '<p style="margin-bottom:0"><strong>Garage</strong> sizes are 1, 2, 3, 4 and 8 cars. Buy first, then the car must fit in a free slot. Every country has at least one location; larger markets have several.</p></div></div>'
      + '<div class="gt3-card"><div class="gt3-card__head"><span class="gt3-card__title">Recent transactions</span><span class="gt3-card__sub">Latest 8</span></div>'
      + (S.transactions.length ? '<div class="gt3-list">' + S.transactions.slice(0, 8).map(function (t) {
        return '<div class="gt3-row"><div class="gt3-row__main"><div class="gt3-row__title">' + esc(t.label) + '</div><div class="gt3-row__sub">' + esc(t.ownerName) + ' · ' + esc(t.type.replace(/_/g, ' ')) + '</div></div><div class="gt3-row__right"><div class="gt3-row__val ' + (t.amount < 0 ? 'gt3-row__val--bad' : 'gt3-row__val--good') + '">' + (t.amount < 0 ? '−' : '+') + esc(money(Math.abs(t.amount))) + '</div><div class="gt3-row__sub">' + esc(money(t.balanceAfter)) + '</div></div></div>';
      }).join('') + '</div>' : '<div class="gt3-empty">No transactions yet. Buy a car or enter a race to start.</div>')
      + '</div></div>';
  }

  /* ── Cars ──────────────────────────────────────────────────────────────── */
  function carCardHtml(c, canBuy, slotMode) {
    var runAnnual = c.runningCosts ? c.runningCosts.total : 0;
    var avail = availableListings(c.id);
    var newList = avail.filter(function (l) { return l.condition === 'new'; });
    var usedList = avail.filter(function (l) { return l.condition === 'used'; });
    var img = (avail.find(function (l) { return l.image; }) || {}).image || c.image;
    var newMin = newList.length ? Math.min.apply(null, newList.map(function (l) { return l.price; })) : c.newPrice;
    var usedMin = usedList.length ? Math.min.apply(null, usedList.map(function (l) { return l.price; })) : null;
    var newBtn = slotMode
      ? ''
      : '<button class="gt3-btn gt3-btn--primary" data-act="viewCarListings" data-car="' + esc(c.id) + '" data-condition="new"' + (canBuy && newList.length ? '' : ' disabled') + '>Buy new' + (newList.length ? ' (' + newList.length + ')' : '') + '</button>';
    var usedBtn = slotMode
      ? ''
      : '<button class="gt3-btn" data-act="viewCarListings" data-car="' + esc(c.id) + '" data-condition="used"' + (canBuy && usedList.length ? '' : ' disabled') + '>Buy used' + (usedList.length ? ' (' + usedList.length + ')' : '') + '</button>';
    var specsBtn = '<button class="gt3-btn gt3-btn--sm" type="button" data-spec-car="' + esc(c.id) + '">Specs</button>';
    var actions = slotMode
      ? '<div class="gt3-car__actions"><button class="gt3-btn gt3-btn--primary" type="button">Select</button>' + specsBtn + '</div>'
      : '<div class="gt3-car__actions">' + newBtn + usedBtn + specsBtn + '</div>';
    return '<article class="gt3-card gt3-car"' + (slotMode ? ' data-slot-select="' + esc(c.id) + '"' : '') + '>'
      + (img ? '<img class="gt3-car__img" src="' + esc(img) + '" alt="' + esc(c.make + ' ' + c.model) + '" loading="lazy" title="Click to enlarge" onerror="this.style.display=\'none\'">' : '<div class="gt3-car__img gt3-car__img--empty" aria-hidden="true" style="display:flex;align-items:center;justify-content:center;min-height:150px;color:#8a8a8a;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Images coming soon</div>')
      + '<div class="gt3-car__body"><div class="gt3-car__make">' + esc(c.make) + '</div><div class="gt3-car__model">' + esc(c.model) + '</div><div class="gt3-car__specs"><span class="gt3-car__spec">' + esc(c.engine) + '</span><span class="gt3-car__spec">' + esc(c.topSpeedKph) + ' km/h</span><span class="gt3-car__spec">0–100 ' + esc(Number(c.zeroTo100S).toFixed(2)) + ' s</span><span class="gt3-car__spec">' + esc(c.powerHp) + ' hp</span><span class="gt3-car__spec">' + esc(c.weightKg) + ' kg</span><span class="gt3-car__spec">' + esc(c.drive) + '</span></div>'
      + (runAnnual ? '<div class="gt3-car__run">Running ' + esc(money(runAnnual)) + ' / yr</div>' : '')
      + '<div class="gt3-inline"><span class="gt3-tag gt3-tag--accent">' + esc(c.type || c.class || 'GT3') + '</span><span class="gt3-tag">' + newList.length + ' new</span><span class="gt3-tag">' + usedList.length + ' used</span></div>'
      + '<div class="gt3-car__prices"><div class="gt3-price"><div class="gt3-price__k">New from</div><div class="gt3-price__v">' + esc(money(newMin)) + '</div></div><div class="gt3-price gt3-price--used"><div class="gt3-price__k">Used from</div><div class="gt3-price__v">' + (usedMin ? esc(money(usedMin)) : '—') + '</div></div></div>'
      + actions + '</div></article>';
  }

  function viewCars(series) {
    var canBuy = !!activeEntry();
    var title = series === 'TCR' ? 'TCR Car Market' : 'GT3 Car Market';
    var cars = (S.cars || []).filter(function (c) { return carTypeOf(c.id) === series; });
    return '<div class="gt3-section__head"><div><div class="gt3-section__title">' + esc(title) + '</div><div class="gt3-section__note">' + (series === 'TCR' ? 'TCR touring cars. Images are coming soon — every listing is still a real, unique car you can buy and race.' : 'Every listing is a unique car. Buy new from the open new cars, or used from the available used cars. A sold car returns to the market when its owner sells it.') + '</div></div><span class="gt3-tag ' + (canBuy ? 'gt3-tag--good' : 'gt3-tag--accent') + '">' + (canBuy ? esc(activeEntry().label) : 'No entry selected') + '</span></div>'
      + (cars.length ? '<div class="gt3-grid gt3-grid--cars">' + cars.map(function (c) { return carCardHtml(c, canBuy, false); }).join('') + '</div>' : '<div class="gt3-empty">No cars in this class yet.</div>');
  }

  /* ── Garage network ────────────────────────────────────────────────────── */
  function garagePanel(loc) {
    var canBuy = !!activeEntry();
    if (!loc) {
      return '<div class="gt3-map-panel__empty"><div class="gt3-kicker">World map</div><div class="gt3-map-panel__title">Choose a garage location</div><div class="gt3-note">Click any marker on the map. Every country has at least one location; larger markets have several. Scroll to zoom and drag to pan for dense regions.</div></div>';
    }
    var panelEntry = activeEntry();
    var owned = S.ownedGarages.filter(function (g) {
      return g.locationId === loc.id && panelEntry && g.ownerType === panelEntry.ownerType && g.ownerId === panelEntry.ownerId;
    });
    var ownedSlots = owned.reduce(function (n, g) { return n + Number(g.size); }, 0);
    return '<div class="gt3-kicker">Garage location</div><div class="gt3-map-panel__title">' + esc(loc.city) + '</div><div class="gt3-map-panel__sub">' + esc(loc.country) + ' · ' + esc(loc.region || '') + ' · cost index ' + esc(loc.costIndex) + '</div>'
      + (loc.island ? '<div class="gt3-tag gt3-tag--accent" style="margin-top:8px">Island nation · air/sea freight</div>' : '')
      + (ownedSlots ? '<div class="gt3-tag gt3-tag--good" style="margin-top:8px">You own ' + ownedSlots + ' slots here</div>' : '')
      + '<div class="gt3-map-panel__units">' + [1, 2, 3, 4, 8].map(function (size) {
        return '<div class="gt3-unit"><span class="gt3-unit__size" title="' + size + ' car' + (size > 1 ? 's' : '') + '">' + esc(garageSizeName(size)) + '</span><span class="gt3-unit__price">' + esc(money(loc.units[String(size)])) + ' <span class="gt3-unit__cap">' + size + ' car' + (size > 1 ? 's' : '') + '</span><span class="gt3-unit__rent">or ' + esc(money((loc.rents || {})[String(size)])) + '/month</span></span><button class="gt3-btn gt3-btn--sm' + (canBuy ? ' gt3-btn--primary' : '') + '" data-act="buyGarage" data-location="' + esc(loc.id) + '" data-size="' + size + '"' + (canBuy ? '' : ' disabled') + '>Buy / Rent</button></div>';
      }).join('') + '</div>'
      + (canBuy ? '<div class="gt3-note" style="margin-top:10px">Buying a unit adds capacity for the selected entrant. Assign cars in My Garage.</div>' : '<div class="gt3-note" style="margin-top:10px;color:var(--gt3-warn)">Choose your team or privateer entry above to buy a garage.</div>');
  }

  function ensureMapLib() {
    if (window.jsVectorMap) return Promise.resolve();
    if (mapLibPromise) return mapLibPromise;
    mapLibPromise = new Promise(function (resolve, reject) {
      if (!document.getElementById('gt3-jvm-css')) {
        var link = document.createElement('link');
        link.id = 'gt3-jvm-css';
        link.rel = 'stylesheet';
        link.href = 'vendor/jsvectormap/jsvectormap.min.css';
        document.head.appendChild(link);
      }
      var s = document.createElement('script');
      s.src = 'vendor/jsvectormap/jsvectormap.min.js';
      s.onload = function () {
        var w = document.createElement('script');
        w.src = 'vendor/jsvectormap/maps/world.js';
        w.onload = function () { resolve(); };
        w.onerror = function () { reject(new Error('world map failed')); };
        document.body.appendChild(w);
      };
      s.onerror = function () { reject(new Error('map library failed')); };
      document.body.appendChild(s);
    });
    return mapLibPromise;
  }

  function initGarageMap() {
    if (!window.jsVectorMap) return;
    var el = document.getElementById('gt3-map');
    if (!el) return;
    if (mapInstance) { try { mapInstance.destroy(); } catch (e) {} mapInstance = null; }
    mapMarkers = S.garageLocations.map(function (l) {
      return { id: l.id, name: l.city + ', ' + l.country, countryCode: l.countryCode, coords: [l.lat, l.lng] };
    });
    mapInstance = new window.jsVectorMap({
      selector: '#gt3-map',
      map: 'world',
      backgroundColor: 'transparent',
      zoomButtons: true,
      zoomOnScroll: true,
      draggable: true,
      markersSelectable: true,
      markersSelectableOne: true,
      zoomMax: 14,
      zoomStep: 1.5,
      markerStyle: {
        initial: { fill: '#f59e0b', stroke: '#08080b', strokeWidth: 1.2, r: 3.2 },
        hover: { fill: '#dc2626', r: 5 },
        selected: { fill: '#dc2626', r: 5 }
      },
      regionStyle: {
        initial: { fill: '#191920', stroke: '#2c2c35', strokeWidth: 0.5 },
        hover: { fill: '#23232c' }
      },
      markers: mapMarkers,
      onMarkerClick: function (event, index) {
        var m = mapMarkers[index];
        if (m) selectGarageLocation(m.id);
      }
    });
    if (selectedGarageLocation) {
      var idx = mapMarkers.findIndex(function (m) { return m.id === selectedGarageLocation; });
      if (idx >= 0) { try { mapInstance.setSelectedMarkers([idx]); } catch (e) {} }
    }
  }

  function selectGarageLocation(id) {
    selectedGarageLocation = id;
    var panel = document.getElementById('gt3-map-panel');
    if (panel) panel.innerHTML = garagePanel(findLocation(id));
    if (mapInstance) {
      var idx = mapMarkers.findIndex(function (m) { return m.id === id; });
      if (idx >= 0) { try { mapInstance.setSelectedMarkers([idx]); } catch (e) {} }
    }
  }

  function filterMapMarkers(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return;
    var first = S.garageLocations.find(function (l) {
      return (l.city + ' ' + l.country + ' ' + (l.region || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (!first) return;
    selectGarageLocation(first.id);
    if (mapInstance && first.countryCode && mapInstance.regions && mapInstance.regions[first.countryCode]) {
      try { mapInstance.setFocus({ region: first.countryCode, animate: true }); } catch (e) {}
    }
  }

  function viewGarages() {
    var countries = {};
    S.garageLocations.forEach(function (l) { countries[l.countryCode] = l.country; });
    var entry = activeEntry();
    if (!selectedGarageLocation && entry) {
      var owned = garagesFor(entry.ownerType, entry.ownerId);
      if (owned[0]) selectedGarageLocation = owned[0].locationId;
    }
    var loc = selectedGarageLocation ? findLocation(selectedGarageLocation) : null;
    return '<div class="gt3-section__head"><div><div class="gt3-section__title">Garage network</div><div class="gt3-section__note">' + S.garageLocations.length + ' locations across ' + Object.keys(countries).length + ' countries. Pick a marker on the map; scroll to zoom and drag to pan.</div></div><span class="gt3-tag">' + (loc ? esc(loc.city) : 'World map') + '</span></div>'
      + '<div class="gt3-map-layout">'
      + '<div class="gt3-map-card"><div class="gt3-map-toolbar"><input class="gt3-input gt3-search" id="gt3-map-search" type="search" placeholder="Find a city or country…" autocomplete="off"><button class="gt3-btn gt3-btn--sm" type="button" data-act="mapReset">Reset map</button></div><div id="gt3-map" class="gt3-map"></div><div class="gt3-map-hint">Click a marker to select a garage location. Scroll to zoom and drag to pan. ' + (entry ? 'Buying as: ' + esc(entry.label) : 'No GT entry selected.') + '</div></div>'
      + '<aside class="gt3-map-panel" id="gt3-map-panel">' + garagePanel(loc) + '</aside>'
      + '</div>';
  }

  /* ── Entries ───────────────────────────────────────────────────────────── */
  function seasonInfo(carId, productKey) {
    var se = seasonEntryForCar(carId);
    var product = (S.meta.seasonEntryProducts || {})[productKey];
    if (se) return '<div class="gt3-tag gt3-tag--good" style="margin:4px 0 10px">' + esc(se.productLabel) + ' active · ' + esc(money(se.price)) + '</div>';
    if (!product) return '';
    var paid = S.entries.filter(function (e) { return e.ownedCarId === carId && e.status !== 'withdrawn'; })
      .reduce(function (n, e) { return n + Number(e.entryFee); }, 0);
    return '<div class="gt3-breakdown" style="margin:4px 0 10px"><div class="gt3-breakdown__row"><span>' + esc(product.label) + '</span><strong>' + esc(money(product.price)) + '</strong></div><div class="gt3-breakdown__row"><span>Entry fees already paid on this car</span><strong>' + esc(money(paid)) + '</strong></div><div class="gt3-breakdown__row gt3-breakdown__total"><span>Net after automatic refunds</span><span>' + esc(money(product.price - paid)) + '</span></div><div class="gt3-breakdown__note">Covers every round in ' + esc(S.meta.season) + '. Transport and support remain per race.</div></div>';
  }

  function permissionsCard() {
    var m = me();
    if (!m) return '';
    // Anyone who owns a GT team acts as its TP — including driver accounts that
    // own a team. They approve/deny requests for their own teams even though
    // their racing identity role stays 'driver'.
    var ownedTeams = (S.teams || []).filter(function (t) { return t && t.ownerId === m.id; });
    var ownedNames = ownedTeams.map(function (t) { return t.name; });
    var isTp = m.role === 'tp' || ownedNames.length > 0;
    var myTpTeams = ownedNames.concat((m.tpTeams || []).map(function (t) { return String(t); }));
    var teamMatch = function (r) {
      return !myTpTeams.length || myTpTeams.some(function (t) { return teamKeyNorm(t) === teamKeyNorm(r.baseTeam); });
    };
    var canDecide = function (r) {
      if (!isTp || r.status !== 'pending') return false;
      if (m.role === 'tp') return teamMatch(r);
      return ownedNames.some(function (t) { return teamKeyNorm(t) === teamKeyNorm(r.baseTeam); });
    };
    var rows = (S.permissionRequests || []).filter(function (r) {
      if (r.driverId === m.id) return true;
      return isTp && r.status === 'pending' && teamMatch(r);
    });
    if (!rows.length) return '';
    var pending = rows.filter(function (r) { return canDecide(r); }).length;
    return '<div class="gt3-card gt3-section"><div class="gt3-card__head"><span class="gt3-card__title">Permission requests</span><span class="gt3-card__sub">' + (isTp ? pending + ' awaiting a TP decision' : rows.length + ' request(s)') + '</span></div><div class="gt3-card__body">'
      + '<div class="gt3-note" style="margin-bottom:8px">Contracted drivers need their team principal\'s approval before a GT entry. These requests are also delivered to Mail.</div>'
      + '<div class="gt3-list">' + rows.map(function (r) {
        var statusTag = r.status === 'approved' ? 'gt3-tag--good' : (r.status === 'pending' ? 'gt3-tag--accent' : 'gt3-tag--muted');
        return '<div class="gt3-row"><div class="gt3-row__main"><div class="gt3-row__title">' + esc(r.driverName) + ' · ' + esc(r.raceName) + '</div><div class="gt3-row__sub">' + esc(r.baseTeam) + ' → ' + esc(r.targetEntrantName || 'GT entry') + ' · requested ' + esc((r.requestedAt || '').slice(0, 10)) + '</div></div><div class="gt3-row__right"><span class="gt3-tag ' + statusTag + '">' + esc(r.status) + '</span>' + (canDecide(r) ? ' <button class="gt3-btn gt3-btn--sm gt3-btn--good" data-act="approvePermission" data-request="' + esc(r.id) + '">Approve</button> <button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="denyPermission" data-request="' + esc(r.id) + '">Deny</button>' : '') + '</div></div>';
      }).join('') + '</div>'
      + (isTp && pending ? '<div class="gt3-inline" style="margin-top:10px"><button class="gt3-btn gt3-btn--sm" data-act="approveAllPermissions" type="button">Approve all pending </button></div>' : '')
      + '</div></div>';
  }

  function viewEntries() {
    var entry = activeEntry();
    var owned = entry ? carsFor(entry.ownerType, entry.ownerId).map(function (c) { return { car: c, owner: entry }; }) : [];
    var products = S.meta.seasonEntryProducts || {};
    var activeSeason = (S.seasonEntries || []).filter(function (e) {
      return e.status !== 'withdrawn' && entry && e.ownerType === entry.ownerType && e.ownerId === entry.ownerId;
    });
    var seasonCard = !S.races.length ? '' : '<div class="gt3-card gt3-section"><div class="gt3-card__head"><span class="gt3-card__title">Full-season entry</span><span class="gt3-card__sub">One car · every round</span></div><div class="gt3-card__body">'
      + '<div class="gt3-note" style="margin-bottom:10px">A season entry covers the <strong>entry fee</strong> for every round with one car. Transport and the optional race support package are still charged per round. Later rounds can be ordered now — transport is recalculated in date order and any difference is settled automatically.</div>'
      + (owned.length ? '<div class="gt3-form"><div class="gt3-form__row"><div class="gt3-field"><label>Car</label><select class="gt3-select" id="gt3-season-car">' + owned.map(function (x) {
        var se = seasonEntryForCar(x.car.id);
        return '<option value="' + esc(x.car.id) + '">' + esc(x.car.make + ' ' + x.car.model + ' · ' + x.owner.label) + (se ? ' · season active' : '') + '</option>';
      }).join('') + '</select></div><div class="gt3-field"><label>Package</label><select class="gt3-select" id="gt3-season-product">' + Object.keys(products).map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(products[k].label) + ' · ' + esc(money(products[k].price)) + '</option>';
      }).join('') + '</select></div></div><div id="gt3-season-info"></div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" data-act="buySeason" type="button">Buy season entry</button><span class="gt3-note">Entry fees already paid on this car are refunded automatically.</span></div></div>' : '<div class="gt3-empty">Buy a car first to take a full-season entry.</div>')
      + (activeSeason.length ? '<div class="gt3-list" style="margin-top:12px">' + activeSeason.map(function (se) {
        var car = findOwnedCar(se.ownedCarId);
        return '<div class="gt3-row"><div class="gt3-row__main"><div class="gt3-row__title">' + esc(car ? car.make + ' ' + car.model : se.carLabel) + '</div><div class="gt3-row__sub">' + esc(se.ownerName) + ' · ' + esc(se.productLabel) + '</div></div><div class="gt3-row__right"><span class="gt3-tag gt3-tag--good">Season active</span><div class="gt3-row__sub">' + esc(money(se.price)) + '</div></div></div>';
      }).join('') + '</div>' : '')
      + '</div></div>';

    return '<div class="gt3-section__head"><div><div class="gt3-section__title">Race entries</div><div class="gt3-section__note">One entry per driver per round. Cars can be entered by their team or by a privateer driver. Transport is calculated at checkout, and you can order future rounds early.</div></div><span class="gt3-tag">' + S.entries.filter(function (e) { return e.status !== 'withdrawn'; }).length + ' total entries</span></div>'
      + permissionsCard()
      + seasonCard
      + (S.races.length ? '<div class="gt3-card"><div class="gt3-list">' + S.races.map(function (r) {
        var es = entriesForRace(r.id);
        return '<div class="gt3-race"><div class="gt3-race__date"><div class="gt3-race__day">' + esc(parseDate(r.startDate).getUTCDate()) + '</div><div class="gt3-race__mon">' + esc(monthShort(r.startDate)) + '</div></div><div class="gt3-race__main"><div class="gt3-race__name">R' + r.round + ' · ' + esc(r.name) + '</div><div class="gt3-race__meta">' + esc(fmtDate(r.startDate)) + (r.days === 2 ? ' – ' + esc(fmtDate(r.endDate)) : '') + ' · ' + esc(r.format) + ' · ' + esc(r.city) + ' · entry ' + esc(money(r.entryFee)) + ' · report by ' + esc(fmtDate(r.arrivalDeadline)) + '</div>'
          + (es.length ? '<div class="gt3-inline" style="margin-top:6px">' + es.map(function (e) {
            return '<span class="gt3-tag">' + esc(e.driverName) + ' · ' + esc(e.entrantName) + ' <button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="withdraw" data-entry="' + esc(e.id) + '" title="Withdraw (local test refund)">✕</button></span>';
          }).join('') + '</div>' : '<div class="gt3-row__sub" style="margin-top:5px">No entries yet.</div>')
          + '</div><div class="gt3-race__side"><span class="gt3-tag ' + (es.length ? 'gt3-tag--good' : 'gt3-tag--muted') + '">' + es.length + ' entered</span>' + (r.arrivalDeadline && r.arrivalDeadline < S.meta.currentDate ? '<span class="gt3-tag gt3-tag--muted">Closed</span>' : '<button class="gt3-btn gt3-btn--primary" data-act="enter" data-race="' + esc(r.id) + '">Enter</button>') + '</div></div>';
      }).join('') + '</div></div>' : '<div class="gt3-card"><div class="gt3-empty">The GT calendar has not been published yet. Rounds will appear here once it is.</div></div>');
  }

  /* ── Teams ─────────────────────────────────────────────────────────────── */
  function teamSeriesList(t, season) {
    var key = String(season || (S.meta && S.meta.season) || '2024');
    var raw = t && t.seriesBySeason && t.seriesBySeason[key];
    if (!raw) raw = t && t.series;
    var list = (Array.isArray(raw) ? raw : String(raw || 'GT3').split(/[+,]/))
      .map(function (x) { return String(x || '').trim().toUpperCase(); })
      .filter(function (x, i, a) { return (x === 'GT3' || x === 'TCR') && a.indexOf(x) === i; });
    return list.length ? list : ['GT3'];
  }
  function teamHome(t) {
    var gs = (S.ownedGarages || []).filter(function (g) { return g.ownerType === 'team' && g.ownerId === t.id; });
    gs.sort(function (a, b) {
      return (Number(b.size) || 0) - (Number(a.size) || 0)
        || (Number(b.unitPrice) || 0) - (Number(a.unitPrice) || 0);
    });
    return gs[0] || null;
  }

  function viewTeams() {
    var m = me();
    var dashboard = (options.mode || 'full') === 'facilities';
    var list = dashboard ? S.teams.filter(function (t) { return m && t.ownerId === m.id; }) : S.teams;
    return '<div class="gt3-section__head"><div><div class="gt3-section__title">' + (dashboard ? 'My GT team' : 'GT teams') + '</div><div class="gt3-section__note">' + (dashboard ? 'Your team, its budget, garage and the drivers and juniors you have hired. Other teams are listed on the public Teams page.' : 'Every GT team in the series. Open a team on the public Teams page for its full profile.') + '</div></div><span class="gt3-tag">' + list.length + (list.length === 1 ? ' team' : ' teams') + '</span></div>'
      + (dashboard && list.length ? '' : '<div class="gt3-card gt3-section"><div class="gt3-card__head"><span class="gt3-card__title">Create a team</span><span class="gt3-card__sub">Funded from ' + esc(m ? m.name : 'your wallet') + '</span></div><div class="gt3-card__body"><form class="gt3-form" id="gt3-create-team"><div class="gt3-form__row"><div class="gt3-field"><label>Team name</label><input class="gt3-input" name="name" maxlength="48" placeholder="e.g. Apex Endurance" required></div><div class="gt3-field"><label>Initial team budget</label><input class="gt3-input" name="deposit" type="number" min="0" step="50000" value="500000" required></div></div><div class="gt3-form__row"><div class="gt3-field"><label>Racing this season</label><div class="gt3-inline"><label class="gt3-check"><input type="checkbox" name="series" value="GT3" checked> GT3</label><label class="gt3-check"><input type="checkbox" name="series" value="TCR"> TCR</label></div></div><div class="gt3-field"><label>Primary colour</label><input class="gt3-input" name="colorPrimary" type="color" value="#dc2626"></div><div class="gt3-field"><label>Secondary colour</label><input class="gt3-input" name="colorSecondary" type="color" value="#f59e0b"></div></div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" type="submit">Create team</button><span class="gt3-note">Signup fee <strong>' + esc(money(S.meta.teamSignupFee || 300000)) + '</strong> + deposit. Your wallet: <strong>' + esc(money(m ? m.wallet : 0)) + '</strong></span></div><div class="gt3-note" style="color:var(--gt3-warn)">' + esc(carBuyingBlockedMessage() || CAR_BUYING_RESTRICTED) + ' Creating a team does not unlock car buying yet. GT4 and other GT series will appear in the series list when those grids open.</div></form></div></div>')
      + (list.length ? '<div class="gt3-grid gt3-grid--2">' + list.map(function (t) {
        var isOwner = t.ownerId === m.id;
        var home = teamHome(t);
        var seriesNow = teamSeriesList(t);
        var cars = carsFor('team', t.id);
        var garages = garagesFor('team', t.id);
        var drivers = t.driverIds.map(findDriver).filter(Boolean);
        var juniors = (t.juniorIds || []).map(findDriver).filter(Boolean);
        var hasHq = teamHasHq(t.id);
        var contracts = (S.gt3Contracts || []).filter(function (c) { return c.teamId === t.id && c.status === 'active'; });
        var auction = t.auction && t.auction.status === 'live' ? t.auction : null;
        return '<article class="gt3-card gt3-team" style="border-top:3px solid ' + esc(t.colorPrimary) + '"><div class="gt3-team__top"><div class="gt3-team__badge' + (t.logo ? ' gt3-team__badge--logo' : '') + '" style="' + (t.logo ? '' : 'background:' + esc(t.colorPrimary)) + '">' + (t.logo ? '<img src="' + esc(t.logo) + '" alt="' + esc(t.name) + '">' : esc(t.name.slice(0, 1).toUpperCase())) + '</div><div><div class="gt3-team__name">' + esc(t.name) + (home && BTG.flagImg ? ' ' + BTG.flagImg(home.countryCode, 18, 12) : '') + '</div><div class="gt3-team__owner">Owner: ' + esc(t.ownerName) + (home ? ' · Home: ' + esc(home.city) + ', ' + esc(home.country) : '') + '</div></div><div class="gt3-team__money"><strong>' + esc(money(t.budget)) + '</strong><span>Team budget</span></div></div><div class="gt3-team__meta"><span class="gt3-tag gt3-tag--accent">' + esc(seriesNow.join(' + ')) + '</span><span class="gt3-tag">' + drivers.length + ' drivers</span><span class="gt3-tag">' + juniors.length + ' juniors</span><span class="gt3-tag">' + cars.length + ' cars</span><span class="gt3-tag">' + garages.reduce(function (n, g) { return n + Number(g.size); }, 0) + ' slots</span>' + (isOwner ? '<span class="gt3-tag gt3-tag--good">Your team</span>' : '') + '</div><div class="gt3-team__drivers">' + (drivers.length ? drivers.map(function (d) {
          return '<span class="gt3-team__driver">' + esc(d.name) + (isOwner ? ' <button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="removeDriver" data-team="' + esc(t.id) + '" data-driver="' + esc(d.id) + '">✕</button>' : '') + '</span>';
        }).join('') : '<span class="gt3-note">No drivers signed yet.</span>') + '</div>'
          + '<div class="gt3-team__drivers">' + (juniors.length ? juniors.map(function (d) {
            return '<span class="gt3-team__driver">' + esc(d.name) + (isOwner ? ' <button class="gt3-btn gt3-btn--sm" data-act="promoteJunior" data-team="' + esc(t.id) + '" data-driver="' + esc(d.id) + '" title="Promote to race driver">↑</button> <button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="removeJunior" data-team="' + esc(t.id) + '" data-driver="' + esc(d.id) + '" title="Remove junior">✕</button>' : '') + '</span>';
          }).join('') : '<span class="gt3-note">' + (hasHq ? 'No juniors signed yet.' : 'Sign a Team HQ (8-car) to add juniors.') + '</span>') + '</div>'
          + (cars.length ? '<div class="gt3-note" style="margin-bottom:8px">Cars: ' + esc(cars.map(function (c) { return c.make + ' ' + c.model + ' (' + c.condition + ')'; }).join(' · ')) + '</div>' : '')
          + (isOwner && cars.length ? '<div class="gt3-team__assign" style="margin-bottom:8px">' + cars.map(function (c) {
              var eligible = (t.driverIds || []).slice();
              if (findDriver(t.ownerId) && eligible.indexOf(t.ownerId) === -1) eligible.unshift(t.ownerId);
              return '<div class="gt3-inline" style="justify-content:space-between;gap:8px;margin-top:4px"><span class="gt3-note">' + esc(c.make + ' ' + c.model) + '</span><select class="gt3-select" data-assign-driver="' + esc(c.id) + '"><option value="">Unassigned</option>' + eligible.map(function (id) { var d = findDriver(id); if (!d) return ''; return '<option value="' + esc(id) + '"' + (c.driverId === id ? ' selected' : '') + '>' + esc(d.name) + (id === t.ownerId ? ' (owner)' : '') + '</option>'; }).join('') + '</select></div>';
            }).join('') + '</div>' : '')
          + (garages.length ? '<div class="gt3-note" style="margin-bottom:8px">Garages: ' + esc(garages.map(function (g) { return g.city + ' (' + (g.name || garageSizeName(g.size)) + ')'; }).join(' · ')) + '</div>' : '')
          + (t.pendingName ? '<div class="gt3-note" style="margin-bottom:8px;color:var(--gt3-warn)">Becomes <strong>' + esc(t.pendingName) + '</strong> from ' + esc(t.pendingSeason) + '.</div>' : '')
          + (auction ? '<div class="gt3-note" style="margin-bottom:8px;color:var(--gt3-accent)">FOR SALE · starting ' + esc(money(auction.startingBid)) + (auction.highestBid ? ' · highest ' + esc(money(auction.highestBid)) + ' by ' + esc(auction.highestBidderName) : ' · no bids yet') + ' · ' + esc(timeLeftText(auction.endsAt)) + ' left</div>' : '')
          + (t.soldFor ? '<div class="gt3-note" style="margin-bottom:8px">Last sale: ' + esc(money(t.soldFor)) + '</div>' : '')
          + (isOwner ? '<div class="gt3-note" style="margin-bottom:8px">Owner salary: ' + esc(money(t.salaryAnnual || 0)) + '/yr' + (t.salaryMonthly ? ' · ' + esc(money(t.salaryMonthly)) + '/month' : '') + ' · cap ' + esc(money(Math.floor(Number(t.racingIncome || 0) * 0.15))) + ' (15% of racing income)' : '') + '</div>'
          + (contracts.length ? '<div class="gt3-note" style="margin-bottom:8px">Contracts: ' + esc(contracts.map(function (c) { return c.driverName + ' · ' + (c.type === 'season' ? 'Season ' + c.season : 'Race ' + (c.raceName || '')) + (c.paySeat ? ' · pays ' + money(c.seatFee) : ''); }).join(' · ')) + '</div>' : '')
          + (isOwner ? '<div class="gt3-inline" style="margin-bottom:8px"><span class="gt3-note">Racing in ' + esc(S.meta.season) + '</span><select class="gt3-select" data-team-series="' + esc(t.id) + '">'
              + [['GT3', 'GT3 only'], ['TCR', 'TCR only'], ['GT3,TCR', 'GT3 + TCR']].map(function (o) {
                  var want = o[0].split(',');
                  var cur = want.length === seriesNow.length && want.every(function (x) { return seriesNow.indexOf(x) !== -1; });
                  return '<option value="' + o[0] + '"' + (cur ? ' selected' : '') + '>' + o[1] + '</option>';
                }).join('')
              + '</select></div>' : '')
          + '<div class="gt3-team__actions">' + (isOwner ? (cars.length ? '<button class="gt3-btn gt3-btn--primary" data-act="signContract" data-team="' + esc(t.id) + '">Sign driver</button>' : '<span class="gt3-note">Buy a car to sign a driver.</span>') + (hasHq ? '<button class="gt3-btn" data-act="addJunior" data-team="' + esc(t.id) + '">Add junior</button>' : '') + '<button class="gt3-btn" data-act="depositTeam" data-team="' + esc(t.id) + '">Add funds</button><button class="gt3-btn" data-act="teamSalary" data-team="' + esc(t.id) + '">Salary</button><button class="gt3-btn" data-act="teamLogo" data-team="' + esc(t.id) + '">Logo</button><button class="gt3-btn" data-act="renameTeam" data-team="' + esc(t.id) + '">Rename</button>' + (auction ? (auction.highestBidderId ? '' : '<button class="gt3-btn gt3-btn--danger" data-act="cancelTeamSale" data-team="' + esc(t.id) + '">Cancel sale</button>') : '<button class="gt3-btn" data-act="sellTeam" data-team="' + esc(t.id) + '">Sell team</button>') : '') + (!isOwner && auction ? '<button class="gt3-btn gt3-btn--primary" data-act="bidTeam" data-team="' + esc(t.id) + '">Bid · ' + esc(money(auction.highestBid || auction.startingBid)) + '</button>' : '') + '' + (S.races.length ? '<button class="gt3-btn" data-act="enterTeam" data-team="' + esc(t.id) + '">Enter a race</button>' : '') + '</div></article>';
      }).join('') + '</div>' : '<div class="gt3-empty">No GT teams yet. Create the first one above.</div>');
  }

  /* ── My garage ─────────────────────────────────────────────────────────── */
  function viewDiscounts() {
    var all = S.drivers;
    var anyActive = function (d) { var x = driverDiscounts(d); return !!(x.garage.enabled || x.GT3.enabled || x.TCR.enabled); };
    var activeCount = all.filter(anyActive).length;
    var query = discountQuery.trim().toLowerCase();
    var rows = all.filter(function (d) {
      if (discountFilter === 'active' && !anyActive(d)) return false;
      if (discountFilter === 'inactive' && anyActive(d)) return false;
      if (!query) return true;
      return (d.name + ' ' + (d.baseSeries || '') + ' ' + (d.team || '')).toLowerCase().indexOf(query) >= 0;
    });
    var perPage = 25;
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (discountPage >= pages) discountPage = pages - 1;
    if (discountPage < 0) discountPage = 0;
    var pageRows = rows.slice(discountPage * perPage, discountPage * perPage + perPage);
    var filters = [['all', 'All', all.length], ['active', 'Active', activeCount], ['inactive', 'Inactive', all.length - activeCount]];
    function discountCell(d, kind) {
      var c = driverDiscounts(d)[kind];
      return '<td><div class="gt3-inline"><span class="gt3-pill' + (c.enabled ? (c.used ? ' gt3-pill--muted' : '') : ' gt3-pill--muted') + '">' + (c.enabled ? (c.used ? 'Used' : 'Available') : 'Off') + '</span>'
        + '<button class="gt3-btn gt3-btn--sm' + (c.enabled ? ' gt3-btn--good' : '') + '" data-act="toggleDiscount" data-driver="' + esc(d.id) + '" data-kind="' + kind + '" data-enabled="' + (c.enabled ? '1' : '0') + '">' + (c.enabled ? 'Turn off' : 'Enable') + '</button></div></td>';
    }
    return '<div class="gt3-section__head"><div><div class="gt3-section__title">Admin driver discounts</div><div class="gt3-section__note">50% off a driver\'s first garage, first GT3 car and first TCR car. Each category is separate; re-enabling resets that category\'s use.</div></div><span class="gt3-tag">' + activeCount + ' active</span></div>'
      + '<div class="gt3-card gt3-discounts">'
      + '<div class="gt3-discounts__bar"><input class="gt3-input gt3-discounts__search" id="gt3-discount-search" type="search" placeholder="Search driver, series or team" value="' + esc(discountQuery) + '">'
      + '<div class="gt3-discounts__filters">' + filters.map(function (f) {
        return '<button class="gt3-btn gt3-btn--sm' + (discountFilter === f[0] ? ' gt3-btn--primary' : '') + '" type="button" data-discount-filter="' + f[0] + '">' + esc(f[1]) + ' <span class="gt3-discounts__count">' + f[2] + '</span></button>';
      }).join('') + '</div></div>'
      + (pageRows.length ? '<div class="gt3-table-wrap"><table class="gt3-table"><thead><tr><th>Driver</th><th>Series / team</th><th>Garage</th><th>GT3 car</th><th>TCR car</th></tr></thead><tbody>'
        + pageRows.map(function (d) {
          return '<tr><td><div class="gt3-table__strong">' + esc(d.name) + '</div></td>'
            + '<td class="gt3-table__muted">' + esc(d.baseSeries || 'GT3') + ' · ' + esc(d.team || 'Privateer') + '</td>'
            + discountCell(d, 'garage') + discountCell(d, 'GT3') + discountCell(d, 'TCR') + '</tr>';
        }).join('') + '</tbody></table></div>' : '<div class="gt3-empty">No drivers match this filter.</div>')
      + '<div class="gt3-discounts__foot"><span class="gt3-note">' + rows.length + ' driver(s) · page ' + (discountPage + 1) + ' of ' + pages + '</span>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--sm" type="button" data-discount-page="prev"' + (discountPage <= 0 ? ' disabled' : '') + '>Previous</button><button class="gt3-btn gt3-btn--sm" type="button" data-discount-page="next"' + (discountPage >= pages - 1 ? ' disabled' : '') + '>Next</button></div></div>'
      + '</div>';
  }

  function ownerLabelOf(car) {
    if (car.ownerType === 'team') {
      var t = findTeam(car.ownerId);
      return t ? t.name : (car.ownerName || car.ownerId);
    }
    var d = findDriver(car.ownerId);
    return d ? d.name : (car.ownerName || car.ownerId);
  }

  function viewOwnership() {
    var all = S.ownedCars || [];
    var query = ownerCarQuery.trim().toLowerCase();
    var rows = all.filter(function (c) {
      if (ownerCarFilter === 'driver' && c.ownerType !== 'driver') return false;
      if (ownerCarFilter === 'team' && c.ownerType !== 'team') return false;
      if (!query) return true;
      var g = findGarage(c.homeGarageId) || {};
      var buyListing = c.listingId ? (S.carListings || []).find(function (l) { return l.id === c.listingId; }) : null;
      var saleListing = c.listingId ? (S.carListings || []).find(function (l) { return l.id === c.listingId && l.status === 'available'; }) : null;
      var soldCity = buyListing && buyListing.city ? buyListing.city + ' ' + (buyListing.country || '') : '';
      var saleCity = saleListing && saleListing.city ? saleListing.city + ' ' + (saleListing.country || '') : '';
      var hay = (c.make + ' ' + c.model + ' ' + ownerLabelOf(c) + ' ' + (g.city || '') + ' ' + (g.country || '') + ' ' + soldCity + ' ' + saleCity).toLowerCase();
      return hay.indexOf(query) >= 0;
    });
    var perPage = 25;
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (ownerCarPage >= pages) ownerCarPage = pages - 1;
    if (ownerCarPage < 0) ownerCarPage = 0;
    var pageRows = rows.slice(ownerCarPage * perPage, ownerCarPage * perPage + perPage);
    var privateer = all.filter(function (c) { return c.ownerType === 'driver'; }).length;
    var teamCars = all.length - privateer;
    var filters = [['all', 'All', all.length], ['driver', 'Privateer', privateer], ['team', 'Team', teamCars]];

    return '<div class="gt3-section__head"><div><div class="gt3-section__title">Car ownership</div><div class="gt3-section__note">Every car in the GT marketplace and who holds it. Admins only. In-world date: ' + esc(S.meta ? fmtDate(S.meta.currentDate) : '1 Jun 2024') + '</div></div><span class="gt3-tag">' + all.length + ' cars</span></div>'
      + '<div class="gt3-card gt3-discounts">'
      + '<div class="gt3-discounts__bar"><input class="gt3-input gt3-discounts__search" id="gt3-ownership-search" type="search" placeholder="Search car, owner or garage" value="' + esc(ownerCarQuery) + '">'
      + '<div class="gt3-discounts__filters">' + filters.map(function (f) {
        return '<button class="gt3-btn gt3-btn--sm' + (ownerCarFilter === f[0] ? ' gt3-btn--primary' : '') + '" type="button" data-owner-filter="' + f[0] + '">' + esc(f[1]) + ' <span class="gt3-discounts__count">' + f[2] + '</span></button>';
      }).join('') + '</div></div>'
      + (pageRows.length ? '<div class="gt3-table-wrap"><table class="gt3-table"><thead><tr><th>Car</th><th>Owner</th><th>Garage</th><th>Sold in</th><th>Condition</th><th>KM</th><th>Paid</th><th>Running</th><th>Purchased</th><th>Liveries</th></tr></thead><tbody>'
        + pageRows.map(function (c) {
          var g = findGarage(c.homeGarageId);
          var model = findCar(c.carId) || {};
          var bought = c.listingId ? (S.carListings || []).find(function (l) { return l.id === c.listingId; }) : null;
          var saleListing = c.listingId ? (S.carListings || []).find(function (l) { return l.id === c.listingId && l.status === 'available'; }) : null;
          var soldIn = bought && bought.city ? bought.city + ', ' + (bought.country || '') : '—';
          if (saleListing && saleListing.city) soldIn = (bought && bought.city ? soldIn + ' · ' : '') + 'For sale · ' + saleListing.city + ', ' + (saleListing.country || '');
          var img = c.image || model.image || '';
          return '<tr><td><div class="gt3-own-car">' + (img ? '<img class="gt3-own-thumb" src="' + esc(img) + '" alt="' + esc(c.make + ' ' + c.model) + '" loading="lazy" title="Click to enlarge" onerror="this.style.display=\'none\'">' : '<div class="gt3-own-thumb gt3-own-thumb--empty" aria-hidden="true"></div>') + '<div><div class="gt3-table__strong">' + esc(c.make + ' ' + c.model) + '</div><span class="gt3-pill">' + esc(carTypeOf(c.carId)) + '</span></div></div></td>'
            + '<td>' + (c.ownerType === 'team' ? '<span class="gt3-pill">Team</span> ' : '<span class="gt3-pill gt3-pill--muted">Privateer</span> ') + '<span class="gt3-table__strong">' + esc(ownerLabelOf(c)) + '</span></td>'
            + '<td class="gt3-table__muted">' + (g ? esc(g.city + ', ' + g.country) : '—') + '</td>'
            + '<td class="gt3-table__muted">' + esc(soldIn) + '</td>'
            + '<td>' + esc(c.condition) + '</td>'
            + '<td>' + esc((c.km || 0).toLocaleString('en-GB')) + '</td>'
            + '<td>' + esc(money(c.price)) + '</td>'
            + '<td class="gt3-table__muted">' + (c.runningCostAnnual ? esc(money(c.runningCostAnnual)) + '/yr' : '—') + '</td>'
            + '<td class="gt3-table__muted">' + (c.purchasedAt ? esc(fmtDate(String(c.purchasedAt).slice(0, 10))) : '—') + '</td>'
            + '<td><button class="gt3-btn gt3-btn--sm" type="button" data-view-liveries="' + esc(c.carId) + '">View liveries</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="gt3-empty">No cars match this filter.</div>')
      + '<div class="gt3-discounts__foot"><span class="gt3-note">' + rows.length + ' car(s) · page ' + (ownerCarPage + 1) + ' of ' + pages + '</span>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--sm" type="button" data-owner-page="prev"' + (ownerCarPage <= 0 ? ' disabled' : '') + '>Previous</button><button class="gt3-btn gt3-btn--sm" type="button" data-owner-page="next"' + (ownerCarPage >= pages - 1 ? ' disabled' : '') + '>Next</button></div></div>'
      + '</div>';
  }

  function viewGarage() {
    var o = activeEntry();
    if (!o) return '<div class="gt3-card"><div class="gt3-empty">No GT entry yet. Cars are privateer-only for now — race as a privateer to buy one. Teams can be created, but team car sales open later.<br><br><button class="gt3-btn gt3-btn--primary" data-act="goTeams">Go to Teams</button></div></div>';
    var cars = carsFor(o.ownerType, o.ownerId);
    var garages = garagesFor(o.ownerType, o.ownerId);
    var capacity = garageCapacity(o.ownerType, o.ownerId);
    var teams = myTeams();
    return (carBuyingBlocked() ? '<div class="gt3-note gt3-section" style="color:var(--gt3-warn)">' + esc(carBuyingBlockedMessage() || CAR_BUYING_RESTRICTED) + '</div>' : '')
      + '<div class="gt3-section__head"><div><div class="gt3-section__title">My garage</div><div class="gt3-section__note">' + esc(o.label) + ' · ' + cars.length + ' / ' + capacity + ' slots used · ' + esc(money(o.wallet)) + ' available</div></div><span class="gt3-tag">' + esc(o.short) + '</span></div>'
      + (garages.length ? '<div class="gt3-grid gt3-grid--3 gt3-section">' + garages.map(function (g) {
        var used = garageOccupancy(g.id);
        var free = Math.max(0, Number(g.size) - used);
        var actions = '';
        if (free > 0) actions += '<button class="gt3-btn gt3-btn--sm gt3-btn--primary" data-act="buyCarForGarage" data-garage="' + esc(g.id) + '">Buy car · ' + free + ' free</button>';
        if (used > 0 && garages.some(function (x) { return x.id !== g.id && freeSlots(x) > 0; })) actions += '<button class="gt3-btn gt3-btn--sm" data-act="moveCars" data-garage="' + esc(g.id) + '">Move cars</button>';
        if (g.ownership !== 'rented' && g.runningCosts) actions += '<button class="gt3-btn gt3-btn--sm" data-act="garageCosts" data-garage="' + esc(g.id) + '">Costs</button>';
        if (g.ownerType === 'driver' && g.ownership !== 'rented' && used === 0 && teams.length) actions += '<button class="gt3-btn gt3-btn--sm" data-act="transferGarage" data-garage="' + esc(g.id) + '">Move to team (20%)</button>';
        if (g.ownership !== 'rented' && used === 0) actions += '<button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="sellGarage" data-garage="' + esc(g.id) + '">Sell · +' + esc(money(Math.round(Number(g.price || 0) * 0.2))) + '</button>';
        if (g.ownership === 'rented' && used === 0) actions += '<button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="endGarageRental" data-garage="' + esc(g.id) + '">End rental</button>';
        return '<div class="gt3-card gt3-garage"><div class="gt3-garage__head"><div class="gt3-garage__city">' + esc(g.city) + '</div><div class="gt3-garage__country">' + esc(g.country) + ' · ' + esc(g.name || garageSizeName(g.size)) + ' · ' + used + '/' + g.size + ' used · ' + free + ' empty</div></div><div class="gt3-card__body"><div class="gt3-bar"><i style="width:' + Math.round(used / g.size * 100) + '%"></i></div><div class="gt3-note" style="margin-top:8px">' + (g.ownership === 'rented' ? 'Rented · ' + esc(money(g.rentMonthly)) + '/month · paid until ' + esc(g.rentPaidUntil) : 'Owned · paid ' + esc(money(g.price)) + (g.runningCostAnnual ? ' · running ' + esc(money(g.runningCostAnnual)) + '/yr' : '')) + '</div>' + (actions ? '<div class="gt3-inline" style="margin-top:10px">' + actions + '</div>' : '') + '</div></div>';
      }).join('') + '</div>' : '<div class="gt3-card gt3-section"><div class="gt3-empty">No garages yet. Buy one from the Garage Network tab first, then a car.</div><div style="text-align:center;padding-bottom:18px"><button class="gt3-btn gt3-btn--primary" data-act="goGarages">Browse garages</button></div></div>')
      + '<div class="gt3-section__head"><div class="gt3-section__title">Cars</div><div class="gt3-section__note">Cars are bought into an empty garage slot. A car needs a home garage; enter a race from there or from its last circuit.</div></div>'
      + (cars.length ? '<div class="gt3-list gt3-card">' + cars.map(function (c) {
        var garageOpts = garages.map(function (g) {
          var free = freeSlots(g);
          var full = free < 1 && g.id !== c.homeGarageId;
          return '<option value="' + esc(g.id) + '"' + (g.id === c.homeGarageId ? ' selected' : '') + (full ? ' disabled' : '') + '>' + esc(g.city) + ' (' + (g.size - garageOccupancy(g.id)) + ' free)</option>';
        }).join('');
        return '<div class="gt3-row"><div class="gt3-row__main"><div class="gt3-row__title">' + esc(c.make + ' ' + c.model) + '</div><div class="gt3-row__sub">' + esc(c.condition) + ' · ' + esc((c.km || 0).toLocaleString('en-GB')) + ' km · paid ' + esc(money(c.price)) + ' · ' + esc(o.label) + (c.runningCostAnnual ? ' · running ' + esc(money(c.runningCostAnnual)) + '/yr' : '') + (c.transit ? ' · in transit to ' + esc(c.transit.toLabel) + ' · arrives ' + esc(c.transit.arriveAt) + ' (' + esc(c.transit.days) + 'd)' : '') + '</div></div><div class="gt3-row__right"><div class="gt3-inline"><select class="gt3-select" data-assign-car="' + esc(c.id) + '">' + garageOpts + '</select>' + (c.ownerType === 'driver' && teams.length ? '<button class="gt3-btn gt3-btn--sm" data-act="moveCarToTeam" data-car="' + esc(c.id) + '">Move to team (20%)</button>' : '') + (c.runningCosts ? '<button class="gt3-btn gt3-btn--sm" data-act="carCosts" data-car="' + esc(c.id) + '">Costs</button>' : '') + '<button class="gt3-btn gt3-btn--sm gt3-btn--danger" data-act="sellCar" data-car="' + esc(c.id) + '">Sell · +' + esc(money(Math.round(Number(c.price || 0) * 0.4))) + '</button></div></div></div>';
      }).join('') + '</div>' : '<div class="gt3-card"><div class="gt3-empty">No cars yet. Use an empty garage slot above to buy one.</div></div>');
  }

  /* ── View binding ──────────────────────────────────────────────────────── */
  function bindView() {
    if (tab === 'garages') {
      var q = document.getElementById('gt3-map-search');
      if (q) q.addEventListener('input', function () { filterMapMarkers(q.value); });
      var host = document.getElementById('gt3-map');
      if (host) {
        host.innerHTML = '<div class="gt3-map-loading">Loading world map…</div>';
        ensureMapLib().then(function () {
          if (!document.getElementById('gt3-map')) return;
          host.innerHTML = '';
          initGarageMap();
        }).catch(function () {
          host.innerHTML = '<div class="gt3-empty">The world map could not load. Check vendor/jsvectormap/ and reload.</div>';
        });
      }
    }
    if (tab === 'entries') {
      var seasonCar = document.getElementById('gt3-season-car');
      var seasonProduct = document.getElementById('gt3-season-product');
      var seasonInfoEl = document.getElementById('gt3-season-info');
      function refreshSeasonInfo() {
        if (!seasonInfoEl || !seasonCar) return;
        seasonInfoEl.innerHTML = seasonInfo(seasonCar.value, seasonProduct ? seasonProduct.value : 'pro');
      }
      if (seasonCar) seasonCar.addEventListener('change', refreshSeasonInfo);
      if (seasonProduct) seasonProduct.addEventListener('change', refreshSeasonInfo);
      refreshSeasonInfo();
    }
    if (tab === 'garage') {
      rootEl.querySelectorAll('[data-assign-car]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          var target = findGarage(sel.value), car = findOwnedCar(sel.dataset.assignCar);
          if (!target || !car || String(car.homeGarageId) === String(target.id)) return;
          if (!confirm('Move this car to ' + target.city + '? Transport is charged and the car is in transit on arrival.')) { sel.value = car.homeGarageId; return; }
          act('assignCarGarage', { ownedCarId: car.id, garageId: target.id }, null).then(function (res) {
            if (res.ok && res.result) toast('Moved to ' + target.city + ' · ' + money(res.result.total) + ' · ' + res.result.days + 'd transit · arrives ' + res.result.arriveAt, 'good');
          });
        });
      });
    }
    if (tab === 'ownership') {
      rootEl.querySelectorAll('[data-view-liveries]').forEach(function (btn) {
        btn.addEventListener('click', function () { openCarListings(btn.dataset.viewLiveries, null, { viewOnly: true }); });
      });
      var os = document.getElementById('gt3-ownership-search');
      if (os) os.addEventListener('input', function () {
        ownerCarQuery = os.value;
        ownerCarPage = 0;
        render();
        var next = document.getElementById('gt3-ownership-search');
        if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
      });
    }
    if (tab === 'discounts') {
      var ds = document.getElementById('gt3-discount-search');
      if (ds) ds.addEventListener('input', function () {
        discountQuery = ds.value;
        discountPage = 0;
        render();
        var next = document.getElementById('gt3-discount-search');
        if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
      });
    }
    if (tab === 'teams') {
      var form = document.getElementById('gt3-create-team');
      if (form) form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(form);
        act('createTeam', { name: fd.get('name'), series: fd.getAll('series'), deposit: Number(fd.get('deposit')) || 0, colorPrimary: fd.get('colorPrimary'), colorSecondary: fd.get('colorSecondary') }, 'Team created.')
          .then(function (res) { if (res.ok) form.reset(); });
      });
      rootEl.querySelectorAll('[data-team-series]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          act('setTeamSeries', { teamId: sel.dataset.teamSeries, season: S.meta.season, series: sel.value.split(',') }, 'Team series saved.');
        });
      });
      rootEl.querySelectorAll('[data-assign-driver]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          act('setCarDriver', { ownedCarId: sel.dataset.assignDriver, driverId: sel.value || null }, 'Driver assigned to the car.').then(function (res) { if (!res.ok) render(); });
        });
      });
    }
  }

  /* ── Modal flows ───────────────────────────────────────────────────────── */
  function openCarListings(carId, condition, context) {
    context = context || {};
    var viewOnly = !!context.viewOnly;
    var car = findCar(carId);
    var o = activeEntry();
    if (!viewOnly && !o) return toast('No GT entry selected.', 'bad');
    var blocked = viewOnly ? false : carBuyingBlocked(carId);
    var listings = viewOnly ? availableListings(carId) : availableListings(carId, condition);
    if (!listings.length) return toast('No ' + (viewOnly ? '' : condition + ' ') + 'cars are available right now.', 'bad');
    var fixedGarage = (!viewOnly && context.garageId) ? findGarage(context.garageId) : null;
    var garages = viewOnly ? [] : (fixedGarage ? [fixedGarage] : garagesFor(o.ownerType, o.ownerId).filter(function (g) { return freeSlots(g) > 0; }));
    var canStore = fixedGarage ? freeSlots(fixedGarage) > 0 : garages.length > 0;
    var disc = viewOnly ? false : discountAvailable(o.ownerType, o.ownerId, carTypeOf(carId) === 'TCR' ? 'TCR' : 'GT3');
    var garage = fixedGarage || garages[0] || null;
    function body() {
      return '<div class="gt3-form">'
        + '<div class="gt3-note">' + (viewOnly ? 'Available liveries · ' + listings.length + ' listing' + (listings.length === 1 ? '' : 's') + ' · ' + esc(car.make + ' ' + car.model) : (condition === 'new' ? 'New cars' : 'Used cars') + ' · ' + listings.length + ' available · ' + esc(o.label) + ' · ' + esc(money(o.wallet))) + '</div>'
        + (blocked ? '<div class="gt3-note" style="color:var(--gt3-warn)">' + esc(carBuyingBlockedMessage() || CAR_BUYING_RESTRICTED) + '</div>' : '')
        + (viewOnly ? '' : (fixedGarage
          ? '<div class="gt3-field"><label>Home garage</label><div class="gt3-note">' + esc(fixedGarage.city + ', ' + fixedGarage.country) + ' · ' + esc(fixedGarage.name || garageSizeName(fixedGarage.size)) + ' · ' + freeSlots(fixedGarage) + ' free</div></div>'
          : (garages.length ? '<div class="gt3-field"><label>Home garage</label><select class="gt3-select" id="gt3-listing-garage">' + garages.map(function (g) {
              return '<option value="' + esc(g.id) + '">' + esc(g.city + ', ' + g.country) + ' · ' + freeSlots(g) + ' free</option>';
            }).join('') + '</select></div>' : '<div class="gt3-note" style="color:var(--gt3-warn)">No free garage slot. Buy or rent a garage first.</div>')))
        + (disc ? '<div class="gt3-tag gt3-tag--good" style="margin-bottom:6px">50% first-car discount will be applied</div>' : '')
        + '<div class="gt3-listing-grid">' + listings.map(function (l) {
          var price = disc ? Math.round(l.price * 0.5) : l.price;
          var ship = shippingQuoteLocal(l, garage);
          return '<article class="gt3-card gt3-listing-card">'
            + (l.image ? '<img class="gt3-car__img" src="' + esc(l.image) + '" alt="' + esc(car.make + ' ' + car.model) + '" onerror="this.style.display=\'none\'">' : '<div class="gt3-car__img gt3-car__img--empty" style="display:flex;align-items:center;justify-content:center;min-height:150px;color:#8a8a8a;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Images coming soon</div>')
            + '<div class="gt3-car__body"><div class="gt3-car__make">' + esc(l.condition) + '</div><div class="gt3-car__model">' + esc(car.make + ' ' + car.model) + '</div>'
            + '<div class="gt3-car__specs"><span class="gt3-car__spec">' + esc((l.km || 0).toLocaleString('en-GB')) + ' km</span>' + (car.runningCosts ? '<span class="gt3-car__spec">' + esc(money(car.runningCosts.total)) + '/yr</span>' : '') + '</div>'
            + '<div class="gt3-car__prices"><div class="gt3-price"><div class="gt3-price__k">Price</div><div class="gt3-price__v">' + esc(money(price)) + '</div></div></div>'
            + '<div class="gt3-note">Sold in ' + esc((l.city || '') + (l.country ? ', ' + l.country : '')) + '</div>'
            + (ship ? '<div class="gt3-note">Shipping ' + esc(money(ship.cost)) + ' · ' + ship.days + 'd ' + esc(ship.mode) + '</div>' : '')
            + (viewOnly ? '<span class="gt3-tag gt3-tag--good">Available</span>' : '<button class="gt3-btn gt3-btn--primary" data-buy-listing="' + esc(l.id) + '"' + (canStore && !blocked ? '' : ' disabled') + '>Buy this car</button>') + '</div></article>';
        }).join('') + '</div>'
        + '<div class="gt3-inline"><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>';
    }
    openModal((viewOnly ? 'Available liveries · ' : 'Buy ' + condition + ' · ') + car.make + ' ' + car.model, body(), function (bodyEl) {
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      bodyEl.querySelectorAll('.gt3-listing-card .gt3-car__img').forEach(function (img) {
        if (img.tagName !== 'IMG') return;
        img.addEventListener('click', function (e) { e.stopPropagation(); openLightbox(img.src, img.alt); });
      });
      bodyEl.querySelectorAll('[data-buy-listing]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var g = bodyEl.querySelector('#gt3-listing-garage');
          act('buyCar', {
            ownerType: o.ownerType,
            ownerId: o.ownerId,
            listingId: btn.dataset.buyListing,
            garageId: fixedGarage ? fixedGarage.id : (g ? g.value : null)
          }, 'Car bought.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
    }, true);
  }

  function openBuyCar(carId, condition) {
    openCarListings(carId, condition);
  }

  function openBuyCarForGarage(garageId) {
    var garage = findGarage(garageId);
    if (!garage) return toast('Garage not found.', 'bad');
    if (freeSlots(garage) < 1) return toast('This garage is full.', 'bad');
    var ownerType = garage.ownerType;
    var ownerId = garage.ownerId;
    var owner = entryOptions().find(function (x) { return x.ownerType === ownerType && x.ownerId === ownerId; });
    if (!owner) return toast('This garage owner is not available.', 'bad');
    var selected = S.cars[0] ? S.cars[0].id : null;

    openModal('Buy car for ' + garage.city, '<div class="gt3-form">'
      + '<div class="gt3-slot-layout"><div class="gt3-slot-left"><div class="gt3-grid gt3-modal-cars" id="gt3-slot-cars">' + S.cars.map(function (c) { return carCardHtml(c, true, true); }).join('') + '</div></div>'
      + '<aside class="gt3-slot-right" id="gt3-slot-right"></aside></div></div>', function (bodyEl) {
      var right = bodyEl.querySelector('#gt3-slot-right');
      var selectedCondition = availableListings(selected, 'new').length ? 'new' : 'used';
      function renderRight() {
        var car = findCar(selected);
        if (!car) return;
        var newList = availableListings(car.id, 'new');
        var usedList = availableListings(car.id, 'used');
        if (selectedCondition === 'new' && !newList.length) selectedCondition = 'used';
        if (selectedCondition === 'used' && !usedList.length) selectedCondition = 'new';
        var listings = selectedCondition === 'new' ? newList : usedList;
        var disc = discountAvailable(ownerType, ownerId, carTypeOf(selected) === 'TCR' ? 'TCR' : 'GT3');
        var listingCards = listings.map(function (l) {
          var price = disc ? Math.round(l.price * 0.5) : l.price;
          var ship = shippingQuoteLocal(l, garage);
          return '<article class="gt3-card gt3-listing-card">' + ((l.image || car.image) ? '<img class="gt3-car__img" src="' + esc(l.image || car.image) + '" alt="' + esc(car.make + ' ' + car.model) + '" title="Click to enlarge" onerror="this.style.display=\'none\'">' : '<div class="gt3-car__img gt3-car__img--empty" style="display:flex;align-items:center;justify-content:center;min-height:150px;color:#8a8a8a;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Images coming soon</div>')
            + '<div class="gt3-car__body"><div class="gt3-car__make">' + esc(l.condition) + '</div><div class="gt3-car__model">' + esc(car.make + ' ' + car.model) + '</div>'
            + '<div class="gt3-car__prices"><div class="gt3-price"><div class="gt3-price__k">Price</div><div class="gt3-price__v">' + esc(money(price)) + '</div></div></div>'
            + '<div class="gt3-note">Sold in ' + esc((l.city || '') + (l.country ? ', ' + l.country : '')) + '</div>'
            + (ship ? '<div class="gt3-note">Shipping ' + esc(money(ship.cost)) + ' · ' + ship.days + 'd ' + esc(ship.mode) + '</div>' : '')
            + '<button class="gt3-btn gt3-btn--primary" data-buy-listing="' + esc(l.id) + '" type="button"' + (freeSlots(garage) > 0 && !carBuyingBlocked(car.id) ? '' : ' disabled') + '>Buy this car</button></div></article>';
        }).join('');
        right.innerHTML = '<div class="gt3-slot-right__title">' + esc(car.make + ' ' + car.model) + '</div>'
          + '<div class="gt3-slot-right__sub">' + esc(car.engine + ' · ' + car.powerHp + ' hp · ' + car.weightKg + ' kg · ' + car.drive) + (car.runningCosts ? ' · ' + esc(money(car.runningCosts.total)) + '/yr running' : '') + '</div>'
          + '<div class="gt3-slot-right__tabs"><button type="button" class="gt3-btn gt3-btn--sm' + (selectedCondition === 'new' ? ' gt3-btn--primary' : '') + '" data-slot-cond="new"' + (newList.length ? '' : ' disabled') + '>Buy new (' + newList.length + ')</button><button type="button" class="gt3-btn gt3-btn--sm' + (selectedCondition === 'used' ? ' gt3-btn--primary' : '') + '" data-slot-cond="used"' + (usedList.length ? '' : ' disabled') + '>Buy used (' + usedList.length + ')</button></div>'
          + (disc ? '<div class="gt3-tag gt3-tag--good" style="margin-top:10px">50% first-car discount</div>' : '')
          + (listings.length ? '<div class="gt3-slot-right__cards">' + listingCards + '</div>' : '<div class="gt3-note" style="margin-top:10px">No ' + esc(selectedCondition) + ' cars available for this model.</div>');
        right.querySelectorAll('[data-slot-cond]').forEach(function (btn) {
          btn.addEventListener('click', function () { selectedCondition = btn.dataset.slotCond; renderRight(); });
        });
        right.querySelectorAll('[data-buy-listing]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            act('buyCar', { ownerType: ownerType, ownerId: ownerId, listingId: btn.dataset.buyListing, garageId: garage.id }, null)
              .then(function (res) {
                if (!res.ok) return;
                var sh = res.result && res.result.shipping, tr = res.result && res.result.ownedCar && res.result.ownedCar.transit;
                toast('Car bought' + (sh ? ' · shipping ' + money(sh.cost) + ' · ' + sh.days + 'd transit' : '') + (tr ? ' · arrives ' + tr.arriveAt : ''), 'good');
                closeModal();
              });
          });
        });
        right.querySelectorAll('.gt3-listing-card .gt3-car__img').forEach(function (imgEl) {
          if (imgEl.tagName !== 'IMG') return;
          imgEl.addEventListener('click', function () { openLightbox(imgEl.src, imgEl.alt); });
        });
        bodyEl.querySelectorAll('[data-slot-select]').forEach(function (card) {
          card.classList.toggle('gt3-car--selected', card.dataset.slotSelect === selected);
        });
      }
      bodyEl.querySelectorAll('[data-spec-car]').forEach(function (btn) {
        btn.addEventListener('click', function (e) { e.stopPropagation(); openCarSpecs(btn.dataset.specCar); });
      });
      bodyEl.querySelectorAll('[data-slot-select]').forEach(function (card) {
        card.addEventListener('click', function (e) {
          if (e.target.closest('.gt3-car__img') || e.target.closest('[data-spec-car]')) return;
          selected = card.dataset.slotSelect;
          renderRight();
        });
        var cardImg = card.querySelector('.gt3-car__img');
        if (cardImg && cardImg.tagName === 'IMG') {
          cardImg.addEventListener('click', function (e) { e.stopPropagation(); openLightbox(cardImg.src, cardImg.alt); });
        }
      });
      bodyEl.querySelector('[data-close]') && bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      renderRight();
    }, true);
  }

  /*
   * The spec sheet is an overlay rather than a modal so it can open on top of
   * the garage car picker without losing the picker's state.
   */
  function openCarSpecs(carId) {
    var c = findCar(carId);
    if (!c) return;
    var existing = document.getElementById('gt3-spec-pop');
    if (existing) existing.remove();
    function row(label, value) {
      return '<div class="gt3-spec__row"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
    }
    var pop = document.createElement('div');
    pop.id = 'gt3-spec-pop';
    pop.className = 'gt3-spec-pop';
    pop.innerHTML = '<div class="gt3-spec-pop__box" role="dialog" aria-modal="true" aria-label="' + esc(c.make + ' ' + c.model) + ' specification">'
      + '<div class="gt3-spec-pop__head"><div><div class="gt3-spec__head">New car specification</div><div class="gt3-spec-pop__title">' + esc(c.make + ' ' + c.model) + '</div></div><button class="gt3-btn gt3-btn--sm" type="button" data-spec-close>✕</button></div>'
      + '<div class="gt3-spec-pop__body"><div class="gt3-spec">'
      + row('Top speed', c.topSpeedKph + ' km/h')
      + row('0–100 km/h', Number(c.zeroTo100S).toFixed(2) + ' s')
      + row('Mass', c.weightKg + ' kg')
      + row('Power', c.powerHp + ' hp')
      + row('Torque', c.torqueNm + ' Nm')
      + row('Gears', String(c.gears))
      + row('Aspiration', c.aspiration)
      + row('Engine layout', c.engineLayout)
      + row('Wheelbase', Number(c.wheelbaseM).toFixed(3) + ' m')
      + row('Rear weight', Number(c.rearWeightPct).toFixed(1) + ' %')
      + row('Displacement', Number(c.displacementL).toFixed(3) + ' L')
      + row('Drivetrain', c.drive)
      + '</div>'
      + (c.runningCosts ? '<div class="gt3-note">Running costs ' + esc(money(c.runningCosts.total)) + ' / year.</div>' : '')
      + '</div></div>';
    document.body.appendChild(pop);
    pop.addEventListener('click', function (e) {
      if (e.target === pop || e.target.closest('[data-spec-close]')) pop.remove();
    });
  }

  function openCarCosts(ownedCarId) {
    var car = findOwnedCar(ownedCarId);
    if (!car) return toast('Car not found.', 'bad');
    var rc = car.runningCosts;
    if (!rc || !rc.items || !rc.items.length) return toast('No running-cost data for this car.', 'bad');
    var rows = rc.items.map(function (item) {
      return '<div class="gt3-breakdown__row"><span>' + esc(item.label) + '</span><strong>' + esc(money(item.value)) + '</strong></div>';
    }).join('');
    var paidUntil = car.runningCostsPaidUntil ? fmtDate(car.runningCostsPaidUntil) : null;
    openModal('Annual costs · ' + car.make + ' ' + car.model, '<div class="gt3-form">'
      + '<div class="gt3-breakdown">' + rows
      + '<div class="gt3-breakdown__row gt3-breakdown__total"><span>Total per year</span><span>' + esc(money(rc.total)) + '</span></div></div>'
      + '<div class="gt3-note">Charged once a year, in advance. The first year is paid when the car is bought. These costs apply whether or not the car races.</div>'
      + (paidUntil ? '<div class="gt3-note">Paid until <strong>' + esc(paidUntil) + '</strong>. Next charge ' + esc(money(rc.total)) + '.</div>' : '')
      + '<div class="gt3-inline"><button class="gt3-btn" type="button" data-close>Close</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      });
  }

  function openGarageCosts(garageId) {
    var g = findGarage(garageId);
    if (!g) return toast('Garage not found.', 'bad');
    var rc = g.runningCosts;
    if (!rc || !rc.items || !rc.items.length) return toast('No running-cost data for this garage.', 'bad');
    var rows = rc.items.map(function (item) {
      return '<div class="gt3-breakdown__row"><span>' + esc(item.label) + '</span><strong>' + esc(money(item.value)) + '</strong></div>';
    }).join('');
    var paidUntil = g.runningCostsPaidUntil ? fmtDate(g.runningCostsPaidUntil) : null;
    openModal('Annual costs · ' + g.city, '<div class="gt3-form">'
      + '<div class="gt3-breakdown">' + rows
      + '<div class="gt3-breakdown__row gt3-breakdown__total"><span>Total per year</span><span>' + esc(money(rc.total)) + '</span></div></div>'
      + '<div class="gt3-note">Charged once a year, in advance. The first year is paid when the garage is bought. Rented garages have running costs included in the rent.</div>'
      + (paidUntil ? '<div class="gt3-note">Paid until <strong>' + esc(paidUntil) + '</strong>. Next charge ' + esc(money(rc.total)) + '.</div>' : '')
      + '<div class="gt3-inline"><button class="gt3-btn" type="button" data-close>Close</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      });
  }

  function openTransferGarage(garageId) {
    var garage = findGarage(garageId);
    if (!garage) return;
    if (garage.ownership === 'rented') return toast('Rented garages cannot be transferred to a team.', 'bad');
    var teams = myTeams();
    if (!teams.length) return toast('Create a team before moving a personal garage.', 'bad');
    var fee = Math.round(Number(garage.price) * 0.2);
    openModal('Move garage to a team', '<div class="gt3-form"><div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>' + esc(garage.city + ', ' + garage.country) + '</span><strong>' + esc(garage.name || garageSizeName(garage.size)) + '</strong></div><div class="gt3-breakdown__row gt3-breakdown__total"><span>Transfer fee (20%)</span><span>' + esc(money(fee)) + '</span></div></div><div class="gt3-field"><label>Team</label><select class="gt3-select" id="gt3-transfer-team">' + teams.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') + '</select></div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-transfer-confirm" type="button">Move garage</button><button class="gt3-btn" type="button" data-close>Cancel</button></div><div class="gt3-note">The garage must be empty. Once it belongs to a team it cannot be handed out; it can only be sold for 20% of its purchase price.</div></div>', function (bodyEl) {
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      bodyEl.querySelector('#gt3-transfer-confirm').addEventListener('click', function () {
        act('transferGarageToTeam', { garageId: garage.id, teamId: bodyEl.querySelector('#gt3-transfer-team').value }, 'Garage moved to the team.').then(function (res) { if (res.ok) closeModal(); });
      });
    });
  }

  function openMoveCars(garageId) {
    var garage = findGarage(garageId);
    if (!garage) return toast('Garage not found.', 'bad');
    var cars = S.ownedCars.filter(function (c) {
      return c.ownerType === garage.ownerType && c.ownerId === garage.ownerId
        && String(c.homeGarageId) === String(garage.id) && !carInTransitLocal(c);
    });
    if (!cars.length) return toast('No cars available to move from ' + garage.city + '.', 'bad');
    var targets = S.ownedGarages.filter(function (g) {
      return g.id !== garage.id && g.ownerType === garage.ownerType && g.ownerId === garage.ownerId && freeSlots(g) > 0;
    });
    if (!targets.length) return toast('No other garage has free space.', 'bad');
    var body = '<div class="gt3-form">'
      + '<div class="gt3-note">Move several cars together and each one costs less: 2 cars 10% off, 3 cars 20% off, 4 cars 28% off, 5+ 38% off. Transport is charged and every car is in transit until it arrives.</div>'
      + '<div class="gt3-field"><label>Destination garage</label><select class="gt3-select" id="gt3-move-target">'
      + targets.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.city) + ', ' + esc(g.country) + ' \u00b7 ' + freeSlots(g) + ' free</option>'; }).join('')
      + '</select></div>'
      + '<div class="gt3-field"><label>Cars in ' + esc(garage.city) + '</label>'
      + cars.map(function (c, i) {
          return '<label class="gt3-inline" style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="gt3-move-car" value="' + esc(c.id) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(c.make + ' ' + c.model) + '</label>';
        }).join('')
      + '</div>'
      + '<button class="gt3-btn gt3-btn--primary" type="button" id="gt3-move-go">Move selected</button></div>';
    openModal('Move cars from ' + garage.city, body, function (bodyEl) {
      bodyEl.querySelector('#gt3-move-go').addEventListener('click', function () {
        var ids = Array.prototype.slice.call(bodyEl.querySelectorAll('.gt3-move-car:checked')).map(function (x) { return x.value; });
        if (!ids.length) return toast('Select at least one car.', 'bad');
        act('moveCars', { carIds: ids, garageId: bodyEl.querySelector('#gt3-move-target').value }, null).then(function (res) {
          if (!res.ok) return;
          toast('Moved ' + res.result.moved + ' car' + (res.result.moved > 1 ? 's' : '') + ' \u00b7 ' + money(res.result.total) + ' \u00b7 ' + res.result.days + 'd transit', 'good');
          closeModal();
        });
      });
    });
  }

  function openMoveCarToTeam(carId) {
    var car = findOwnedCar(carId);
    if (!car) return;
    var teams = myTeams();
    if (!teams.length) return toast('Create a team before moving a car.', 'bad');
    var carFee = Math.round(Number(car.price) * 0.2);
    var garage = findGarage(car.homeGarageId);
    function feeHtml(teamId) {
      var hasSpace = teamFreeSlots(teamId) > 0;
      var garageNeeded = !hasSpace && garage && garage.ownerType === 'driver' && garage.ownerId === car.ownerId && garage.ownership !== 'rented';
      var garageFee = garageNeeded ? Math.round(Number(garage.price) * 0.2) : 0;
      var blocked = !hasSpace && !garageNeeded;
      return '<div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>Car transfer (20%)</span><strong>' + esc(money(carFee)) + '</strong></div>'
        + (garageNeeded ? '<div class="gt3-breakdown__row"><span>Garage transfer (20%) · no team space</span><strong>' + esc(money(garageFee)) + '</strong></div>' : '')
        + '<div class="gt3-breakdown__row gt3-breakdown__total"><span>Total</span><span>' + esc(money(carFee + garageFee)) + '</span></div>'
        + '<div class="gt3-breakdown__note">' + (blocked ? 'This team has no free garage slot, and your current garage holds other cars. Clear it or buy a team garage first.' : garageNeeded ? 'The team has no free slot, so your current garage moves with the car (both fees apply).' : 'The team already has a free garage slot. Only the car moves.') + '</div></div>';
    }
    openModal('Move car to a team', '<div class="gt3-form"><div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>' + esc(car.make + ' ' + car.model) + '</span><strong>' + esc(car.condition) + ' · ' + esc((car.km || 0).toLocaleString('en-GB')) + ' km</strong></div></div><div class="gt3-field"><label>Team</label><select class="gt3-select" id="gt3-car-team">' + teams.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') + '</select></div><div id="gt3-car-fee">' + feeHtml(teams[0].id) + '</div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-car-transfer-confirm" type="button">Move car</button><button class="gt3-btn" type="button" data-close>Cancel</button></div><div class="gt3-note">Only the owner of the GT team can move a car into it. If the team has no free space, the car\'s current garage must move too.</div></div>', function (bodyEl) {
      var teamSel = bodyEl.querySelector('#gt3-car-team');
      var feeEl = bodyEl.querySelector('#gt3-car-fee');
      teamSel.addEventListener('change', function () { feeEl.innerHTML = feeHtml(teamSel.value); });
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      bodyEl.querySelector('#gt3-car-transfer-confirm').addEventListener('click', function () {
        act('moveCarToTeam', { ownedCarId: car.id, teamId: teamSel.value }, 'Car moved to the team.').then(function (res) { if (res.ok) closeModal(); });
      });
    });
  }

  function garageRunningPreview(unitPrice) {
    var cfg = (S.meta && S.meta.garageRunningCosts) || { rate: 0.03, items: [] };
    var annual = Number(unitPrice || 0) * Number(cfg.rate || 0);
    var items = (cfg.items || []).map(function (item) {
      return { key: item.key, label: item.label, value: Math.round(annual * Number(item.share) / 50) * 50 };
    });
    return { items: items, total: items.reduce(function (sum, item) { return sum + item.value; }, 0) };
  }

  function openBuyGarage(locationId, size) {
    var loc = findLocation(locationId);
    var o = activeEntry();
    if (!o) return toast('No GT entry selected.', 'bad');
    var monthly = Number((loc.rents || {})[String(size)]) || 0;
    function body() {
      return '<div class="gt3-form"><div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>' + esc(loc.city + ', ' + loc.country) + '</span><strong>' + esc(garageSizeName(size)) + '</strong></div><div class="gt3-breakdown__row"><span>Location cost index</span><strong>' + esc(loc.costIndex) + '</strong></div><div class="gt3-breakdown__row"><span>Buying for</span><strong>' + esc(o.label) + '</strong></div></div>'
        + '<div class="gt3-form__row"><div class="gt3-field"><label>Option</label><select class="gt3-select" id="gt3-garage-mode"><option value="buy">Buy</option><option value="rent">Rent</option></select></div><div class="gt3-field" id="gt3-garage-term-wrap" style="display:none"><label>Rental term</label><select class="gt3-select" id="gt3-garage-months"><option value="1">1 month</option><option value="3">3 months</option><option value="6" selected>6 months</option><option value="12">12 months</option></select></div></div>'
        + '<div id="gt3-garage-price"></div>'
        + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-confirm-buy-garage" type="button">Confirm</button><button class="gt3-btn" type="button" data-close>Cancel</button></div>'
        + '<div class="gt3-note">Buying adds permanent capacity. Renting adds capacity for the paid term. Rented garages cannot be sold or transferred.</div></div>';
    }
    openModal('Buy or rent · ' + loc.city, body(), function (bodyEl) {
      var modeSel = bodyEl.querySelector('#gt3-garage-mode');
      var monthsSel = bodyEl.querySelector('#gt3-garage-months');
      var termWrap = bodyEl.querySelector('#gt3-garage-term-wrap');
      var priceEl = bodyEl.querySelector('#gt3-garage-price');
      var confirm = bodyEl.querySelector('#gt3-confirm-buy-garage');
      var cancel = bodyEl.querySelector('[data-close]');
      function refresh() {
        var mode = modeSel.value;
        var months = Number(monthsSel.value) || 6;
        termWrap.style.display = mode === 'rent' ? '' : 'none';
        var basePrice = mode === 'rent' ? monthly * months : Number(loc.units[String(size)]);
        var disc = discountAvailable(o.ownerType, o.ownerId, 'garage');
        var total = disc ? Math.round(basePrice * 0.5) : basePrice;
        var run = mode === 'buy' ? garageRunningPreview(Number(loc.units[String(size)])) : null;
        var dueNow = total + (run ? run.total : 0);
        priceEl.innerHTML = '<div class="gt3-breakdown">'
          + '<div class="gt3-breakdown__row"><span>' + (mode === 'rent' ? esc(garageSizeName(size)) + ' rent · ' + months + ' months' : esc(garageSizeName(size)) + ' purchase') + '</span><strong>' + (mode === 'rent' ? esc(money(monthly)) + '/mo' : esc(money(basePrice))) + '</strong></div>'
          + (disc ? '<div class="gt3-breakdown__row"><span>50% first-garage discount</span><strong>− ' + esc(money(basePrice - total)) + '</strong></div>' : '')
          + (run ? '<div class="gt3-breakdown__row"><span>First-year running costs</span><strong>' + esc(money(run.total)) + '</strong></div>' : '')
          + '<div class="gt3-breakdown__row gt3-breakdown__total"><span>Total due now</span><span>' + esc(money(dueNow)) + '</span></div>'
          + '<div class="gt3-breakdown__row"><span>Balance after</span><span>' + esc(money(o.wallet - dueNow)) + '</span></div>'
          + (mode === 'rent' ? '<div class="gt3-breakdown__note">Paid until ' + esc(addMonthsLocal(S.meta.currentDate, months)) + '. Rent covers running costs.</div>' : '<div class="gt3-breakdown__note">Running costs are charged yearly in advance.</div>')
          + '</div>';
      }
      modeSel.addEventListener('change', refresh);
      monthsSel.addEventListener('change', refresh);
      cancel.addEventListener('click', closeModal);
      confirm.addEventListener('click', function () {
        act('buyGarage', {
          ownerType: o.ownerType, ownerId: o.ownerId, locationId: loc.id, size: size,
          mode: modeSel.value, months: Number(monthsSel.value) || 6
        }, modeSel.value === 'rent' ? 'Garage rented.' : 'Garage bought.').then(function (res) { if (res.ok) closeModal(); });
      });
      refresh();
    });
  }

  function openAddDriver(teamId, mode) {
    var team = findTeam(teamId);
    var isJunior = mode === 'junior';
    if (isJunior && !teamHasHq(team.id)) return toast('An 8-car Team HQ is required before signing juniors.', 'bad');
    var signed = {};
    S.teams.forEach(function (t) {
      (t.driverIds || []).concat(t.juniorIds || []).forEach(function (id) { signed[id] = t.name; });
    });
    var available = S.drivers.filter(function (d) { return !signed[d.id]; });
    var title = (isJunior ? 'Add junior' : 'Add driver') + ' · ' + team.name;
    openModal(title, '<div class="gt3-form"><div class="gt3-field"><label>Search drivers</label><input class="gt3-input" id="gt3-driver-search" type="search" placeholder="Name or nation…"></div><div class="gt3-field"><label>' + (isJunior ? 'Junior' : 'Driver') + ' (' + available.length + ' available)</label><select class="gt3-select" id="gt3-driver-select" size="10" style="height:220px">' + available.map(function (d) {
      return '<option value="' + esc(d.id) + '">' + esc(d.name) + ' · ' + esc(d.nation) + ' · ' + esc(d.baseSeries || '') + '</option>';
    }).join('') + '</select></div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-confirm-add-driver" type="button">' + (isJunior ? 'Sign junior' : 'Sign driver') + '</button><button class="gt3-btn" type="button" data-close>Cancel</button></div><div class="gt3-note">' + (isJunior ? 'Juniors are part of the team but do not occupy a race seat. The Team HQ holds up to ' + (S.meta.garageSizes[8].juniorSlots || 4) + ' juniors.' : 'Signed drivers can drive team cars. The team owner can always drive their own car.') + '</div></div>', function (bodyEl) {
      var search = bodyEl.querySelector('#gt3-driver-search');
      var sel = bodyEl.querySelector('#gt3-driver-select');
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      search.addEventListener('input', function () {
        var q = search.value.toLowerCase();
        Array.prototype.forEach.call(sel.options, function (o) { o.hidden = o.textContent.toLowerCase().indexOf(q) < 0; });
      });
      bodyEl.querySelector('#gt3-confirm-add-driver').addEventListener('click', function () {
        if (!sel.value) return toast('Pick a driver first.', 'bad');
        act(isJunior ? 'addTeamJunior' : 'addTeamDriver', { teamId: team.id, driverId: sel.value }, driverName(sel.value) + (isJunior ? ' joined the junior squad at ' : ' signed to ') + team.name + '.').then(function (res) { if (res.ok) closeModal(); });
      });
    });
  }

  function openSignContract(teamId) {
    var team = findTeam(teamId);
    var available = S.drivers.filter(function (d) {
      if ((team.juniorIds || []).includes(d.id)) return false;
      return !S.teams.some(function (t) {
        return t.id !== team.id && ((t.driverIds || []).includes(d.id) || (t.juniorIds || []).includes(d.id));
      });
    });
    var next = nextRace();
    function body() {
      return '<div class="gt3-form">'
        + '<div class="gt3-field"><label>Driver</label><select class="gt3-select" id="gt3-contract-driver">' + available.map(function (d) {
            return '<option value="' + esc(d.id) + '">' + esc(d.name) + ' · ' + esc(d.nation) + ' · ' + esc(d.baseSeries || '') + '</option>';
          }).join('') + '</select></div>'
        + '<div class="gt3-form__row"><div class="gt3-field"><label>Contract length</label><select class="gt3-select" id="gt3-contract-type"><option value="season">Full season ' + esc(S.meta.season) + '</option><option value="race">Single race</option></select></div>'
        + '<div class="gt3-field" id="gt3-contract-race-wrap"><label>Race</label><select class="gt3-select" id="gt3-contract-race">' + S.races.map(function (r) {
            return '<option value="' + esc(r.id) + '"' + (next && r.id === next.id ? ' selected' : '') + '>R' + r.round + ' · ' + esc(r.name) + '</option>';
          }).join('') + '</select></div></div>'
        + '<div class="gt3-field"><label>Mandatory seat cost</label><div class="gt3-note" id="gt3-contract-min" style="font-size:18px;color:#fff;font-weight:800">—</div></div>'
        + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-contract-sign" type="button">Sign contract</button><button class="gt3-btn" type="button" data-close>Cancel</button></div>'
        + '<div class="gt3-note">The mandatory seat cost is the driver\'s yearly salary divided by their series race count, charged for the selected contract. A season contract covers every GT round; a single-race contract covers only that round. The team receives the payment. The team owner can always drive their own car without a contract.</div></div>';
    }
    openModal('Sign GT contract · ' + team.name, body(), function (bodyEl) {
      var typeSel = bodyEl.querySelector('#gt3-contract-type');
      var driverSel = bodyEl.querySelector('#gt3-contract-driver');
      var minEl = bodyEl.querySelector('#gt3-contract-min');
      var raceWrap = bodyEl.querySelector('#gt3-contract-race-wrap');
      function contractMinimum() {
        var d = findDriver(driverSel.value);
        var key = d ? (d.driverId != null ? String(d.driverId) : d.id) : '';
        var c = (S.gt3DriverCosts || {})[key];
        var per = c && Number(c.perRace) > 0 ? Number(c.perRace) : Number((S.meta && S.meta.gtContractMinimumPerRace) || 25000);
        var rounds = (S.races || []).length || 1;
        return Math.max(0, Math.round(per * (typeSel.value === 'race' ? 1 : rounds)));
      }
      function sync() {
        raceWrap.style.display = typeSel.value === 'race' ? '' : 'none';
        if (minEl) minEl.textContent = money(contractMinimum());
      }
      typeSel.addEventListener('change', sync);
      driverSel.addEventListener('change', sync);
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      bodyEl.querySelector('#gt3-contract-sign').addEventListener('click', function () {
        var raceSel = bodyEl.querySelector('#gt3-contract-race');
        act('signGt3Contract', {
          teamId: team.id,
          driverId: bodyEl.querySelector('#gt3-contract-driver').value,
          type: typeSel.value,
          raceId: raceSel ? raceSel.value : null,
          paySeat: true,
          seatFee: contractMinimum()
        }, 'GT contract signed.').then(function (res) { if (res.ok) closeModal(); });
      });
      sync();
    });
  }

  function openSellTeam(teamId) {
    var team = findTeam(teamId);
    if (!team) return;
    var days = (S.meta && S.meta.teamSaleDays) || 3;
    openModal('Sell ' + team.name, '<div class="gt3-form">'
      + '<div class="gt3-note">The team goes to the highest bidder after <strong>' + esc(days) + ' days</strong> of server time. The sale includes the team budget, all team cars and garages, contracts and entries. Team assets are locked while it is listed.</div>'
      + '<div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>Team budget</span><strong>' + esc(money(team.budget)) + '</strong></div><div class="gt3-breakdown__row"><span>Cars</span><strong>' + carsFor('team', team.id).length + '</strong></div><div class="gt3-breakdown__row"><span>Garages</span><strong>' + garagesFor('team', team.id).length + '</strong></div></div>'
      + '<div class="gt3-field"><label>Starting bid</label><input class="gt3-input" id="gt3-sale-start" type="number" min="1000" step="50000" value="500000"></div>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-sale-confirm" type="button">List team for sale</button><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
        bodyEl.querySelector('#gt3-sale-confirm').addEventListener('click', function () {
          var bid = Number(bodyEl.querySelector('#gt3-sale-start').value) || 0;
          act('sellTeam', { teamId: team.id, startingBid: bid }, 'Team listed for sale.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
  }

  function openBidTeam(teamId) {
    var team = findTeam(teamId);
    if (!team || !team.auction) return;
    var a = team.auction;
    var minimum = a.highestBid ? a.highestBid + Math.max(1000, Math.round(a.highestBid * 0.02)) : a.startingBid;
    var m = me();
    openModal('Bid on ' + team.name, '<div class="gt3-form">'
      + '<div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>Starting bid</span><strong>' + esc(money(a.startingBid)) + '</strong></div><div class="gt3-breakdown__row"><span>Current highest</span><strong>' + (a.highestBid ? esc(money(a.highestBid)) + ' · ' + esc(a.highestBidderName) : 'No bids') + '</strong></div><div class="gt3-breakdown__row"><span>Time left</span><strong>' + esc(timeLeftText(a.endsAt)) + '</strong></div><div class="gt3-breakdown__row"><span>Your money</span><strong>' + esc(money(m ? m.wallet : 0)) + '</strong></div></div>'
      + '<div class="gt3-field"><label>Your bid</label><input class="gt3-input" id="gt3-bid-amount" type="number" min="' + Math.round(minimum) + '" step="1000" value="' + Math.round(minimum) + '"></div>'
      + '<div class="gt3-note">The minimum bid is ' + esc(money(minimum)) + '. A bid is held immediately and refunded if you are outbid. The highest bidder wins the team and all its assets when the auction ends.</div>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-bid-confirm" type="button">Place bid</button><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
        bodyEl.querySelector('#gt3-bid-confirm').addEventListener('click', function () {
          var amount = Number(bodyEl.querySelector('#gt3-bid-amount').value) || 0;
          act('bidTeam', { teamId: team.id, amount: amount }, 'Bid placed.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
  }

  function openTeamLogo(teamId) {
    var team = findTeam(teamId);
    if (!team) return;
    var current = team.logo || '';
    function slugName() {
      return String(team.name || 'Team').replace(/[^a-z0-9]+/gi, '') || 'Team';
    }
    openModal('Team logo · ' + team.name, '<div class="gt3-form">'
      + '<div class="gt3-note">Team logos are files in the site repository, not the database. Pick an image, download it, commit it under <strong>logos/teams/</strong>, then save that path here. The square frame contains the image without stretching or cropping.</div>'
      + '<div class="gt3-logo-box" id="gt3-logo-preview">' + (current ? '<img src="' + esc(current) + '" alt="' + esc(team.name) + ' logo">' : '<span class="gt3-note">No logo set</span>') + '</div>'
      + '<div class="gt3-field"><label for="gt3-logo-path">Repository path</label><input class="gt3-input" id="gt3-logo-path" placeholder="logos/teams/' + esc(slugName()) + '.png" value="' + esc(current) + '"></div>'
      + '<div class="gt3-field"><label for="gt3-logo-file">Prepare a file (optional)</label><input class="gt3-input" id="gt3-logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"><a class="gt3-btn gt3-btn--sm" id="gt3-logo-download" download hidden>Download image</a></div>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-logo-save" type="button">Save path</button>' + (current ? '<button class="gt3-btn gt3-btn--danger" id="gt3-logo-remove" type="button">Remove</button>' : '') + '<button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
        var file = bodyEl.querySelector('#gt3-logo-file');
        var preview = bodyEl.querySelector('#gt3-logo-preview');
        var pathInput = bodyEl.querySelector('#gt3-logo-path');
        var download = bodyEl.querySelector('#gt3-logo-download');
        pathInput.addEventListener('input', function () {
          var value = pathInput.value.trim();
          preview.innerHTML = value ? '<img src="' + esc(value) + '" alt="' + esc(team.name) + ' logo">' : '<span class="gt3-note">No logo set</span>';
        });
        file.addEventListener('change', function () {
          var f = file.files && file.files[0];
          if (!f) return;
          if (f.size > 300 * 1024) { toast('The logo must be under 300 KB.', 'bad'); file.value = ''; return; }
          var ext = (f.name.match(/\.[a-z0-9]+$/i) || ['.png'])[0].toLowerCase();
          var suggested = 'logos/teams/' + slugName() + ext;
          if (!pathInput.value.trim()) pathInput.value = suggested;
          var objectUrl = URL.createObjectURL(f);
          download.href = objectUrl;
          download.download = slugName() + ext;
          download.hidden = false;
          preview.innerHTML = '<img src="' + esc(objectUrl) + '" alt="' + esc(team.name) + ' logo">';
          toast('Download the file, commit it to ' + pathInput.value.trim() + ', then save the path.', 'good');
        });
        bodyEl.querySelector('#gt3-logo-save').addEventListener('click', function () {
          var value = pathInput.value.trim();
          if (value && !/^logos\/teams\/[\w ./-]+\.(png|jpe?g|webp|gif|svg)$/i.test(value)) {
            return toast('Use a path like logos/teams/' + slugName() + '.png.', 'bad');
          }
          act('setTeamLogo', { teamId: team.id, logo: value || null }, 'Team logo path saved.').then(function (res) { if (res.ok) closeModal(); });
        });
        var remove = bodyEl.querySelector('#gt3-logo-remove');
        if (remove) remove.addEventListener('click', function () {
          act('setTeamLogo', { teamId: team.id, logo: null }, 'Team logo removed.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
  }

  function openRenameTeam(teamId) {
    var team = findTeam(teamId);
    if (!team) return;
    var fees = (S.meta && S.meta.teamRenameFees) || { now: 180000, next: 50000 };
    openModal('Rename team', '<div class="gt3-form">'
      + '<div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>Current name</span><strong>' + esc(team.name) + '</strong></div><div class="gt3-breakdown__row"><span>Team budget</span><strong>' + esc(money(team.budget)) + '</strong></div></div>'
      + '<div class="gt3-field"><label>New team name</label><input class="gt3-input" id="gt3-new-team-name" maxlength="48" placeholder="e.g. Apex Endurance" value="' + esc(team.pendingName || '') + '"></div>'
      + '<div class="gt3-field"><label>When</label><select class="gt3-select" id="gt3-rename-when"><option value="now">This season · ' + esc(money(fees.now)) + '</option><option value="next">Next season · ' + esc(money(fees.next)) + '</option></select></div>'
      + '<div class="gt3-note">Renaming now changes the name everywhere immediately. A next-season name is reserved now at the lower fee and applied when the season rolls over. The fee is paid from the team budget.</div>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-rename-confirm" type="button">Confirm rename</button><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
        bodyEl.querySelector('#gt3-rename-confirm').addEventListener('click', function () {
          var name = bodyEl.querySelector('#gt3-new-team-name').value.trim();
          var when = bodyEl.querySelector('#gt3-rename-when').value;
          if (name.length < 2) return toast('Enter a team name of at least 2 characters.', 'bad');
          act('renameTeam', { teamId: team.id, name: name, when: when }, when === 'next' ? 'Next-season name reserved.' : 'Team renamed.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
  }

  function openTeamMoney(teamId) {
    var team = findTeam(teamId);
    var m = me();
    openModal('Add funds to ' + team.name, '<div class="gt3-form"><div class="gt3-note">Team budget: <strong>' + esc(money(team.budget)) + '</strong> · Your wallet: <strong>' + esc(money(m.wallet)) + '</strong></div><div class="gt3-field"><label>Amount</label><input class="gt3-input" id="gt3-team-amount" type="number" min="1000" step="50000" value="1000000"></div><div class="gt3-note">Money only moves from your wallet into the team. It cannot be taken back out; use an owner salary for that.</div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-confirm-team-money" type="button">Add funds</button><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
      bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
      bodyEl.querySelector('#gt3-confirm-team-money').addEventListener('click', function () {
        var amount = Number(bodyEl.querySelector('#gt3-team-amount').value);
        act('depositTeam', { teamId: team.id, amount: amount }, 'Added ' + money(amount) + ' to ' + team.name + '.').then(function (res) { if (res.ok) closeModal(); });
      });
    });
  }

  function openTeamSalary(teamId) {
    var team = findTeam(teamId);
    var cap = Math.floor(Number(team.racingIncome || 0) * 0.15);
    var current = Number(team.salaryAnnual || 0);
    openModal('Owner salary · ' + team.name, '<div class="gt3-form">'
      + '<div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>Team racing income</span><strong>' + esc(money(team.racingIncome || 0)) + '</strong></div><div class="gt3-breakdown__row"><span>Salary cap (15%)</span><strong>' + esc(money(cap)) + '</strong></div><div class="gt3-breakdown__row"><span>Team budget</span><strong>' + esc(money(team.budget)) + '</strong></div></div>'
      + '<div class="gt3-field"><label>Annual salary</label><input class="gt3-input" id="gt3-salary-annual" type="number" min="0" step="1000" max="' + cap + '" value="' + current + '"></div>'
      + '<div class="gt3-note">Paid monthly from the team budget. The annual figure cannot exceed 15% of the team\'s racing income. Set it to 0 to stop the salary.</div>'
      + '<div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-confirm-salary" type="button">Save salary</button><button class="gt3-btn" type="button" data-close>Cancel</button></div></div>', function (bodyEl) {
        bodyEl.querySelector('[data-close]').addEventListener('click', closeModal);
        bodyEl.querySelector('#gt3-confirm-salary').addEventListener('click', function () {
          var annual = Number(bodyEl.querySelector('#gt3-salary-annual').value) || 0;
          act('setTeamSalary', { teamId: team.id, annual: annual }, 'Salary saved.').then(function (res) { if (res.ok) closeModal(); });
        });
      });
  }

  /* ── Entry flow ────────────────────────────────────────────────────────── */
  function transportPreview(car, race) {
    var garage = findGarage(car.homeGarageId);
    if (!garage) return null;
    var prev = S.entries
      .filter(function (e) { return e.ownedCarId === car.id && e.status !== 'withdrawn' && e.raceId !== race.id; })
      .map(function (e) { return { e: e, r: findRace(e.raceId) }; })
      .filter(function (x) { return x.r && x.r.startDate < race.startDate; })
      .sort(function (a, b) { return a.r.startDate.localeCompare(b.r.startDate); });
    var from = null, fromType = 'garage', gapDays = null;
    if (prev.length) {
      var last = prev[prev.length - 1];
      var gap = Math.round((parseDate(race.startDate) - parseDate(last.r.startDate)) / 86400000);
      if (gap < Number(S.meta.transport.raceToRaceWindowDays)) { from = last.r; fromType = 'circuit'; gapDays = gap; }
    }
    if (!from) from = garage;
    var direct = haversineKm(from, race);
    var sameContinent = from.continent ? from.continent === race.continent : true;
    var roadKm = Math.round(direct * Number(S.meta.transport.roadFactor));
    var fromCode = String(from.countryCode || '').toUpperCase();
    var toCode = String(race.countryCode || '').toUpperCase();
    var sameCountry = !!fromCode && !!toCode && fromCode === toCode;
    var fromIsland = isIslandCodeLocal(fromCode);
    var toIsland = isIslandCodeLocal(toCode);
    var islandMove = !sameCountry && (fromIsland || toIsland);
    var roadLinkedIsland = false;
    if (islandMove) {
      if (fromIsland && !toIsland && isIslandRoadLinkedLocal(fromCode, race.continent)) { islandMove = false; roadLinkedIsland = true; }
      else if (toIsland && !fromIsland && isIslandRoadLinkedLocal(toCode, from.continent)) { islandMove = false; roadLinkedIsland = true; }
    }
    var reportBy = race.arrivalDeadline || race.startDate;
    var rawAvailable = diffDays(S.meta.currentDate, reportBy);
    var availableDays = fromType === 'circuit'
      ? Math.max(0, Math.round((parseDate(reportBy) - parseDate(from.endDate || from.startDate)) / 86400000))
      : (rawAvailable < 0 ? 7 : rawAvailable);
    var speeds = S.meta.transport.speeds || {};
    var roadDays = Math.max(1, Math.ceil(roadKm / Number(speeds.roadKmPerDay || 750)) + Number(speeds.roadBaseDays == null ? 1 : speeds.roadBaseDays));
    var seaDays = Number(speeds.seaBaseDays == null ? 10 : speeds.seaBaseDays) + Math.ceil(direct / Number(speeds.seaKmPerDay || 700));
    var airDays = direct > 8000 ? Number(speeds.airLongDays || 4) : Number(speeds.airBaseDays || 2);
    var roadPossible = !islandMove && sameContinent;
    var mode = 'air';
    if (roadPossible && roadDays <= availableDays) mode = 'road';
    else if (seaDays <= availableDays) mode = 'sea';
    var km = mode === 'road' ? roadKm : Math.round(direct);
    var cfg = S.meta.transport[mode];
    var handlingFee = islandMove && mode !== 'road' ? Number(S.meta.transport.islandHandling || 0) : 0;
    var baseCost = Math.round(Number(cfg.fixed) + km * Number(cfg.perKm) + handlingFee);
    var fleetCars = 1 + S.entries.filter(function (e) {
      return e.raceId === race.id && e.status !== 'withdrawn'
        && e.entrantType === (car.ownerType === 'team' ? 'team' : 'privateer') && e.entrantId === car.ownerId;
    }).length;
    var cost = Math.round(baseCost * fleetFactorLocal(fleetCars));
    var travelDays = mode === 'road' ? roadDays : (mode === 'sea' ? seaDays : airDays);
    return { fleetCars: fleetCars, baseCost: baseCost, fromType: fromType, fromLabel: fromType === 'circuit' ? from.circuit + ' (' + from.city + ')' : garage.city + ' (' + garage.country + ')', toLabel: race.circuit + ' (' + race.city + ')', reportBy: reportBy, distanceKm: km, mode: mode, island: islandMove, roadLinkedIsland: roadLinkedIsland, handlingFee: handlingFee, availableDays: availableDays, roadDays: roadDays, seaDays: seaDays, airDays: airDays, travelDays: travelDays, cost: cost, gapDays: gapDays };
  }

  function openEntry(raceId, presetTeamId) {
    var race = findRace(raceId);
    if (!race) return toast('The GT calendar has not been published yet.', 'bad');
    if (presetTeamId) {
      activeEntryKey = 'team:' + presetTeamId;
      localStorage.setItem('btg.gt3.entry', activeEntryKey);
    }
    var owner = activeEntry();
    if (!owner) return toast('No GT entry selected.', 'bad');
    function body() {
      var cars = carsFor(owner.ownerType, owner.ownerId);
      var drivers = owner.ownerType === 'team' ? teamEntryDrivers(findTeam(owner.ownerId), race) : [findDriver(owner.ownerId)].filter(Boolean);
      var support = S.meta.supportPackages[race.days === 2 ? '2-day' : '1-day'];
      return '<div class="gt3-form"><div class="gt3-breakdown"><div class="gt3-breakdown__row"><span>' + esc(race.name) + '</span><strong>' + esc(fmtDate(race.startDate)) + '</strong></div><div class="gt3-breakdown__row"><span>' + esc(race.format) + ' · ' + esc(race.circuit) + '</span><strong>Entry ' + esc(money(race.entryFee)) + '</strong></div></div>'
        + (cars.length ? '<div class="gt3-field"><label>Car</label><select class="gt3-select" id="gt3-entry-car">' + cars.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.make + ' ' + c.model + ' · ' + c.condition) + '</option>'; }).join('') + '</select></div>' : '<div class="gt3-note" style="color:var(--gt3-warn)">This entrant has no car. Buy one from the Car Market first.</div>')
        + (drivers.length ? '<div class="gt3-field"><label>Driver</label><select class="gt3-select" id="gt3-entry-driver">' + drivers.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + (owner.ownerType === 'driver' ? ' · privateer' : '') + '</option>'; }).join('') + '</select></div>' : '<div class="gt3-note" style="color:var(--gt3-warn)">No eligible driver. Add a driver to the team first.</div>')
        + '<label class="gt3-check"><input type="checkbox" id="gt3-entry-support" checked> Include race support package \u2014 <strong>' + esc(money(support.total)) + ' total</strong></label>'
        + '<div class="gt3-note" style="margin-top:-2px">Tyres ' + esc(money(support.items.tyres)) + ' \u00b7 Fuel/fluids ' + esc(money(support.items.fuelAndFluids)) + ' \u00b7 Mechanics ' + esc(money(support.items.mechanicsAndEngineers)) + ' \u00b7 Engine/gearbox ' + esc(money(support.items.engineAndGearboxWear)) + ' \u00b7 Brakes ' + esc(money(support.items.brakesAndConsumables)) + ' \u00b7 Spares/damage ' + esc(money(support.items.sparePartsAndDamage)) + '</div>'
        + '<div id="gt3-entry-preview"></div><div class="gt3-inline"><button class="gt3-btn gt3-btn--primary" id="gt3-confirm-entry" type="button"' + (cars.length && drivers.length ? '' : ' disabled') + '>Confirm entry</button><button class="gt3-btn" type="button" data-close>Cancel</button></div><div class="gt3-note">Transport is charged on every entry. If this car raced within ' + esc(S.meta.transport.raceToRaceWindowDays) + ' days, the leg starts at the previous circuit; otherwise it starts at the home garage. Cross-continent legs use air freight.</div></div>';
    }
    openModal('Enter ' + race.name, body(), function (bodyEl) {
      function bind() {
        var carSel = bodyEl.querySelector('#gt3-entry-car');
        var drvSel = bodyEl.querySelector('#gt3-entry-driver');
        var support = bodyEl.querySelector('#gt3-entry-support');
        var preview = bodyEl.querySelector('#gt3-entry-preview');
        var confirm = bodyEl.querySelector('#gt3-confirm-entry');
        var cancel = bodyEl.querySelector('[data-close]');
        if (cancel) cancel.addEventListener('click', closeModal);
        function refresh() {
          if (!carSel || !preview) return;
          var car = findOwnedCar(carSel.value);
          var t = car ? transportPreview(car, race) : null;
          var supportCfg = S.meta.supportPackages[race.days === 2 ? '2-day' : '1-day'];
          var sup = support && support.checked ? Number(supportCfg.total) : 0;
          var season = car ? seasonEntryForCar(car.id) : null;
          var fee = season ? 0 : Number(race.entryFee);
          var total = fee + (t ? t.cost : 0) + sup;
          var wallet = owner.wallet;
          var drv = drvSel ? findDriver(drvSel.value) : null;
          var policy = drv ? driverPolicyLocal(drv) : null;
          var policyBlocked = policy === 'no';
          var needsPerm = policy === 'ask' || (policy === 'auto' && mainSeriesConflictLocal(drv, race));
          var perm = drv ? permissionFor(drv.id, race.id) : null;
          var pendingReq = drv ? (S.permissionRequests || []).find(function (r) { return r.driverId === drv.id && r.raceId === race.id && r.status === 'pending'; }) : null;
          var deniedReq = drv ? (S.permissionRequests || []).filter(function (r) { return r.driverId === drv.id && r.raceId === race.id && r.status === 'denied'; }).sort(function (a, b) { return (a.decidedAt || '').localeCompare(b.decidedAt || ''); }).pop() : null;
          var f2 = drv ? f2TravelCheck(drv, race) : { ok: true, reasons: [] };
          var infeasible = t && Number(t.airDays) > Number(t.availableDays);
          if (confirm) confirm.disabled = policyBlocked || (needsPerm && !perm) || !f2.ok || infeasible;

          preview.innerHTML = '<div class="gt3-breakdown" style="margin-top:2px"><div class="gt3-breakdown__row"><span>Entry fee</span><strong>' + (season ? '\u20ac0 \u00b7 season covered' : esc(money(race.entryFee))) + '</strong></div>'
            + (season ? '<div class="gt3-breakdown__note">Covered by ' + esc(season.productLabel) + '.</div>' : '')
            + (t ? '<div class="gt3-breakdown__row"><span>Transport \u00b7 ' + esc(t.mode === 'air' ? 'air freight' : t.mode === 'sea' ? 'sea freight' : 'road') + ' \u00b7 ' + esc(t.distanceKm.toLocaleString('en-GB')) + ' km</span><strong>' + esc(money(t.cost)) + '</strong></div><div class="gt3-breakdown__note">' + esc(t.fromType === 'circuit' ? 'Race-to-race (gap ' + t.gapDays + ' days): ' : 'From garage: ') + esc(t.fromLabel) + ' → ' + esc(t.toLabel) + ' \u00b7 Report by ' + esc(t.reportBy) + ' \u00b7 ' + esc(t.travelDays) + 'd transit / ' + esc(t.availableDays) + 'd available' + (t.fleetCars > 1 ? ' \u00b7 fleet rate ' + Math.round(fleetFactorLocal(t.fleetCars) * 100) + '% for ' + t.fleetCars + ' cars' : '') + (t.roadLinkedIsland ? ' \u00b7 island road link' : '') + '</div>' : '<div class="gt3-breakdown__note">No home garage on this car \u2014 assign one in My Garage first.</div>')
            + (t && t.handlingFee ? '<div class="gt3-breakdown__row"><span>Island freight handling</span><strong>' + esc(money(t.handlingFee)) + '</strong></div>' : '')
            + (sup ? '<div class="gt3-breakdown__row"><span>Race support package (total)</span><strong>' + esc(money(sup)) + '</strong></div>' : '')
            + '<div class="gt3-breakdown__row gt3-breakdown__total"><span>Total</span><span>' + esc(money(total)) + '</span></div><div class="gt3-breakdown__row"><span>Balance after entry</span><span>' + esc(money(wallet - total)) + '</span></div>'
            + (infeasible ? '<div class="gt3-breakdown__note" style="color:var(--gt3-bad)">Cannot reach this round in time. Report by ' + esc(t.reportBy) + '; even air freight needs ' + esc(t.airDays) + ' days and only ' + esc(t.availableDays) + ' are available.</div>' : '')
            + (policyBlocked ? '<div class="gt3-breakdown__note" style="color:var(--gt3-bad)">GT3 racing is not allowed for this driver by their team principal.</div>' : '')
             + (policy === 'full' ? '<div class="gt3-breakdown__note" style="color:var(--gt3-warn)">Fully free: this driver can race even when it clashes with their own series. The team may need a reserve to cover them.</div>' : '')
             + (policy === 'auto' && !mainSeriesConflictLocal(drv, race) ? '<div class="gt3-breakdown__note" style="color:var(--gt3-good)">Free to race: no clash with their own series.</div>' : '')
             + (needsPerm ? '<div class="gt3-breakdown__note" style="color:' + (perm ? 'var(--gt3-good)' : (pendingReq ? 'var(--gt3-warn)' : 'var(--gt3-bad)')) + '">' + (perm ? 'TP permission approved by ' + esc(perm.decidedBy || 'the team principal') + '.' : pendingReq ? 'TP permission pending — awaiting ' + esc(pendingReq.baseTeam) + ' TP.' : (deniedReq ? 'TP permission denied by ' + esc(deniedReq.decidedBy || 'the team principal') + '. Request again if needed.' : 'TP permission required — ' + esc(permissionTeamLocal(drv)) + ' must approve this entry.')) + '</div>' : '')
            + (!f2.ok ? '<div class="gt3-breakdown__note" style="color:var(--gt3-bad)">F2 travel conflict: ' + esc(f2.reasons.join(' ')) + '</div>' : (drv && String(drv.baseSeries || '').toUpperCase() === 'F2' ? '<div class="gt3-breakdown__note" style="color:var(--gt3-good)">F2 calendar: travel fits between rounds.</div>' : ''))
            + (needsPerm && !perm && !pendingReq ? '<button class="gt3-btn gt3-btn--sm" type="button" id="gt3-request-permission">Request TP permission</button>' : '')
            + '</div>';
          var reqBtn = preview.querySelector('#gt3-request-permission');
          if (reqBtn && drv) reqBtn.addEventListener('click', function () {
            act('requestPermission', {
              driverId: drv.id,
              raceId: race.id,
              entrantType: owner.ownerType === 'team' ? 'team' : 'privateer',
              entrantId: owner.ownerId
            }, 'Permission request sent to the team principal\'s mail.').then(function (res) {
              if (res.ok) { closeModal(); openEntry(raceId, presetTeamId); }
            });
          });
        }
        if (carSel) carSel.addEventListener('change', refresh);
        if (support) support.addEventListener('change', refresh);
        if (confirm) confirm.addEventListener('click', function () {
          if (!carSel || !drvSel) return;
          act('enterRace', { raceId: race.id, entrantType: owner.ownerType === 'team' ? 'team' : 'privateer', entrantId: owner.ownerId, ownedCarId: carSel.value, driverId: drvSel.value, includeSupport: !!(support && support.checked) }, 'Entry confirmed for ' + race.name + '.').then(function (res) { if (res.ok) closeModal(); });
        });
        refresh();
      }
      bind();
    });
  }

  /* ── Mount / load ──────────────────────────────────────────────────────── */
  function onRootClick(e) {
    var zoom = e.target.closest('.gt3-car__img') || e.target.closest('.gt3-own-thumb');
    if (zoom && zoom.tagName === 'IMG') { openLightbox(zoom.src, zoom.alt); return; }
    var ownerFilterBtn = e.target.closest('[data-owner-filter]');
    if (ownerFilterBtn) { ownerCarFilter = ownerFilterBtn.dataset.ownerFilter; ownerCarPage = 0; render(); return; }
    var ownerPageBtn = e.target.closest('[data-owner-page]');
    if (ownerPageBtn) { ownerCarPage += ownerPageBtn.dataset.ownerPage === 'next' ? 1 : -1; if (ownerCarPage < 0) ownerCarPage = 0; render(); return; }
    var filterBtn = e.target.closest('[data-discount-filter]');
    if (filterBtn) { discountFilter = filterBtn.dataset.discountFilter; discountPage = 0; render(); return; }
    var pageBtn = e.target.closest('[data-discount-page]');
    if (pageBtn) { discountPage += pageBtn.dataset.discountPage === 'next' ? 1 : -1; if (discountPage < 0) discountPage = 0; render(); return; }
    var specBtn = e.target.closest('[data-spec-car]');
    if (specBtn) { e.stopPropagation(); openCarSpecs(specBtn.dataset.specCar); return; }
    var entryBtn = e.target.closest('[data-entry]');
    if (entryBtn) { setActiveEntry(entryBtn.dataset.entry); return; }
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var a = b.dataset.act;
    if (a === 'mapReset') { initGarageMap(); return; }
    if (a === 'buySeason') {
      var seasonCar = document.getElementById('gt3-season-car');
      var seasonProduct = document.getElementById('gt3-season-product');
      if (!seasonCar || !seasonCar.value) return toast('Buy a car first.', 'bad');
      if (seasonEntryForCar(seasonCar.value)) return toast('That car already has a season entry.', 'bad');
      act('buySeasonEntry', { ownedCarId: seasonCar.value, product: seasonProduct ? seasonProduct.value : 'pro' }, 'Season entry purchased.')
        .then(function (res) { if (res.ok && res.result && res.result.refunded) toast(money(res.result.refunded) + ' of entry fees refunded.', 'good'); });
      return;
    }
    if (a === 'buyCar') openBuyCar(b.dataset.car, b.dataset.condition);
    else if (a === 'viewCarListings') openCarListings(b.dataset.car, b.dataset.condition);
    else if (a === 'buyGarage') openBuyGarage(b.dataset.location, Number(b.dataset.size));
    else if (a === 'buyCarForGarage') openBuyCarForGarage(b.dataset.garage);
    else if (a === 'transferGarage') openTransferGarage(b.dataset.garage);
    else if (a === 'moveCars') openMoveCars(b.dataset.garage);
    else if (a === 'moveCarToTeam') openMoveCarToTeam(b.dataset.car);
    else if (a === 'sellGarage') {
      var sg = findGarage(b.dataset.garage);
      if (sg && confirm('Sell ' + (sg.name || garageSizeName(sg.size)) + ' in ' + sg.city + ' for ' + money(Math.round(sg.price * 0.2)) + '?')) {
        act('sellGarage', { garageId: sg.id }, 'Garage sold.');
      }
    } else if (a === 'endGarageRental') {
      var eg = findGarage(b.dataset.garage);
      if (eg && confirm('End the rental in ' + eg.city + '? The remaining rent is not refunded.')) {
        act('endGarageRental', { garageId: eg.id }, 'Rental ended.');
      }
    } else if (a === 'carCosts') openCarCosts(b.dataset.car);
    else if (a === 'garageCosts') openGarageCosts(b.dataset.garage);
    else if (a === 'sellCar') {
      var sc = findOwnedCar(b.dataset.car);
      if (sc && confirm('Sell the ' + sc.condition + ' ' + sc.make + ' ' + sc.model + ' (' + (sc.km || 0) + ' km) for ' + money(Math.round(sc.price * 0.4)) + '?')) {
        act('sellCar', { ownedCarId: sc.id }, 'Car sold.');
      }
    }
    else if (a === 'enter') openEntry(b.dataset.race);
    else if (a === 'enterTeam') { var next = nextRace(); if (!next) return toast('The GT calendar has not been published yet.', 'bad'); openEntry(next.id, b.dataset.team); }
    else if (a === 'withdraw') { if (confirm('Withdraw this entry? The entry fee, transport and race support are refunded.')) act('withdrawEntry', { entryId: b.dataset.entry }, 'Entry withdrawn and refunded.'); }
    else if (a === 'addDriver') openAddDriver(b.dataset.team);
    else if (a === 'signContract') openSignContract(b.dataset.team);
    else if (a === 'addJunior') openAddDriver(b.dataset.team, 'junior');
    else if (a === 'depositTeam') openTeamMoney(b.dataset.team);
    else if (a === 'teamSalary') openTeamSalary(b.dataset.team);
    else if (a === 'teamLogo') openTeamLogo(b.dataset.team);
    else if (a === 'renameTeam') openRenameTeam(b.dataset.team);
    else if (a === 'sellTeam') openSellTeam(b.dataset.team);
    else if (a === 'bidTeam') openBidTeam(b.dataset.team);
    else if (a === 'cancelTeamSale') act('cancelTeamSale', { teamId: b.dataset.team }, 'Sale cancelled.');
    else if (a === 'removeDriver') act('removeTeamDriver', { teamId: b.dataset.team, driverId: b.dataset.driver }, 'Driver removed.');
    else if (a === 'removeJunior') act('removeTeamJunior', { teamId: b.dataset.team, driverId: b.dataset.driver }, 'Junior removed.');
    else if (a === 'promoteJunior') act('promoteJunior', { teamId: b.dataset.team, driverId: b.dataset.driver }, 'Junior promoted to a race seat.');
    else if (a === 'approvePermission') act('decidePermission', { requestId: b.dataset.request, decision: 'approve' }, 'Permission approved.');
    else if (a === 'denyPermission') act('decidePermission', { requestId: b.dataset.request, decision: 'deny' }, 'Permission denied.');
    else if (a === 'approveAllPermissions') act('decideAllPermissions', {}, 'All pending permissions approved.');
    else if (a === 'toggleDiscount') {
      var discDriver = findDriver(b.dataset.driver);
      if (discDriver) act('setDriverDiscount', { driverId: discDriver.id, kind: b.dataset.kind, enabled: b.dataset.enabled !== '1', admin: true }, 'Driver discount updated.');
    }
    else if (a === 'goTeams') { tab = 'teams'; render(); }
    else if (a === 'goGarages') { tab = 'garages'; render(); }
    else if (a === 'goCars') { tab = 'cars'; render(); }
  }

  function mount(el, opts) {
    if (!el) return;
    options = Object.assign({}, opts || {});
    rootEl = el;
    var key = (options.identityKind || '') + ':' + (options.identityName || '') + ':' + (options.mode || 'full');
    if (rootEl.dataset.gt3Mounted === '1' && S && rootEl.dataset.gt3Key === key) { render(); return; }
    try { rootEl.removeEventListener('click', onRootClick); } catch (e) {}
    bound = false;
    rootEl.dataset.gt3Key = key;
    rootEl.dataset.gt3Mounted = '1';
    S = null;
    rootEl.innerHTML = shellHtml();
    app = rootEl.querySelector('#gt3-app');
    entryBar = rootEl.querySelector('#gt3-entrybar');
    walletEl = rootEl.querySelector('#gt3-wallet');
    walletNoteEl = rootEl.querySelector('#gt3-wallet-note');

    modal = document.getElementById('gt3-modal');
    toastEl = document.getElementById('gt3-toast');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'gt3-modal'; modal.className = 'gt3-modal'; modal.setAttribute('aria-hidden', 'true');
      document.body.appendChild(modal);
    }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'gt3-toast'; toastEl.className = 'gt3-toast';
      document.body.appendChild(toastEl);
    }

    if (!bound) {
      bound = true;
      rootEl.querySelector('#gt3-refresh').addEventListener('click', function () { load(); });
      rootEl.addEventListener('click', onRootClick);
      rootEl.querySelectorAll('.gt3-tab').forEach(function (b) {
        b.addEventListener('click', function () { tab = b.dataset.tab; render(); });
      });
    }
    load();
  }

  function loadUnavailable() {
    app.innerHTML = '<div class="gt3-card"><div class="gt3-empty">The GT marketplace is not available right now.<br><br><span class="gt3-note">' + (window.location.protocol === 'file:' ? 'Run the site with <strong>node server.js</strong> for local testing.' : 'Please try again later.') + '</span></div></div>';
  }

  function load() {
    if (!gt3LocalApi()) {
      gt3Remote('state').then(function (res) {
        if (!res || !res.ok) throw new Error((res && res.error) || 'state failed');
        S = res.state;
        if (res.identityId) identityId = res.identityId;
        render();
      }).catch(function () { loadUnavailable(); });
      return;
    }
    var ensure = null;
    if (options.identityKind && options.identityName && !options._ensured) {
      ensure = api('ensureIdentity', { kind: options.identityKind, name: options.identityName, teams: options.teamKeys || [] }).then(function (res) {
        if (res && res.ok) { identityId = res.result.identityId; options._ensured = true; }
      });
    }
    Promise.resolve(ensure).catch(function () {}).then(function () {
      return fetch('/api/gt3/state', { cache: 'no-store' });
    }).then(function (r) {
      if (!r.ok) throw new Error('state ' + r.status);
      return r.json();
    }).then(function (res) {
      if (!res.ok) throw new Error(res.error || 'state failed');
      S = res.state;
      render();
    }).catch(function () { loadUnavailable(); });
  }

  window.BTG.GT3 = {
    mount: mount,
    unmount: function () {
      if (rootEl) {
        try { rootEl.removeEventListener('click', onRootClick); } catch (e) {}
        rootEl.innerHTML = '';
        rootEl.dataset.gt3Mounted = '';
        rootEl.dataset.gt3Key = '';
      }
      S = null;
      bound = false;
    },
    refresh: function () { if (S) render(); },
    state: function () { return S; },
    ensureLoaded: ensureLoaded,
    mailItemsFor: mailItemsFor,
    decidePermissionMail: decidePermissionMail
  };
})();

