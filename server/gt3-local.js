/* ═══════════════════════════════════════════════════════════════════════════
   BTG GT3 API (JSON file store)

   This module is intentionally local-only. It does not talk to Supabase and
   does not change any live data. The static site calls:

       GET  /api/gt3/state      -> everything the GT3 page needs
       POST /api/gt3/action     -> { action: "...", ... }
       POST /api/gt3/reset      -> restore the seed (test convenience)

   Data lives in local-gt3/gt3-db.json, created from local-gt3/gt3-seed.json.
   ═══════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'local-gt3');
const SEED = path.join(DIR, 'gt3-seed.json');
const DB = path.join(DIR, 'gt3-db.json');

function ensureDb() {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
  if (!fs.existsSync(DB)) {
    if (!fs.existsSync(SEED)) throw new Error('gt3_seed_missing');
    fs.copyFileSync(SEED, DB);
  }
}

function loadDb() {
  ensureDb();
  const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  if (!Array.isArray(db.seasonEntries)) db.seasonEntries = [];
  if (!Array.isArray(db.gt3Contracts)) db.gt3Contracts = [];
  if (!Array.isArray(db.carListings)) db.carListings = [];
  const dailyChanged = ensureDailyListings(db);
  const costsChanged = renewOwnedCosts(db);
  const payrollChanged = payTeamSalaries(db);
  const namesChanged = applyPendingTeamNames(db);
  const auctionsChanged = settleTeamAuctions(db);
  if (dailyChanged || costsChanged || payrollChanged || namesChanged || auctionsChanged) saveDb(db);
  return db;
}

function saveDb(db) {
  db.updatedAt = new Date().toISOString();
  const tmp = DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB);
}

function resetDb() {
  if (!fs.existsSync(SEED)) throw new Error('gt3_seed_missing');
  fs.copyFileSync(SEED, DB);
  return loadDb();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fail(code, message) {
  const e = new Error(message || code);
  e.code = code;
  throw e;
}

function nextId(db, key, prefix) {
  db.counters = db.counters || {};
  db.counters[key] = num(db.counters[key]) + 1;
  return prefix + '-' + db.counters[key];
}

function normName(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function teamKeyNorm(v) {
  return String(v || '').toLowerCase()
    .replace(/^(f1|f2|xgt|gpp2|gt1)\s+/, '')
    .replace(/[^a-z0-9]+/g, '');
}

function slugId(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function uniqueDriverId(db, name) {
  var base = slugId(name) || 'local';
  var id = 'gt3-' + base;
  var n = 2;
  while (db.drivers.some(function (d) { return d.id === id; })) id = 'gt3-' + base + '-' + (n++);
  return id;
}

function now() { return new Date().toISOString(); }

/*
 * GT has its own in-universe clock, independent of F1, F2 and XGT. Everything
 * dated inside the GT module uses this date, not the wall clock.
 */
function universeToday(db) {
  return String((db && db.meta && db.meta.currentDate) || new Date().toISOString().slice(0, 10)).slice(0, 10);
}
function universeNow(db) {
  return universeToday(db) + 'T12:00:00.000Z';
}

/* ── Lookups ─────────────────────────────────────────────────────────────── */
function findRace(db, id) { return db.races.find((r) => r.id === id); }
function findCar(db, id) { return db.cars.find((c) => c.id === id); }
function findLocation(db, id) { return db.garageLocations.find((l) => l.id === id); }
function findTeam(db, id) { return db.teams.find((t) => t.id === id); }
function findDriver(db, id) { return db.drivers.find((d) => d.id === id); }
function findUser(db, id) { return db.users.find((u) => u.id === id); }
function findOwnedCar(db, id) { return db.ownedCars.find((c) => c.id === id); }
function findOwnedGarage(db, id) { return db.ownedGarages.find((g) => g.id === id); }

function identity(db, id) {
  const user = findUser(db, id);
  if (user) return { kind: 'user', id: user.id, name: user.name, role: user.role, wallet: user.wallet, ref: user };
  const driver = findDriver(db, id);
  if (driver) return { kind: 'driver', id: driver.id, name: driver.name, role: driver.gt3Role === 'tp' ? 'tp' : 'driver', wallet: driver.wallet, ref: driver };
  fail('identity_not_found');
}

function walletOf(db, ownerType, ownerId) {
  if (ownerType === 'team') {
    const t = findTeam(db, ownerId);
    if (!t) fail('team_not_found');
    return t;
  }
  if (ownerType === 'user') {
    const u = findUser(db, ownerId);
    if (!u) fail('owner_not_found');
    return u;
  }
  if (ownerType === 'driver') {
    const d = findDriver(db, ownerId);
    if (!d) fail('driver_not_found');
    return d;
  }
  fail('bad_owner_type');
}

function balanceOf(db, ownerType, ownerId) {
  const row = walletOf(db, ownerType, ownerId);
  return ownerType === 'team' ? num(row.budget) : num(row.wallet);
}

function labelOfOwner(db, ownerType, ownerId) {
  if (ownerType === 'team') { const t = findTeam(db, ownerId); return t ? t.name : ownerId; }
  if (ownerType === 'user') { const u = findUser(db, ownerId); return u ? u.name : ownerId; }
  if (ownerType === 'driver') { const d = findDriver(db, ownerId); return d ? d.name : ownerId; }
  return ownerId;
}

function renameTeamNow(db, team, name) {
  team.name = name;
  (db.gt3Contracts || []).forEach(function (c) { if (c.teamId === team.id) c.teamName = name; });
  (db.entries || []).forEach(function (e) {
    if (e.entrantType === 'team' && e.entrantId === team.id) e.entrantName = name;
  });
  (db.seasonEntries || []).forEach(function (se) {
    if (se.ownerType === 'team' && se.ownerId === team.id) se.ownerName = name;
  });
  (db.ownedCars || []).forEach(function (c) {
    if (c.ownerType === 'team' && c.ownerId === team.id) c.ownerName = name;
  });
  (db.ownedGarages || []).forEach(function (g) {
    if (g.ownerType === 'team' && g.ownerId === team.id) g.ownerName = name;
  });
}

function applyPendingTeamNames(db) {
  const season = num(db.meta && db.meta.season);
  let changed = false;
  (db.teams || []).forEach(function (team) {
    if (!team.pendingName) return;
    if (num(team.pendingSeason) > season) return;
    const name = String(team.pendingName).trim();
    const taken = db.teams.some(function (t) {
      return t.id !== team.id && String(t.name).toLowerCase() === name.toLowerCase();
    });
    if (!name || taken) {
      team.pendingName = null;
      team.pendingSeason = null;
      changed = true;
      return;
    }
    renameTeamNow(db, team, name);
    team.pendingName = null;
    team.pendingSeason = null;
    team.renamedAt = universeNow(db);
    changed = true;
  });
  return changed;
}

function teamAuctionLive(team) {
  return !!(team && team.auction && team.auction.status === 'live');
}

function settleTeamAuctions(db) {
  let changed = false;
  const t = Date.now();
  (db.teams || []).forEach(function (team) {
    const a = team.auction;
    if (!a || a.status !== 'live') return;
    if (Date.parse(a.endsAt) > t) return;
    const sellerType = team.ownerType || 'driver';
    const sellerId = team.ownerId;
    if (a.highestBidderId && num(a.highestBid) > 0) {
      team.ownerType = 'driver';
      team.ownerId = a.highestBidderId;
      team.ownerName = a.highestBidderName || a.highestBidderId;
      team.salaryAnnual = 0;
      team.salaryMonthly = 0;
      team.salaryPaidThrough = null;
      team.pendingName = null;
      team.pendingSeason = null;
      team.soldAt = now();
      team.soldFor = num(a.highestBid);
      credit(db, sellerType, sellerId, num(a.highestBid), 'team_sale', 'Team sale · ' + team.name);
      a.status = 'sold';
      a.settledAt = now();
    } else {
      a.status = 'expired';
      a.settledAt = now();
    }
    changed = true;
  });
  return changed;
}

function logTransaction(db, ownerType, ownerId, type, label, amount, balanceAfter) {
  const id = nextId(db, 'transaction', 'txn');
  db.transactions.unshift({
    id,
    at: universeNow(db),
    ownerType,
    ownerId,
    ownerName: labelOfOwner(db, ownerType, ownerId),
    type,
    label,
    amount,
    balanceAfter
  });
  if (db.transactions.length > 500) db.transactions.length = 500;
}

function charge(db, ownerType, ownerId, amount, type, label) {
  const row = walletOf(db, ownerType, ownerId);
  const key = ownerType === 'team' ? 'budget' : 'wallet';
  const balance = num(row[key]);
  if (amount > 0 && balance < amount) fail('insufficient_funds', 'Not enough money. Need €' + Math.round(amount).toLocaleString('en-GB') + ', have €' + Math.round(balance).toLocaleString('en-GB') + '.');
  row[key] = balance - amount;
  logTransaction(db, ownerType, ownerId, type, label, -amount, row[key]);
  return row[key];
}

function credit(db, ownerType, ownerId, amount, type, label) {
  const row = walletOf(db, ownerType, ownerId);
  const key = ownerType === 'team' ? 'budget' : 'wallet';
  row[key] = num(row[key]) + amount;
  logTransaction(db, ownerType, ownerId, type, label, amount, row[key]);
  return row[key];
}

function fmtMoney(v) {
  return '€' + Math.round(num(v)).toLocaleString('en-GB');
}

/* A team owner may draw a salary of at most 15% of the team's racing income. */
function garageRunningCostsFor(db, price) {
  const cfg = (db.meta && db.meta.garageRunningCosts) || { rate: 0.03, items: [] };
  const annual = num(price) * num(cfg.rate);
  const items = (cfg.items || []).map(function (item) {
    return {
      key: item.key,
      label: item.label,
      value: Math.round(annual * num(item.share) / 50) * 50
    };
  });
  return { items: items, total: items.reduce(function (sum, item) { return sum + item.value; }, 0) };
}

function salaryCap(db, team) {
  return Math.floor(num(team.racingIncome) * 0.15);
}

/*
 * Salaries are paid monthly from the team budget to the owner. Payments stop
 * when the budget cannot cover the next month; the payroll date does not move
 * until the team is funded again.
 */
function payTeamSalaries(db) {
  const today = universeToday(db);
  let changed = false;
  (db.teams || []).forEach(function (team) {
    const monthly = num(team.salaryMonthly);
    if (!monthly) return;
    const owner = findDriver(db, team.ownerId) || findUser(db, team.ownerId);
    if (!owner) return;
    let paidThrough = String(team.salaryPaidThrough || today).slice(0, 10);
    let months = 0;
    while (paidThrough <= today && months < 30 && num(team.budget) >= monthly) {
      team.budget = num(team.budget) - monthly;
      owner.wallet = num(owner.wallet) + monthly;
      logTransaction(db, 'team', team.id, 'salary', 'Owner salary · ' + owner.name, -monthly, team.budget);
      logTransaction(db, findDriver(db, owner.id) ? 'driver' : 'user', owner.id, 'salary', 'Salary from ' + team.name, monthly, owner.wallet);
      paidThrough = addMonths(paidThrough, 1);
      months += 1;
    }
    if (months) {
      team.salaryPaidThrough = paidThrough;
      changed = true;
    }
  });
  return changed;
}

/* ── Garages / capacity ──────────────────────────────────────────────────── */
function garageCapacity(db, ownerType, ownerId) {
  return db.ownedGarages
    .filter((g) => g.ownerType === ownerType && g.ownerId === ownerId)
    .reduce((sum, g) => sum + num(g.size), 0);
}

function garageOccupancy(db, garageId) {
  return db.ownedCars.filter((c) => c.homeGarageId === garageId).length;
}

function ownedCarCount(db, ownerType, ownerId) {
  return db.ownedCars.filter((c) => c.ownerType === ownerType && c.ownerId === ownerId).length;
}

function garageFreeSlots(db, garageId) {
  const g = findOwnedGarage(db, garageId);
  if (!g) return 0;
  return Math.max(0, num(g.size) - garageOccupancy(db, garageId));
}

function pickGarageForCar(db, ownerType, ownerId) {
  const garages = db.ownedGarages.filter((g) => g.ownerType === ownerType && g.ownerId === ownerId);
  return garages.find((g) => garageFreeSlots(db, g.id) > 0) || null;
}

/* ── Transport ───────────────────────────────────────────────────────────── */
function haversineKm(a, b) {
  const R = 6371;
  const toRad = (x) => x * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function daysBetween(a, b) {
  const A = new Date(a + 'T12:00:00Z');
  const B = new Date(b + 'T12:00:00Z');
  return Math.round((B - A) / 86400000);
}

function addMonths(dateStr, months) {
  const d = new Date((dateStr || new Date().toISOString().slice(0, 10)) + 'T12:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + Number(months || 0));
  return d.toISOString().slice(0, 10);
}

function monthsRemaining(fromDate, toDate) {
  const A = new Date((fromDate || '') + 'T12:00:00Z');
  const B = new Date((toDate || '') + 'T12:00:00Z');
  if (isNaN(A.getTime()) || isNaN(B.getTime()) || B <= A) return 0;
  let m = (B.getUTCFullYear() - A.getUTCFullYear()) * 12 + (B.getUTCMonth() - A.getUTCMonth());
  if (B.getUTCDate() < A.getUTCDate()) m -= 1;
  return Math.max(0, m);
}

/* Fleet discount: moving or maintaining several cars together costs less per car. */
function fleetFactor(count) {
  const n = Math.max(1, Number(count) || 1);
  if (n >= 5) return 0.62;
  if (n === 4) return 0.72;
  if (n === 3) return 0.8;
  if (n === 2) return 0.9;
  return 1;
}

function addDays(dateStr, days) {
  const d = new Date((dateStr || new Date().toISOString().slice(0, 10)) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + Math.max(0, Number(days) || 0));
  return d.toISOString().slice(0, 10);
}

const CAR_ORIGIN_COUNTRY = {
  'Aston Martin': 'United Kingdom', 'Audi': 'Germany', 'BMW': 'Germany', 'Chevrolet': 'United States',
  'Ferrari': 'Italy', 'Ford': 'United States', 'Lamborghini': 'Italy', 'Lexus': 'Japan',
  'McLaren': 'United Kingdom', 'Mercedes-AMG': 'Germany', 'Porsche': 'Germany', 'Acura': 'Japan',
  'Nissan': 'Japan', 'Bentley': 'United Kingdom', 'Cupra': 'Spain', 'Honda': 'Japan',
  'Hyundai': 'South Korea', 'Lynk & Co': 'China', 'Volkswagen': 'Germany'
};

/* New cars are mostly sold in their origin country, with some listings in
   major hubs on other continents. Used cars sit in major hub markets. */
function pickListingLocation(db, listing, car) {
  const all = db.garageLocations || [];
  if (!all.length) return null;
  const seed = String((listing && listing.id) || '');
  const hubs = all.filter(function (l) { return Number(l.costIndex) >= 1.5; });
  const pick = function (arr, s) { return arr[hashSeed(s) % arr.length]; };
  const isNew = !listing || listing.condition !== 'used';
  const origin = car && CAR_ORIGIN_COUNTRY[String(car.make || '')];
  if (isNew && origin) {
    const originLocs = all.filter(function (l) { return l.country === origin; });
    if (originLocs.length && (hashSeed(seed + '|origin') % 100) < 75) return pick(originLocs, seed + '|o');
    const originLoc = originLocs[0] || null;
    const originRegion = originLoc ? originLoc.region : '';
    let other = hubs.filter(function (l) { return l.country !== origin && l.region && l.region !== originRegion; });
    if (!other.length) other = hubs.filter(function (l) { return l.country !== origin; });
    if (!other.length) other = hubs.length ? hubs : all;
    return pick(other, seed + '|hub');
  }
  const pool = hubs.length ? hubs : all;
  return pick(pool, seed + '|used');
}

/* Cars are listed for sale in a real city, not abstractly. */
function listingSeller(db, listing) {
  if (!listing) return null;
  if (listing.locationId) {
    const found = (db.garageLocations || []).find(function (l) { return l.id === listing.locationId; });
    if (found) return found;
  }
  const loc = pickListingLocation(db, listing, findCar(db, listing.carId));
  if (!loc) return null;
  listing.locationId = loc.id;
  listing.city = loc.city;
  listing.country = loc.country;
  listing.countryCode = loc.countryCode;
  listing.lat = loc.lat;
  listing.lng = loc.lng;
  listing.continent = continentOf(loc.countryCode);
  return listing;
}

function shippingQuote(db, from, to) {
  if (!from || !to) return null;
  const directKm = Math.round(haversineKm(from, to));
  const fromCode = String(from.countryCode || '').toUpperCase();
  const toCode = String(to.countryCode || '').toUpperCase();
  const sameCountry = !!fromCode && !!toCode && fromCode === toCode;
  const fromCont = from.continent || continentOf(fromCode);
  const toCont = to.continent || continentOf(toCode);
  const sameContinent = !!fromCont && !!toCont && fromCont === toCont;
  const roadKm = Math.round(directKm * num(db.meta.transport.roadFactor));
  let mode = 'air';
  if (sameCountry && directKm <= num(db.meta.transport.road.maxKm || 4000)) mode = 'road';
  else if (sameContinent && directKm <= 8000) mode = 'sea';
  const cfg = db.meta.transport[mode] || {};
  const distanceKm = mode === 'road' ? roadKm : directKm;
  const cost = Math.round(num(cfg.fixed) + distanceKm * num(cfg.perKm));
  const speeds = db.meta.transport.speeds || {};
  const days = mode === 'road'
    ? Math.max(1, Math.ceil(roadKm / num(speeds.roadKmPerDay || 750)) + num(speeds.roadBaseDays == null ? 1 : speeds.roadBaseDays))
    : mode === 'sea'
      ? num(speeds.seaBaseDays == null ? 10 : speeds.seaBaseDays) + Math.ceil(directKm / num(speeds.seaKmPerDay || 700))
      : (directKm > 8000 ? num(speeds.airLongDays || 4) : num(speeds.airBaseDays || 2));
  return {
    mode: mode, cost: cost, baseCost: cost, days: days, distanceKm: distanceKm,
    fromLabel: (from.city || '') + (from.country ? ', ' + from.country : ''),
    toLabel: (to.city || '') + (to.country ? ', ' + to.country : '')
  };
}

function carInTransit(car) {
  if (!car || !car.transit) return false;
  if (car.transit.readyAt) return Date.parse(car.transit.readyAt) > Date.now();
  return String(car.transit.arriveAt) > new Date().toISOString().slice(0, 10);
}

function moveCarsToGarage(db, carIds, garageId) {
  const garage = findOwnedGarage(db, garageId);
  if (!garage) fail('garage_not_found');
  const ids = Array.isArray(carIds) ? carIds.slice(0, 20) : [];
  if (!ids.length) fail('no_cars');
  const moving = [], seen = {};
  ids.forEach(function (id) {
    if (seen[id]) return;
    seen[id] = true;
    const car = findOwnedCar(db, id);
    if (!car) fail('owned_car_not_found');
    if (car.ownerType !== garage.ownerType || car.ownerId !== garage.ownerId) fail('garage_not_owned');
    if (String(car.homeGarageId) === String(garage.id)) return;
    if (car.transit && carInTransit(car)) {
      fail('car_in_transit', car.make + ' ' + car.model + ' is already in transit.');
    }
    const from = findOwnedGarage(db, car.homeGarageId);
    if (!from) fail('car_has_no_garage', car.make + ' ' + car.model + ' has no home garage.');
    moving.push({ car: car, from: from });
  });
  if (!moving.length) fail('no_move', 'Those cars are already in that garage.');
  const staying = (db.ownedCars || []).filter(function (c) {
    return c.ownerType === garage.ownerType && c.ownerId === garage.ownerId && String(c.homeGarageId) === String(garage.id);
  }).length;
  if (staying + moving.length > num(garage.size)) fail('garage_full');
  const factor = fleetFactor(moving.length);
  const depart = universeToday(db);
  let total = 0;
  const moves = moving.map(function (m) {
    const q = shippingQuote(db, m.from, garage);
    const cost = Math.round(q.cost * factor);
    total += cost;
    return { car: m.car, q: q, cost: cost, arriveAt: addDays(depart, q.days) };
  });
  if (total > 0) {
    charge(db, garage.ownerType, garage.ownerId, total, 'car_move',
      moving.length + ' car' + (moving.length > 1 ? 's' : '') + ' to ' + garage.city +
      (factor < 1 ? ' · fleet rate ' + Math.round(factor * 100) + '%' : ''));
  }
  moves.forEach(function (m) {
    m.car.homeGarageId = garage.id;
    m.car.transit = {
      fromLabel: m.q.fromLabel, toLabel: m.q.toLabel, departAt: depart, arriveAt: m.arriveAt,
      days: m.q.days, mode: m.q.mode, distanceKm: m.q.distanceKm, cost: m.cost,
      readyAt: new Date(Date.now() + m.q.days * 86400000).toISOString()
    };
  });
  return { moved: moves.length, total: total, factor: factor, arriveAt: moves[0].arriveAt, days: moves[0].q.days };
}

/* Several cars entered in the same race share one transport operation. */
function recomputeRaceFleet(db, ownerType, ownerId, raceId) {
  const entrant = ownerType === 'team' ? 'team' : 'privateer';
  const rows = db.entries.filter(function (e) {
    return e.raceId === raceId && e.status !== 'withdrawn' && e.entrantType === entrant
      && e.entrantId === ownerId && e.transport;
  });
  const factor = fleetFactor(rows.length);
  let delta = 0;
  rows.forEach(function (e) {
    const base = num(e.transport.baseCost || e.transport.cost);
    const next = Math.round(base * factor);
    const change = next - num(e.transport.cost);
    if (!change) return;
    e.transport.cost = next;
    e.transport.fleetFactor = factor;
    e.transport.fleetCars = rows.length;
    e.total = num(e.total) + change;
    delta += change;
  });
  return delta;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function ensureDailyListings(db) {
  let changed = false;
  const locs = db.garageLocations || [];
  (db.carListings || []).forEach(function (listing) {
    if (listing.locationId && listing.city && locs.some(function (l) { return l.id === listing.locationId; })) return;
    if (!locs.length) return;
    const car = (db.cars || []).find(function (c) { return c.id === listing.carId; });
    const loc = pickListingLocation(db, listing, car);
    if (!loc) return;
    listing.locationId = loc.id;
    listing.city = loc.city;
    listing.country = loc.country;
    listing.countryCode = loc.countryCode;
    listing.lat = loc.lat;
    listing.lng = loc.lng;
    listing.continent = loc.region || continentOf(loc.countryCode);
    changed = true;
  });
  const today = new Date().toISOString().slice(0, 10);
  if (db.carListingsDate === today) return changed;
  (db.carListings || []).forEach(function (listing) {
    if (listing.status !== 'available') return;
    if (listing.source === 'resale') return;
    const car = (db.cars || []).find(function (c) { return c.id === listing.carId; });
    if (!car) return;
    if (listing.condition === 'used') {
      const rand = seededRng(hashSeed(today + '|' + listing.id + '|' + car.usedPrice));
      const km = 2000 + Math.floor(rand() * 10000);
      listing.km = km;
      listing.price = Math.round((car.usedPrice * (1 - km / 500000)) / 500) * 500;
      // A used car is only on the market on some days. Same seed as the price
      // so every client sees the same stock for the UTC day.
      listing.published = rand() < 0.85;
    } else {
      listing.km = 50;
      listing.price = car.newPrice;
      listing.published = true;
    }
  });
  db.carListingsDate = today;
  return true;
}

/*
 * Annual running costs: storage insurance, preventive maintenance, fluids,
 * battery care and the safety-equipment reserve. The first year is paid when
 * the car is bought; later years are charged when they fall due. Costs are
 * mandatory, so a wallet can go into the red rather than skipping the charge.
 */
function renewAssetCost(db, row, txType, label) {
  let annual = num(row.runningCostAnnual);
  if (row && row.carId) {
    if (!row.runningCostBaseAnnual) row.runningCostBaseAnnual = num(row.runningCostAnnual);
    const base = num(row.runningCostBaseAnnual);
    const fleet = (db.ownedCars || []).filter(function (c) {
      return c.ownerType === row.ownerType && c.ownerId === row.ownerId && c.carId === row.carId;
    }).length || 1;
    annual = Math.round(base * fleetFactor(fleet));
    row.runningCostAnnual = annual;
  }
  if (!annual || !row.runningCostsPaidUntil) return false;
  const today = universeToday(db);
  let paidUntil = String(row.runningCostsPaidUntil).slice(0, 10);
  let years = 0;
  while (paidUntil <= today && years < 30) {
    paidUntil = addMonths(paidUntil, 12);
    years += 1;
  }
  if (!years) return false;
  row.runningCostsPaidUntil = paidUntil;
  const wallet = walletOf(db, row.ownerType, row.ownerId);
  const key = row.ownerType === 'team' ? 'budget' : 'wallet';
  const amount = annual * years;
  wallet[key] = num(wallet[key]) - amount;
  logTransaction(db, row.ownerType, row.ownerId, txType,
    label + ' · annual running costs (' + years + ' year' + (years > 1 ? 's' : '') + ')',
    -amount, wallet[key]);
  return true;
}

function renewOwnedCosts(db) {
  let changed = false;
  (db.ownedCars || []).forEach(function (car) {
    if (renewAssetCost(db, car, 'car_running_costs', car.make + ' ' + car.model)) changed = true;
  });
  (db.ownedGarages || []).forEach(function (garage) {
    if (garage.ownership === 'rented') return;
    if (renewAssetCost(db, garage, 'garage_running_costs', 'Garage · ' + garage.city)) changed = true;
  });
  return changed;
}

function raceOfEntry(db, entry) {
  return findRace(db, entry.raceId);
}

function previousEntryForCar(db, carId, race) {
  const rows = db.entries
    .filter((e) => e.ownedCarId === carId && e.status !== 'withdrawn')
    .map((e) => ({ e, r: raceOfEntry(db, e) }))
    .filter((x) => x.r && x.r.startDate < race.startDate)
    .sort((a, b) => a.r.startDate.localeCompare(b.r.startDate));
  return rows.length ? rows[rows.length - 1] : null;
}

function computeTransportFrom(db, car, race, prev) {
  const garage = findOwnedGarage(db, car.homeGarageId);
  if (!garage) fail('car_has_no_garage', 'This car has no home garage. Assign it to one first.');

  let from;
  let fromType;
  let fromLabel;
  let gapDays = null;

  if (prev) {
    const gap = daysBetween(prev.r.startDate, race.startDate);
    if (gap < num(db.meta.transport.raceToRaceWindowDays)) {
      from = prev.r;
      fromType = 'circuit';
      fromLabel = prev.r.circuit + ' (' + prev.r.city + ')';
      gapDays = gap;
    }
  }
  if (!from) {
    from = garage;
    fromType = 'garage';
    fromLabel = garage.city + ' (' + garage.country + ')';
  }

  const directKm = haversineKm(from, race);
  const sameContinent = from.continent ? from.continent === race.continent : true;
  const roadKm = Math.round(directKm * num(db.meta.transport.roadFactor));
  const fromCode = String(from.countryCode || '').toUpperCase();
  const toCode = String(race.countryCode || '').toUpperCase();
  const sameCountry = !!fromCode && !!toCode && fromCode === toCode;
  const fromIsland = isIslandCode(db, fromCode);
  const toIsland = isIslandCode(db, toCode);
  let islandMove = !sameCountry && (fromIsland || toIsland);
  let roadLinkedIsland = false;
  if (islandMove) {
    if (fromIsland && !toIsland && isIslandRoadLinked(db, fromCode, race.continent)) {
      islandMove = false;
      roadLinkedIsland = true;
    } else if (toIsland && !fromIsland && isIslandRoadLinked(db, toCode, from.continent)) {
      islandMove = false;
      roadLinkedIsland = true;
    }
  }

  const reportBy = race.arrivalDeadline || race.startDate;
  const rawAvailable = daysBetween(db.meta.currentDate, reportBy);
  const availableDays = fromType === 'circuit'
    ? Math.max(0, daysBetween(from.endDate || from.startDate, reportBy))
    : (rawAvailable < 0 ? 7 : rawAvailable);
  const speeds = db.meta.transport.speeds || {};
  const roadDays = Math.max(1, Math.ceil(roadKm / num(speeds.roadKmPerDay || 750)) + num(speeds.roadBaseDays == null ? 1 : speeds.roadBaseDays));
  const seaDays = num(speeds.seaBaseDays == null ? 10 : speeds.seaBaseDays) + Math.ceil(directKm / num(speeds.seaKmPerDay || 700));
  const airDays = directKm > 8000 ? num(speeds.airLongDays || 4) : num(speeds.airBaseDays || 2);
  const roadPossible = !islandMove && sameContinent;
  if (airDays > availableDays) {
    fail('transport_infeasible', 'The car cannot reach ' + race.name + ' in time. Report by ' + reportBy +
      '; even air freight needs ' + airDays + ' days and only ' + availableDays + ' are available.');
  }

  let mode = 'air';
  if (roadPossible && roadDays <= availableDays) mode = 'road';
  else if (seaDays <= availableDays) mode = 'sea';

  const cfg = db.meta.transport[mode];
  const distanceKm = mode === 'road' ? roadKm : Math.round(directKm);
  const handlingFee = islandMove && mode !== 'road' ? num(db.meta.transport.islandHandling) : 0;
  const cost = Math.round(num(cfg.fixed) + distanceKm * num(cfg.perKm) + handlingFee);
  const travelDays = mode === 'road' ? roadDays : (mode === 'sea' ? seaDays : airDays);

  return {
    fromType,
    fromLabel,
    fromLat: from.lat,
    fromLng: from.lng,
    toLabel: race.circuit + ' (' + race.city + ')',
    reportBy: reportBy,
    distanceKm,
    mode,
    island: islandMove,
    roadLinkedIsland,
    handlingFee,
    availableDays,
    roadDays,
    seaDays,
    airDays,
    travelDays,
    cost,
    baseCost: cost,
    gapDays,
    raceToRace: fromType === 'circuit'
  };
}

function computeTransport(db, car, race) {
  return computeTransportFrom(db, car, race, previousEntryForCar(db, car.id, race));
}

function seasonEntryFor(db, carId, season) {
  return (db.seasonEntries || []).find(function (e) {
    return e.ownedCarId === carId && String(e.season) === String(season) && e.status !== 'withdrawn';
  });
}

function garageSizeName(db, size) {
  const s = db.meta.garageSizes && db.meta.garageSizes[String(size)];
  return (s && s.name) ? s.name : size + '-car';
}

function hqJuniorSlots(db) {
  const s = db.meta.garageSizes && db.meta.garageSizes['8'];
  return s ? num(s.juniorSlots) : 0;
}

function teamHasHq(db, teamId) {
  return db.ownedGarages.some(function (g) {
    return g.ownerType === 'team' && g.ownerId === teamId && Number(g.size) === 8;
  });
}

function normalizeSeriesList(value) {
  const list = (Array.isArray(value) ? value : (value ? String(value).split(/[+,]/) : []))
    .map(function (x) { return String(x || '').trim().toUpperCase(); })
    .filter(function (x, i, a) { return (x === 'GT3' || x === 'TCR') && a.indexOf(x) === i; });
  return list.length ? list : ['GT3'];
}

function teamSeriesFor(db, team, season) {
  const key = String(season || (db.meta && db.meta.season) || '2024');
  const mapped = team && team.seriesBySeason && team.seriesBySeason[key];
  if (Array.isArray(mapped) && mapped.length) return normalizeSeriesList(mapped);
  return normalizeSeriesList(team && team.series);
}

function ensureDriverDiscounts(driver) {
  if (!driver.discounts || typeof driver.discounts !== 'object') {
    const legacy = !!driver.firstPurchaseDiscount;
    driver.discounts = {
      garage: { enabled: legacy, used: legacy ? !!driver.discountUsedGarage : false },
      GT3: { enabled: legacy, used: legacy ? !!driver.discountUsedCar : false },
      TCR: { enabled: false, used: false }
    };
  }
  ['garage', 'GT3', 'TCR'].forEach(function (k) {
    if (!driver.discounts[k]) driver.discounts[k] = { enabled: false, used: false };
  });
  return driver.discounts;
}

function useDriverDiscount(driver, kind) {
  const d = ensureDriverDiscounts(driver);
  const slot = d[kind];
  if (!slot || !slot.enabled || slot.used) return false;
  slot.used = true;
  if (kind === 'garage') driver.discountUsedGarage = true;
  else driver.discountUsedCar = true;
  return true;
}

function teamMemberIds(team) {
  return (team.driverIds || []).concat(team.juniorIds || []);
}

function driverKey(driver) {
  return driver && driver.driverId != null ? String(driver.driverId) : (driver ? String(driver.id) : '');
}

/* Legacy fallback for states that have not been enriched with main-DB data. */
function driverNeedsPermission(driver) {
  if (!driver || driver.gt3Role === 'tp') return false;
  var series = String(driver.baseSeries || '').toUpperCase();
  if (series !== 'F1' && series !== 'XGT') return false;
  const team = String(driver.team || '').trim();
  return !!team && !/^(privateer|none|no team|free agent)$/i.test(team);
}

/*
 * GT3 permission policy set by a TP in a higher-ranked series:
 *   no   - cannot race GT3
 *   ask  - must request approval for each round
 *   auto - free to race when their own series has no clash
 *   full - free to race even on a clash (their team may need a reserve)
 * Returns null when the driver is not controlled by a higher series.
 */
function driverPolicy(db, driver) {
  if (!driver || driver.gt3Role === 'tp') return null;
  var key = driverKey(driver);
  var policy = (db.gt3Permissions || {})[key];
  if (policy === 'no' || policy === 'ask' || policy === 'auto' || policy === 'full') return policy;
  if ((db.gt3Controlled || {})[key]) return 'ask';
  return driverNeedsPermission(driver) ? 'ask' : null;
}

function mainSeriesConflict(db, driver, race) {
  var key = driverKey(driver);
  var seriesList = (db.gt3DriverSeries || {})[key] || [String(driver.baseSeries || '').toUpperCase()];
  var start = String(race.startDate || '').slice(0, 10);
  var end = String(race.endDate || race.startDate || '').slice(0, 10);
  var map = db.mainRaces || {};
  return seriesList.some(function (series) {
    return (map[series] || []).some(function (r) { return r.date >= start && r.date <= end; });
  });
}

function permissionTeamFor(db, driver) {
  var key = driverKey(driver);
  return (db.gt3PermissionTeams || {})[key] || driver.team || '';
}

function permissionFor(db, driverId, raceId) {
  return (db.permissionRequests || []).find(function (r) {
    return r.driverId === driverId && r.raceId === raceId && r.status === 'approved';
  });
}

function travelDays(db, a, b) {
  const km = haversineKm(a, b);
  const fromCode = String(a.countryCode || '').toUpperCase();
  const toCode = String(b.countryCode || '').toUpperCase();
  const sameCountry = !!fromCode && !!toCode && fromCode === toCode;
  const fromIsland = isIslandCode(db, fromCode);
  const toIsland = isIslandCode(db, toCode);
  let islandMove = !sameCountry && (fromIsland || toIsland);
  if (islandMove) {
    if (fromIsland && !toIsland && isIslandRoadLinked(db, fromCode, b.continent)) islandMove = false;
    else if (toIsland && !fromIsland && isIslandRoadLinked(db, toCode, a.continent)) islandMove = false;
  }
  const same = a.continent && b.continent ? a.continent === b.continent : true;
  let days;
  if (islandMove || !same) days = km > 8000 ? 3 : (km > 3000 ? 2 : 1);
  else days = Math.max(1, Math.ceil((km * 1.22) / 900));
  return days + 1; // add a prep/recovery buffer
}

function isIslandCode(db, code) {
  return (db.meta.islandCountryCodes || []).indexOf(String(code || '').toUpperCase()) !== -1;
}

function isIslandRoadLinked(db, code, continent) {
  const links = db.meta.roadLinkedIslands || {};
  const arr = links[String(code || '').toUpperCase()] || [];
  return arr.indexOf(String(continent || '')) !== -1;
}

function f2TravelCheck(db, driver, race) {
  if (!driver || String(driver.baseSeries || '').toUpperCase() !== 'F2') return { ok: true, reasons: [] };
  const races = (db.f2Races || []).slice().sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });
  const clash = races.find(function (r) { return r.startDate >= race.startDate && r.startDate <= (race.endDate || race.startDate); });
  if (clash) return { ok: false, reasons: ['This GT round overlaps F2 ' + clash.name + ' in ' + clash.city + '.'] };
  let prev = null, next = null;
  for (const r of races) {
    if (r.startDate < race.startDate) prev = r;
    else if (r.startDate > race.startDate) { next = r; break; }
  }
  const reasons = [];
  const reportBy = race.arrivalDeadline || race.startDate;
  if (prev) {
    const gap = daysBetween(prev.startDate, reportBy);
    const need = travelDays(db, prev, race);
    if (gap < need) reasons.push('Only ' + gap + ' days after F2 ' + prev.name + ' in ' + prev.city + ' (needs ' + need + ' days to report by ' + reportBy + ').');
  }
  if (next) {
    const gap = daysBetween(race.endDate || race.startDate, next.startDate);
    const need = travelDays(db, race, next);
    if (gap < need) reasons.push('Only ' + gap + ' days before F2 ' + next.name + ' in ' + next.city + ' (needs ' + need + ' days).');
  }
  return { ok: reasons.length === 0, reasons: reasons, previous: prev, next: next };
}

function gt3ContractCovers(db, teamId, driverId, race) {
  return (db.gt3Contracts || []).some(function (c) {
    if (c.teamId !== teamId || c.driverId !== driverId || c.status !== 'active') return false;
    if (c.type === 'season') return String(c.season) === String(db.meta.season);
    if (c.type === 'race') return c.raceId === race.id;
    return false;
  });
}


/* ── Actions ─────────────────────────────────────────────────────────────── */
const actions = {
  ensureIdentity(db, p) {
    const kind = p.kind === 'tp' ? 'tp' : 'driver';
    const name = String(p.name || '').trim() || (kind === 'tp' ? 'Team Principal' : 'GT Driver');
    const norm = normName(name);
    let driver = db.drivers.find(function (d) { return normName(d.name) === norm; });
    if (!driver) {
      driver = {
        id: uniqueDriverId(db, name),
        driverId: null,
        name: name,
        nation: '',
        team: 'Privateer',
        baseSeries: 'GT3',
        gt3Eligible: true,
        gt3Role: kind,
        wallet: kind === 'tp' ? 25000000 : 2000000
      };
      db.drivers.push(driver);
    } else if (kind === 'tp') {
      // A real team principal also races in GT3. Promote the same person to a
      // TP-capable identity and give the test wallet the larger starting balance.
      driver.gt3Role = 'tp';
      driver.wallet = Math.max(num(driver.wallet), 25000000);
    }
    if (kind === 'tp' && Array.isArray(p.teams)) {
      driver.tpTeams = Array.from(new Set(p.teams.map(function (t) { return String(t).trim(); }).filter(Boolean)));
    }
    return { identityId: driver.id, identity: driver };
  },

  setTeamSeries(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can choose the team series.');
    const season = String(p.season || (db.meta && db.meta.season) || '2024');
    const requested = normalizeSeriesList(p.series);
    if (!Array.isArray(p.series) && !p.series) fail('bad_series', 'Choose GT3, TCR or both.');
    team.seriesBySeason = team.seriesBySeason || {};
    team.seriesBySeason[season] = requested;
    if (season === String((db.meta && db.meta.season) || '2024')) team.series = requested.join('+');
    return { team: team, series: requested, season: season };
  },

  createTeam(db, p) {
    const who = identity(db, p.identityId);
    const name = String(p.name || '').trim();
    if (name.length < 2 || name.length > 48) fail('bad_team_name', 'Team name must be 2–48 characters.');
    if (db.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) fail('team_name_taken', 'That team name is already in use.');
    const deposit = Math.round(num(p.deposit));
    if (deposit < 0) fail('bad_deposit');
    const signupFee = num(db.meta.teamSignupFee);
    if (balanceOf(db, who.kind, who.id) < signupFee + deposit) fail('insufficient_funds', 'The team signup fee is ' + '€' + Math.round(signupFee).toLocaleString('en-GB') + ' plus the deposit.');
    charge(db, who.kind, who.id, signupFee, 'team_signup', 'GT Racing team signup · ' + name);
    if (deposit > 0) charge(db, who.kind, who.id, deposit, 'team_deposit', 'Created ' + name);
    const seasonKey = String((db.meta && db.meta.season) || '2024');
    const requestedSeries = normalizeSeriesList(p.series);
    const team = {
      id: nextId(db, 'team', 'team'),
      name,
      series: requestedSeries.join('+'),
      seriesBySeason: (function () { const m = {}; m[seasonKey] = requestedSeries; return m; })(),
      ownerType: who.kind,
      ownerId: who.id,
      ownerName: who.name,
      colorPrimary: p.colorPrimary || '#dc2626',
      colorSecondary: p.colorSecondary || '#f59e0b',
      budget: deposit,
      signupFee: signupFee,
      driverIds: [],
      juniorIds: [],
      createdAt: universeNow(db)
    };
    db.teams.push(team);
    return { team };
  },

  renameTeam(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can rename the team.');
    const name = String(p.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 48) fail('bad_team_name', 'Team name must be 2–48 characters.');
    if (name.toLowerCase() === String(team.name).toLowerCase()) fail('same_team_name', 'That is already the team name.');
    if (db.teams.some(function (t) { return t.id !== team.id && String(t.name).toLowerCase() === name.toLowerCase(); })) {
      fail('team_name_taken', 'That team name is already in use.');
    }
    const when = p.when === 'next' ? 'next' : 'now';
    const fees = (db.meta && db.meta.teamRenameFees) || { now: 180000, next: 50000 };
    const fee = Math.round(num(when === 'next' ? fees.next : fees.now));
    if (fee > 0) {
      charge(db, 'team', team.id, fee, 'team_rename',
        (when === 'next' ? 'Reserved next-season name · ' : 'Renamed · ') + team.name + ' → ' + name);
    }
    if (when === 'next') {
      team.pendingName = name;
      team.pendingSeason = num(db.meta.season) + 1;
      return { team, when, fee };
    }
    const previousName = team.name;
    renameTeamNow(db, team, name);
    team.pendingName = null;
    team.pendingSeason = null;
    team.renamedAt = universeNow(db);
    return { team, when, fee, previousName };
  },

  sellTeam(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can sell the team.');
    if (teamAuctionLive(team)) fail('already_for_sale', 'This team is already for sale.');
    const startingBid = Math.max(1000, Math.round(num(p.startingBid)));
    if (!(startingBid > 0)) fail('bad_starting_bid', 'Set a starting price of at least €1,000.');
    const days = Math.max(1, Math.min(30, num((db.meta && db.meta.teamSaleDays) || 3)));
    team.auction = {
      status: 'live',
      listedAt: now(),
      endsAt: new Date(Date.now() + days * 86400000).toISOString(),
      days: days,
      startingBid: startingBid,
      highestBid: 0,
      highestBidderId: null,
      highestBidderName: null,
      bids: []
    };
    return { team, auction: team.auction };
  },

  bidTeam(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const a = team.auction;
    if (!a || a.status !== 'live') fail('not_for_sale', 'This team is not for sale.');
    if (Date.parse(a.endsAt) <= Date.now()) fail('auction_ended', 'The auction has ended.');
    const who = identity(db, p.identityId);
    if (who.id === team.ownerId) fail('owner_cannot_bid', 'You cannot bid on your own team.');
    const amount = Math.round(num(p.amount));
    const minimum = a.highestBid > 0
      ? a.highestBid + Math.max(1000, Math.round(a.highestBid * 0.02))
      : a.startingBid;
    if (amount < minimum) fail('bid_too_low', 'The minimum bid is €' + Math.round(minimum).toLocaleString('en-GB') + '.');
    if (balanceOf(db, 'driver', who.id) < amount) fail('insufficient_funds', 'Not enough money for that bid.');
    if (a.highestBidderId) {
      credit(db, 'driver', a.highestBidderId, num(a.highestBid), 'team_bid_refund', 'Outbid on ' + team.name);
    }
    charge(db, 'driver', who.id, amount, 'team_bid', 'Bid on ' + team.name);
    a.highestBid = amount;
    a.highestBidderId = who.id;
    a.highestBidderName = who.name;
    a.bids = (a.bids || []).slice(-9).concat([{ at: now(), amount: amount, driverId: who.id, driverName: who.name }]);
    return { team, auction: a, minimumNext: amount + Math.max(1000, Math.round(amount * 0.02)) };
  },

  cancelTeamSale(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can cancel the sale.');
    const a = team.auction;
    if (!a || a.status !== 'live') fail('not_for_sale', 'This team is not for sale.');
    if (a.highestBidderId) fail('auction_has_bids', 'You cannot cancel once there is a bid.');
    a.status = 'cancelled';
    a.settledAt = now();
    return { team };
  },

  setTeamLogo(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can change the logo.');
    let logo = p.logo == null || p.logo === '' ? null : String(p.logo).trim();
    if (logo) {
      // Images live in the repository. The database only stores the path.
      if (logo.length > 180 || logo.includes('..')
        || !/^logos\/teams\/[\w ./-]+\.(png|jpe?g|webp|gif|svg)$/i.test(logo)) {
        fail('bad_logo', 'Use a repository path under logos/teams/ (for example logos/teams/MyTeam.png). Uploaded image data is not stored in the database.');
      }
    }
    team.logo = logo;
    return { team };
  },

  depositTeam(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can deposit into the team.');
    const amount = Math.round(num(p.amount));
    if (amount <= 0) fail('bad_amount');
    charge(db, who.kind, who.id, amount, 'team_deposit', 'Deposit to ' + team.name);
    team.budget = num(team.budget) + amount;
    return { team };
  },

  setTeamSalary(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can set their own salary.');
    const annual = Math.max(0, Math.round(num(p.annual)));
    const cap = salaryCap(db, team);
    if (annual > cap) {
      fail('salary_cap', 'Salary cannot exceed 15% of the team\'s annual racing income (' + fmtMoney(cap) + ').');
    }
    team.salaryAnnual = annual;
    team.salaryMonthly = annual > 0 ? Math.round(annual / 12) : 0;
    if (annual > 0 && !team.salaryPaidThrough) team.salaryPaidThrough = universeToday(db);
    return { team, cap: cap };
  },

  withdrawTeam() {
    fail('withdraw_not_allowed', 'Team money cannot be moved back into a personal wallet. Set a salary instead.');
  },

  addTeamDriver(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    const existing = db.teams.find((t) => t.id !== team.id && teamMemberIds(t).includes(driver.id));
    if (existing) fail('driver_already_signed', driver.name + ' is already with ' + existing.name + '.');
    if ((team.juniorIds || []).includes(driver.id)) fail('driver_is_junior', driver.name + ' is in the junior squad. Promote them first.');
    if (!team.driverIds.includes(driver.id)) team.driverIds.push(driver.id);
    return { team };
  },

  removeTeamDriver(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const active = db.entries.some((e) => e.entrantType === 'team' && e.entrantId === team.id && e.driverId === p.driverId && e.status !== 'withdrawn');
    if (active) fail('driver_has_entries', 'Withdraw the driver\'s race entries first.');
    team.driverIds = team.driverIds.filter((id) => id !== p.driverId);
    (db.ownedCars || []).forEach(function (c) {
      if (c.ownerType === 'team' && c.ownerId === team.id && c.driverId === p.driverId) c.driverId = null;
    });
    return { team };
  },

  addTeamJunior(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    if (!teamHasHq(db, team.id)) fail('hq_required', 'An 8-car Team HQ is required before the team can sign juniors.');
    const slots = hqJuniorSlots(db);
    if ((team.juniorIds || []).length >= slots) fail('junior_slots_full', 'The junior squad is full (' + slots + ' slots).');
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    const existing = db.teams.find((t) => teamMemberIds(t).includes(driver.id));
    if (existing) fail('driver_already_signed', driver.name + ' is already with ' + existing.name + '.');
    team.juniorIds = team.juniorIds || [];
    team.juniorIds.push(driver.id);
    return { team };
  },

  removeTeamJunior(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    team.juniorIds = (team.juniorIds || []).filter((id) => id !== p.driverId);
    return { team };
  },

  promoteJunior(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    if (!(team.juniorIds || []).includes(p.driverId)) fail('not_a_junior');
    team.juniorIds = team.juniorIds.filter((id) => id !== p.driverId);
    if (!team.driverIds.includes(p.driverId)) team.driverIds.push(p.driverId);
    return { team };
  },

  setDriverDiscount(db, p) {
    if (p.admin !== true) fail('admin_only', 'Only an admin can set driver discounts.');
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    const kind = ['garage', 'GT3', 'TCR'].indexOf(String(p.kind)) !== -1 ? String(p.kind) : 'GT3';
    const discounts = ensureDriverDiscounts(driver);
    const enabled = p.enabled === true;
    discounts[kind] = { enabled: enabled, used: false };
    driver.firstPurchaseDiscount = !!(discounts.garage.enabled || discounts.GT3.enabled || discounts.TCR.enabled);
    return { driver: driver, kind: kind, enabled: enabled };
  },

  buyGarage(db, p) {
    const ownerType = p.ownerType;
    if (ownerType !== 'team' && ownerType !== 'driver') fail('bad_owner_type');
    const ownerId = p.ownerId;
    walletOf(db, ownerType, ownerId);
    const loc = findLocation(db, p.locationId);
    if (!loc) fail('location_not_found');
    const size = Number(p.size);
    if (![1, 2, 3, 4, 8].includes(size)) fail('bad_garage_size');
    const mode = p.mode === 'rent' ? 'rent' : 'buy';
    const months = mode === 'rent' ? Math.max(1, Math.min(24, Math.round(num(p.months) || 6))) : null;
    const monthlyRent = mode === 'rent' ? num((loc.rents || {})[String(size)]) : null;
    let price = mode === 'rent' ? monthlyRent * months : num(loc.units[String(size)]);
    if (!price) fail('garage_not_available');
    let discountApplied = null;
    if (ownerType === 'driver') {
      const buyer = findDriver(db, ownerId);
      if (buyer && useDriverDiscount(buyer, 'garage')) {
        price = Math.round(price * 0.5);
        discountApplied = 'first_garage_50';
      }
    }
    charge(db, ownerType, ownerId, price,
      mode === 'rent' ? 'garage_rent' : 'garage_purchase',
      (mode === 'rent' ? 'Rented ' : 'Bought ') + size + '-car garage · ' + loc.city + (mode === 'rent' ? ' · ' + months + ' months' : ''));
    let garageRunningCosts = null;
    let garageRunningAnnual = 0;
    if (mode === 'buy') {
      garageRunningCosts = garageRunningCostsFor(db, num(loc.units[String(size)]));
      garageRunningAnnual = garageRunningCosts.total;
      if (garageRunningAnnual > 0) {
        charge(db, ownerType, ownerId, garageRunningAnnual, 'garage_running_costs',
          'Garage · ' + loc.city + ' · first year of insurance, maintenance, utilities and compliance');
      }
    }
    const garage = {
      id: nextId(db, 'garage', 'garage'),
      locationId: loc.id,
      countryCode: loc.countryCode,
      country: loc.country,
      city: loc.city,
      lat: loc.lat,
      lng: loc.lng,
      continent: loc.region === 'Europe' ? 'Europe' : (loc.region || ''),
      size,
      name: garageSizeName(db, size),
      ownership: mode === 'rent' ? 'rented' : 'owned',
      unitPrice: num(loc.units[String(size)]),
      rentMonthly: monthlyRent,
      rentMonths: months,
      rentPaidUntil: mode === 'rent' ? addMonths(db.meta.currentDate, months) : null,
      price,
      discountApplied,
      ownerType,
      ownerId,
      ownerName: labelOfOwner(db, ownerType, ownerId),
      purchasedAt: universeNow(db),
      runningCosts: garageRunningCosts,
      runningCostAnnual: garageRunningAnnual,
      runningCostsPaidUntil: garageRunningAnnual > 0 ? addMonths(universeNow(db).slice(0, 10), 12) : null
    };
    // Store the continent used by transport. The location list has a region
    // field; for transport we only need the broad continent.
    garage.continent = continentOf(loc.countryCode);
    db.ownedGarages.push(garage);
    return { garage };
  },

  buyCar(db, p) {
    const ownerType = p.ownerType;
    if (ownerType !== 'team' && ownerType !== 'driver') fail('bad_owner_type');
    const ownerId = p.ownerId;
    walletOf(db, ownerType, ownerId);
    /*
     * Temporarily restrict GT car sales to free agents so the grid fills with
     * unattached drivers first. F1, F2 and XGT drivers can buy once released.
     */
    let requestedType = 'GT3';
    if (p.listingId) {
      const l0 = (db.carListings || []).find(function (l) { return l.id === p.listingId; });
      const m0 = l0 && findCar(db, l0.carId);
      if (m0) requestedType = String(m0.type || m0.class || 'GT3').toUpperCase();
    } else if (p.carId) {
      const m0 = findCar(db, p.carId);
      if (m0) requestedType = String(m0.type || m0.class || 'GT3').toUpperCase();
    }
    /*
     * GT3 sales remain privateer-only for now. TCR cars are open to everyone:
     * privateers, teams and drivers from any series.
     */
    if (requestedType !== 'TCR') {
      if (ownerType === 'driver') {
        const privateerCars = (db.ownedCars || []).filter(function (c) {
          if (c.ownerType !== 'driver' || c.ownerId !== ownerId) return false;
          const model = findCar(db, c.carId) || {};
          return String(model.type || model.class || 'GT3').toUpperCase() === 'GT3';
        }).length;
        if (privateerCars >= 2) {
          fail('privateer_car_limit', 'A privateer can own at most 2 GT3 cars. Move one to a team or sell one first.');
        }
      }
      if (ownerType === 'team') {
        fail('gt_car_buyers_restricted', 'GT3 car sales are currently open to privateers only. Team GT3 cars open once sales are released.');
      }
      const buyer = findDriver(db, p.identityId);
      if (buyer) {
        const buyerSeries = String(buyer.baseSeries || '').toUpperCase();
        if (buyerSeries === 'F1' || buyerSeries === 'F2' || buyerSeries === 'XGT') {
          fail('gt_car_buyers_restricted', 'GT3 car sales are currently open to privateers only. F1, F2 and XGT drivers can buy once they are released.');
        }
      }
    }

    let car;
    let condition;
    let km;
    let price;
    let basePrice;
    let listing = null;

    if (p.listingId) {
      listing = (db.carListings || []).find(function (l) { return l.id === p.listingId; });
      if (!listing) fail('listing_not_found', 'That car listing does not exist.');
      if (listing.status !== 'available') fail('listing_sold', 'That car has already been sold.');
      if (listing.condition === 'used' && listing.source !== 'resale' && listing.published === false) {
        fail('listing_unavailable', 'That used car is not on the market right now.');
      }
      car = findCar(db, listing.carId);
      if (!car) fail('car_not_found');
      condition = listing.condition === 'used' ? 'used' : 'new';
      km = num(listing.km);
      price = num(listing.price);
      basePrice = condition === 'used' ? num(car.usedPrice) : num(car.newPrice);
    } else {
      car = findCar(db, p.carId);
      if (!car) fail('car_not_found');
      condition = p.condition === 'used' ? 'used' : 'new';
      km = 50;
      price = num(car.newPrice);
      basePrice = num(car.newPrice);
      if (condition === 'used') {
        basePrice = num(car.usedPrice);
        km = 2000 + Math.floor(Math.random() * 10000);
        price = Math.round((basePrice * (1 - km / 500000)) / 500) * 500;
      }
    }

    const capacity = garageCapacity(db, ownerType, ownerId);
    const owned = ownedCarCount(db, ownerType, ownerId);
    if (owned >= capacity) fail('no_garage_capacity', 'No free garage space. Buy a bigger garage first (' + owned + '/' + capacity + ' slots used).');

    let garage;
    if (p.garageId) {
      garage = findOwnedGarage(db, p.garageId);
      if (!garage || garage.ownerType !== ownerType || garage.ownerId !== ownerId) fail('garage_not_owned');
      if (garageFreeSlots(db, garage.id) < 1) fail('garage_full');
    } else {
      garage = pickGarageForCar(db, ownerType, ownerId);
      if (!garage) fail('no_garage_capacity');
    }

    let shipping = null;
    if (listing) {
      const seller = listingSeller(db, listing);
      if (seller) shipping = shippingQuote(db, seller, garage);
    }

    let discountApplied = null;
    if (ownerType === 'driver') {
      const buyer = findDriver(db, ownerId);
      if (buyer && useDriverDiscount(buyer, requestedType === 'TCR' ? 'TCR' : 'GT3')) {
        price = Math.round(price * 0.5);
        discountApplied = (requestedType === 'TCR' ? 'first_tcr_50' : 'first_gt3_50');
      }
    }

    charge(db, ownerType, ownerId, price, 'car_purchase', condition + ' ' + car.make + ' ' + car.model + ' · ' + km + ' km');
    if (shipping && shipping.cost > 0) {
      charge(db, ownerType, ownerId, shipping.cost, 'car_shipping',
        'Shipping ' + car.make + ' ' + car.model + ' · ' + shipping.fromLabel + ' \u2192 ' + garage.city);
    }
    let runningCosts = car.runningCosts || null;
    let runningCostBaseAnnual = runningCosts ? num(runningCosts.total) : 0;
    if (String(car.type || car.class || '').toUpperCase() === 'TCR') {
      const insurance = Math.round(num(car.newPrice) * 0.01);
      runningCostBaseAnnual = 1000 + insurance;
      runningCosts = {
        items: [
          { key: 'preventiveMaintenance', label: 'Preventive maintenance', value: 400 },
          { key: 'fluidsAndLubricants', label: 'Fluids and lubricants', value: 200 },
          { key: 'batteryMaintenance', label: 'Battery maintenance', value: 100 },
          { key: 'safetyEquipmentReserve', label: 'Safety equipment renewal reserve', value: 300 },
          { key: 'storageInsurance', label: 'Insurance (1% of car value)', value: insurance }
        ],
        total: runningCostBaseAnnual
      };
    }
    const sameModel = (db.ownedCars || []).filter(function (c) {
      return c.ownerType === ownerType && c.ownerId === ownerId && c.carId === car.id;
    }).length;
    const runningCostAnnual = runningCostBaseAnnual > 0
      ? Math.round(runningCostBaseAnnual * fleetFactor(sameModel + 1))
      : 0;
    if (runningCostAnnual > 0) {
      charge(
        db,
        ownerType,
        ownerId,
        runningCostAnnual,
        'car_running_costs',
        car.make + ' ' + car.model + ' · first year of storage, insurance, maintenance and consumables'
      );
    }
    const rowId = nextId(db, 'car', 'ownedcar');
    const row = {
      id: rowId,
      carId: car.id,
      make: car.make,
      model: car.model,
      image: listing ? listing.image : car.image,
      listingId: listing ? listing.id : null,
      condition,
      price,
      basePrice,
      km,
      discountApplied,
      ownerType,
      ownerId,
      ownerName: labelOfOwner(db, ownerType, ownerId),
      homeGarageId: garage.id,
      purchasedAt: universeNow(db),
      runningCosts: runningCosts,
      runningCostBaseAnnual: runningCostBaseAnnual,
      runningCostAnnual: runningCostAnnual,
      shippingCost: shipping ? shipping.cost : 0,
      transit: shipping ? {
        fromLabel: shipping.fromLabel, toLabel: shipping.toLabel,
        departAt: universeToday(db), arriveAt: addDays(universeToday(db), shipping.days),
        days: shipping.days, mode: shipping.mode, distanceKm: shipping.distanceKm, cost: shipping.cost,
        readyAt: new Date(Date.now() + shipping.days * 86400000).toISOString()
      } : null,
      runningCostsPaidUntil: runningCostAnnual > 0 ? addMonths(universeNow(db).slice(0, 10), 12) : null
    };
    if (listing) {
      listing.status = 'sold';
      listing.soldAt = universeNow(db);
      listing.soldToType = ownerType;
      listing.soldToId = ownerId;
      listing.soldToName = labelOfOwner(db, ownerType, ownerId);
      listing.ownedCarId = rowId;
    }
    db.ownedCars.push(row);
    return { ownedCar: row, shipping: shipping };
  },

  moveCars(db, p) {
    return moveCarsToGarage(db, p.carIds, p.garageId);
  },

  assignCarGarage(db, p) {
    return moveCarsToGarage(db, [p.ownedCarId], p.garageId);
  },

  setCarDriver(db, p) {
    const car = findOwnedCar(db, p.ownedCarId);
    if (!car) fail('owned_car_not_found');
    if (car.ownerType !== 'team') fail('not_team_car', 'Only a team car has a team driver seat.');
    const team = findTeam(db, car.ownerId);
    if (!team) fail('team_not_found');
    const who = identity(db, p.identityId);
    if (team.ownerId !== who.id) fail('not_team_owner', 'Only the team owner can assign drivers.');
    const driverId = p.driverId == null || p.driverId === '' ? null : String(p.driverId);
    if (driverId) {
      const eligible = (team.driverIds || []).slice();
      if (findDriver(db, team.ownerId) && eligible.indexOf(team.ownerId) === -1) eligible.push(team.ownerId);
      if (eligible.indexOf(driverId) === -1) fail('driver_not_hired', 'That driver is not hired by this team.');
      const other = (db.ownedCars || []).find(function (c) {
        return c.id !== car.id && c.ownerType === 'team' && c.ownerId === team.id && c.driverId === driverId;
      });
      if (other) fail('driver_already_assigned', 'That driver is already assigned to another car.');
    }
    car.driverId = driverId;
    return { ownedCar: car };
  },

  sellCar(db, p) {
    const car = findOwnedCar(db, p.ownedCarId);
    if (!car) fail('owned_car_not_found');
    if (car.ownerType === 'team') {
      const team = findTeam(db, car.ownerId);
      if (teamAuctionLive(team)) fail('team_for_sale', 'This team is for sale; its assets are locked.');
    }
    if (db.entries.some(function (e) { return e.ownedCarId === car.id && e.status !== 'withdrawn'; })) {
      fail('car_has_entries', 'Withdraw the car\'s race entries before selling it.');
    }
    if (car.listingId) {
      const listing = (db.carListings || []).find(function (l) { return l.id === car.listingId; });
      const model = findCar(db, car.carId);
      if (listing && model) {
        const km = Math.max(num(car.km), 50);
        const condition = km <= 100 ? (car.condition || 'new') : 'used';
        const price = condition === 'new'
          ? num(model.newPrice)
          : Math.round((num(model.usedPrice) * (1 - Math.min(km, 15000) / 500000)) / 500) * 500;
        listing.status = 'available';
        listing.condition = condition;
        listing.km = km;
        listing.price = price;
        listing.source = 'resale';
        const home = findOwnedGarage(db, car.homeGarageId);
        if (home) {
          listing.locationId = home.locationId;
          listing.city = home.city;
          listing.country = home.country;
          listing.countryCode = home.countryCode;
          listing.lat = home.lat;
          listing.lng = home.lng;
          listing.continent = home.continent || continentOf(home.countryCode);
        }
        listing.soldAt = null;
        listing.soldToType = null;
        listing.soldToId = null;
        listing.soldToName = null;
        listing.ownedCarId = null;
      }
    }
    const price = Math.round(num(car.price) * 0.4);
    credit(db, car.ownerType, car.ownerId, price, 'car_sale',
      'Sold ' + car.condition + ' ' + car.make + ' ' + car.model + ' · ' + (car.km || 0) + ' km');
    db.ownedCars = db.ownedCars.filter(function (c) { return c.id !== car.id; });
    db.seasonEntries = (db.seasonEntries || []).filter(function (se) { return se.ownedCarId !== car.id; });
    return { soldCar: car, price: price };
  },

  moveCarToTeam(db, p) {
    const car = findOwnedCar(db, p.ownedCarId);
    if (!car) fail('owned_car_not_found');
    if (car.ownerType !== 'driver') fail('not_personal_car', 'Only a personal car can be moved to a team.');
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    if (team.ownerId !== car.ownerId) fail('not_team_owner', 'Only the owner of the GT team can move a car into it.');

    let targetGarage = (db.ownedGarages || []).find(function (g) {
      return g.ownerType === 'team' && g.ownerId === team.id && garageFreeSlots(db, g.id) > 0;
    });
    let garageTransfer = false;
    let garageFee = 0;
    const currentGarage = findOwnedGarage(db, car.homeGarageId);

    if (!targetGarage) {
      // The team has no free slot. The car can only move if its current garage
      // comes with it — that is the "do both" case.
      if (!currentGarage || currentGarage.ownerType !== 'driver' || currentGarage.ownerId !== car.ownerId) {
        fail('no_team_garage', 'The team needs a free garage slot for this car. Buy a team garage first.');
      }
      if (garageOccupancy(db, currentGarage.id) > 1) {
        fail('garage_has_other_cars', 'This garage holds other cars. Move or sell them first, or buy a team garage with space.');
      }
      if (currentGarage.ownership === 'rented') {
        fail('rented_garage', 'The team has no free slot and a rented personal garage cannot be moved. Get a team garage with space first.');
      }
      targetGarage = currentGarage;
      garageTransfer = true;
      garageFee = Math.round(num(currentGarage.price) * 0.2);
    }

    const carFee = Math.round(num(car.price) * 0.2);
    const total = carFee + garageFee;
    if (balanceOf(db, 'driver', car.ownerId) < total) {
      fail('insufficient_funds', 'Not enough money for the transfer. Need €' + Math.round(total).toLocaleString('en-GB') + '.');
    }

    charge(db, 'driver', car.ownerId, carFee, 'car_transfer',
      'Moved ' + car.make + ' ' + car.model + ' to ' + team.name);
    if (garageTransfer) {
      charge(db, 'driver', car.ownerId, garageFee, 'garage_transfer',
        'Moved ' + (currentGarage.name || garageSizeName(db, currentGarage.size)) + ' to ' + team.name);
      currentGarage.ownerType = 'team';
      currentGarage.ownerId = team.id;
      currentGarage.ownerName = team.name;
      currentGarage.transferredAt = universeNow(db);
      currentGarage.transferFee = garageFee;
    }

    car.ownerType = 'team';
    car.ownerId = team.id;
    car.ownerName = team.name;
    car.homeGarageId = targetGarage.id;
    car.transferredAt = universeNow(db);
    car.transferFee = carFee;
    return { car: car, fee: carFee, garageFee: garageFee, garageTransferred: garageTransfer };
  },

  transferGarageToTeam(db, p) {
    const garage = findOwnedGarage(db, p.garageId);
    if (!garage) fail('garage_not_found');
    if (garage.ownerType !== 'driver') fail('not_personal_garage', 'Only a personal garage can be moved to a team.');
    if (garage.ownership === 'rented') fail('rented_garage', 'A rented garage cannot be transferred to a team.');
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    if (team.ownerId !== garage.ownerId) fail('not_team_owner', 'Only the garage owner can move it to their own team.');
    if (garageOccupancy(db, garage.id) > 0) fail('garage_not_empty', 'Move or sell the cars in this garage before transferring it.');
    const fee = Math.round(num(garage.price) * 0.2);
    charge(db, 'driver', garage.ownerId, fee, 'garage_transfer',
      'Moved ' + (garage.name || garageSizeName(db, garage.size)) + ' to ' + team.name);
    garage.ownerType = 'team';
    garage.ownerId = team.id;
    garage.ownerName = team.name;
    garage.transferredAt = universeNow(db);
    garage.transferFee = fee;
    return { garage: garage, fee: fee };
  },

  sellGarage(db, p) {
    const garage = findOwnedGarage(db, p.garageId);
    if (!garage) fail('garage_not_found');
    if (garage.ownerType === 'team') {
      const team = findTeam(db, garage.ownerId);
      if (teamAuctionLive(team)) fail('team_for_sale', 'This team is for sale; its assets are locked.');
    }
    if (garage.ownership === 'rented') fail('rented_garage', 'A rented garage cannot be sold. End the rental instead.');
    if (garageOccupancy(db, garage.id) > 0) fail('garage_not_empty', 'Move or sell the cars in this garage before selling it.');
    const price = Math.round(num(garage.price) * 0.2);
    credit(db, garage.ownerType, garage.ownerId, price, 'garage_sale',
      'Sold ' + (garage.name || garageSizeName(db, garage.size)) + ' · ' + garage.city);
    db.ownedGarages = db.ownedGarages.filter(function (g) { return g.id !== garage.id; });
    return { soldGarage: garage, price: price };
  },

  endGarageRental(db, p) {
    const garage = findOwnedGarage(db, p.garageId);
    if (!garage) fail('garage_not_found');
    if (garage.ownership !== 'rented') fail('not_rented', 'This garage is owned outright, not rented.');
    if (garage.ownerType === 'team') {
      const team = findTeam(db, garage.ownerId);
      if (teamAuctionLive(team)) fail('team_for_sale', 'This team is for sale; its assets are locked.');
    }
    if (garageOccupancy(db, garage.id) > 0) fail('garage_not_empty', 'Move the cars out of this garage before ending the rental.');
    let refund = 0;
    let months = 0;
    const until = garage.rentPaidUntil ? String(garage.rentPaidUntil).slice(0, 10) : '';
    if (until && num(garage.price) > 0) {
      const paidMonths = Math.max(1, num(garage.rentMonths) || 1);
      months = Math.min(paidMonths, monthsRemaining(universeToday(db), until));
      if (months > 0) {
        refund = Math.round(num(garage.price) * months / paidMonths);
        credit(db, garage.ownerType, garage.ownerId, refund, 'garage_rent_refund',
          'Ended rental · ' + garage.city + ' · ' + months + ' unused month' + (months === 1 ? '' : 's'));
      }
    }
    db.ownedGarages = db.ownedGarages.filter(function (g) { return g.id !== garage.id; });
    return { garage: garage, refund: refund, months: months };
  },

  buySeasonEntry(db, p) {
    const car = findOwnedCar(db, p.ownedCarId);
    if (!car) fail('owned_car_not_found');
    const ownerType = car.ownerType === 'team' ? 'team' : 'driver';
    const ownerId = car.ownerId;
    walletOf(db, ownerType, ownerId);
    if (seasonEntryFor(db, car.id, db.meta.season)) fail('season_entry_exists', 'This car already has a season entry for ' + db.meta.season + '.');
    const key = String(p.product || 'pro');
    const product = (db.meta.seasonEntryProducts || {})[key];
    if (!product) fail('bad_season_product');
    const price = num(product.price);
    charge(db, ownerType, ownerId, price, 'season_entry', product.label + ' · ' + car.make + ' ' + car.model);
    const row = {
      id: nextId(db, 'season', 'season'),
      ownedCarId: car.id,
      carLabel: car.make + ' ' + car.model,
      ownerType: ownerType,
      ownerId: ownerId,
      ownerName: labelOfOwner(db, ownerType, ownerId),
      season: db.meta.season,
      product: key,
      productLabel: product.label,
      price: price,
      status: 'active',
      purchasedAt: universeNow(db)
    };
    db.seasonEntries.push(row);

    // If the car already has entries, refund the entry fees those entries
    // carried. Transport and support stay on the individual race entries.
    let refunded = 0;
    db.entries.forEach(function (e) {
      if (e.ownedCarId !== car.id || e.status === 'withdrawn' || num(e.entryFee) <= 0) return;
      const fee = num(e.entryFee);
      credit(db, ownerType, ownerId, fee, 'season_entry_refund', 'Entry fee covered · ' + e.raceName);
      e.listEntryFee = e.listEntryFee || fee;
      e.entryFee = 0;
      e.total = num(e.total) - fee;
      e.seasonCovered = true;
      e.seasonEntryId = row.id;
      refunded += fee;
    });
    return { seasonEntry: row, refunded: refunded };
  },

  requestPermission(db, p) {
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    const race = findRace(db, p.raceId);
    if (!race) fail('race_not_found');
    const policy = driverPolicy(db, driver);
    if (!policy || policy === 'full' || (policy === 'auto' && !mainSeriesConflict(db, driver, race))) {
      return { notRequired: true, driverId: driver.id, raceId: race.id };
    }
    const existing = (db.permissionRequests || []).find(function (r) {
      return r.driverId === driver.id && r.raceId === race.id && (r.status === 'pending' || r.status === 'approved');
    });
    if (existing) return { request: existing };
    const entrantName = p.entrantType === 'team'
      ? labelOfOwner(db, 'team', p.entrantId)
      : labelOfOwner(db, 'driver', p.entrantId || driver.id);
    const req = {
      id: nextId(db, 'permission', 'perm'),
      driverId: driver.id,
      driverName: driver.name,
      baseTeam: permissionTeamFor(db, driver),
      racingTeam: driver.team,
      raceId: race.id,
      raceName: race.name,
      raceDate: race.startDate,
      targetEntrantType: p.entrantType || '',
      targetEntrantId: p.entrantId || '',
      targetEntrantName: entrantName,
      message: String(p.message || ''),
      status: 'pending',
      requestedAt: universeNow(db),
      decidedAt: null,
      decidedBy: null
    };
    db.permissionRequests.push(req);
    return { request: req };
  },

  decidePermission(db, p) {
    const who = identity(db, p.identityId);
    if (who.role !== 'tp') fail('not_a_tp', 'Only a team principal can approve a GT permission request.');
    const req = (db.permissionRequests || []).find(function (r) { return r.id === p.requestId; });
    if (!req) fail('permission_not_found');
    if (req.status !== 'pending') fail('permission_already_decided');
    const tpTeams = (who.ref && who.ref.tpTeams) || [];
    if (tpTeams.length && !tpTeams.some(function (t) { return teamKeyNorm(t) === teamKeyNorm(req.baseTeam); })) {
      fail('not_your_driver', 'Only ' + req.baseTeam + '\'s team principal can approve this request.');
    }
    if (p.decision === 'approve') req.status = 'approved';
    else if (p.decision === 'deny') req.status = 'denied';
    else fail('bad_decision');
    req.decidedAt = universeNow(db);
    req.decidedBy = who.name;
    return { request: req };
  },

  decideAllPermissions(db, p) {
    const who = identity(db, p.identityId);
    if (who.role !== 'tp') fail('not_a_tp', 'Only a team principal can approve GT permission requests.');
    const tpTeams = (who.ref && who.ref.tpTeams) || [];
    let n = 0;
    (db.permissionRequests || []).forEach(function (r) {
      if (r.status !== 'pending') return;
      if (tpTeams.length && !tpTeams.some(function (t) { return teamKeyNorm(t) === teamKeyNorm(r.baseTeam); })) return;
      r.status = 'approved';
      r.decidedAt = universeNow(db);
      r.decidedBy = who.name;
      n++;
    });
    return { approved: n };
  },

  signGt3Contract(db, p) {
    const team = findTeam(db, p.teamId);
    if (!team) fail('team_not_found');
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    const existingTeam = db.teams.find(function (t) { return t.id !== team.id && teamMemberIds(t).includes(driver.id); });
    if (existingTeam) fail('driver_already_signed', driver.name + ' is already with ' + existingTeam.name + '.');
    if ((team.juniorIds || []).includes(driver.id)) fail('driver_is_junior', 'Promote ' + driver.name + ' from the junior squad first.');
    const type = p.type === 'race' ? 'race' : 'season';
    const race = type === 'race' ? findRace(db, p.raceId) : null;
    if (type === 'race' && !race) fail('race_not_found');
    const key = driverKey(driver);
    const cost = (db.gt3DriverCosts || {})[key] || null;
    const gtRounds = (db.races || []).length || 1;
    const fallbackPerRace = num((db.meta && db.meta.gtContractMinimumPerRace) || 25000);
    const perRace = cost && num(cost.perRace) > 0 ? num(cost.perRace) : fallbackPerRace;
    const minimum = Math.max(0, Math.round(perRace * (type === 'race' ? 1 : gtRounds)));
    let seatFee = Math.round(num(p.seatFee));
    if (seatFee < minimum) seatFee = minimum;
    const paySeat = true;
    if (seatFee <= 0) fail('bad_seat_fee', 'A GT contract needs a seat payment.');
    const duplicate = (db.gt3Contracts || []).some(function (c) {
      if (c.teamId !== team.id || c.driverId !== driver.id || c.status !== 'active') return false;
      if (c.type === 'season') return type === 'season';
      if (c.type === 'race') return type === 'race' && c.raceId === race.id;
      return false;
    });
    if (duplicate) fail('contract_exists', 'That driver already has this GT contract.');
    if (paySeat) {
      charge(db, 'driver', driver.id, seatFee, 'pay_for_seat', 'GT seat · ' + team.name + (race ? ' · ' + race.name : ' · ' + db.meta.season + ' season'));
      credit(db, 'team', team.id, seatFee, 'pay_for_seat', 'GT seat · ' + driver.name);
      team.racingIncome = num(team.racingIncome) + seatFee;
    }
    const contract = {
      id: nextId(db, 'gt3contract', 'gt3contract'),
      teamId: team.id,
      teamName: team.name,
      driverId: driver.id,
      driverName: driver.name,
      type: type,
      raceId: race ? race.id : null,
      raceName: race ? race.name : null,
      season: db.meta.season,
      paySeat: paySeat,
      seatFee: seatFee,
      minimumSeatFee: minimum,
      costBasis: cost ? { salaryAnnual: num(cost.salaryAnnual), seriesRaces: num(cost.seriesRaces), series: cost.series || '' } : null,
      status: 'active',
      createdAt: universeNow(db)
    };
    db.gt3Contracts.push(contract);
    if (!team.driverIds.includes(driver.id)) team.driverIds.push(driver.id);
    return { contract: contract };
  },

  cancelGt3Contract(db, p) {
    const c = (db.gt3Contracts || []).find(function (x) { return x.id === p.contractId; });
    if (!c) fail('contract_not_found');
    c.status = 'cancelled';
    c.cancelledAt = universeNow(db);
    return { contract: c };
  },

  enterRace(db, p) {
    const race = findRace(db, p.raceId);
    if (!race) fail('race_not_found');
    const car = findOwnedCar(db, p.ownedCarId);
    if (!car) fail('owned_car_not_found');
    if (car.transit && carInTransit(car)) {
      fail('car_in_transit', 'This car is in transit and arrives on ' + car.transit.arriveAt + '.');
    }
    const driver = findDriver(db, p.driverId);
    if (!driver) fail('driver_not_found');
    if (race.arrivalDeadline && race.arrivalDeadline < db.meta.currentDate) {
      fail('entry_closed', 'The report-by deadline for ' + race.name + ' has passed.');
    }

    if (p.entrantType === 'team') {
      const team = findTeam(db, p.entrantId);
      if (!team) fail('team_not_found');
      if (car.ownerType !== 'team' || car.ownerId !== team.id) fail('car_not_owned_by_team', 'Pick a car owned by this team.');
      if (driver.id !== team.ownerId && !gt3ContractCovers(db, team.id, driver.id, race)) {
        fail('driver_not_contracted', driver.name + ' does not have a GT contract covering ' + race.name + ' with ' + team.name + '.');
      }
    } else {
      if (p.entrantId !== driver.id) fail('privateer_driver_mismatch', 'A privateer entry must use the driver who owns the car.');
      if (car.ownerType !== 'driver' || car.ownerId !== driver.id) fail('car_not_owned_by_driver', 'Pick a car owned by this driver.');
    }

    if (db.entries.some((e) => e.raceId === race.id && e.ownedCarId === car.id && e.status !== 'withdrawn'))
      fail('car_already_entered', 'That car is already entered in this race.');
    if (db.entries.some((e) => e.raceId === race.id && e.driverId === driver.id && e.status !== 'withdrawn'))
      fail('driver_already_entered', driver.name + ' is already entered in this race.');

    const policy = driverPolicy(db, driver);
    if (policy === 'no') {
      fail('gt3_not_allowed', driver.name + ' is not allowed to race GT3 by their team principal.');
    }
    if (policy === 'auto' && mainSeriesConflict(db, driver, race)) {
      fail('gt3_calendar_conflict', driver.name + ' has a clash with their own series that weekend. They need permission for this GT round.');
    }
    const permission = permissionFor(db, driver.id, race.id);
    if (policy === 'ask' && !permission) {
      fail('tp_permission_required', driver.name + ' is contracted to ' + permissionTeamFor(db, driver) + '. Their team principal must approve this GT entry first.');
    }
    const f2 = f2TravelCheck(db, driver, race);
    if (!f2.ok) fail('f2_travel_conflict', f2.reasons.join(' '));

    const ownerType = p.entrantType === 'team' ? 'team' : 'driver';
    const ownerId = p.entrantType === 'team' ? p.entrantId : driver.id;
    const balance = balanceOf(db, ownerType, ownerId);

    const supportCfg = db.meta.supportPackages[race.days === 2 ? '2-day' : '1-day'];
    const includeSupport = p.includeSupport !== false;
    const supportCost = includeSupport ? num(supportCfg.total) : 0;
    const seasonEntry = seasonEntryFor(db, car.id, db.meta.season);
    const listEntryFee = num(race.entryFee);
    const entryFee = seasonEntry ? 0 : listEntryFee;
    const entry = {
      id: nextId(db, 'entry', 'entry'),
      raceId: race.id,
      raceName: race.name,
      raceDate: race.startDate,
      raceDays: race.days,
      entrantType: p.entrantType === 'team' ? 'team' : 'privateer',
      entrantId: ownerId,
      entrantName: labelOfOwner(db, ownerType, ownerId),
      driverId: driver.id,
      driverName: driver.name,
      ownedCarId: car.id,
      carLabel: car.make + ' ' + car.model,
      entryFee,
      listEntryFee,
      seasonCovered: !!seasonEntry,
      seasonEntryId: seasonEntry ? seasonEntry.id : null,
      permissionRequestId: permission ? permission.id : null,
      supportIncluded: includeSupport,
      supportCost,
      supportItems: includeSupport ? supportCfg.items : null,
      transport: null,
      total: 0,
      status: 'entered',
      createdAt: universeNow(db)
    };

    // Recompute the car's whole transport chain in date order. This is what
    // makes early ordering of later rounds safe: adding an earlier entry can
    // turn a later garage -> circuit leg into a circuit -> circuit leg (or the
    // other way around), and the difference is settled here.
    const existing = db.entries.filter(function (e) { return e.ownedCarId === car.id && e.status !== 'withdrawn'; });
    const ordered = existing.concat([entry]).sort(function (a, b) {
      const ra = a === entry ? race : raceOfEntry(db, a);
      const rb = b === entry ? race : raceOfEntry(db, b);
      return ra.startDate.localeCompare(rb.startDate);
    });

    let prev = null;
    let net = 0;
    ordered.forEach(function (e) {
      const r = e === entry ? race : raceOfEntry(db, e);
      const t = computeTransportFrom(db, car, r, prev);
      const newTotal = num(e.entryFee) + t.cost + num(e.supportCost);
      if (e === entry) {
        e.transport = t;
        e.total = newTotal;
        net += newTotal;
      } else {
        e._transport = t;
        e._total = newTotal;
        e._delta = newTotal - num(e.total);
        net += e._delta;
      }
      prev = { e: e, r: r };
    });

    if (net > balance) {
      fail('insufficient_funds', 'Not enough money for this entry and the transport recalculations. Need \u20ac' +
        Math.round(net).toLocaleString('en-GB') + ', have \u20ac' + Math.round(balance).toLocaleString('en-GB') + '.');
    }

    // Credits first so a cheaper later leg can fund a more expensive one.
    let recalculated = 0;
    existing.forEach(function (e) {
      if (e._delta && e._delta < 0) credit(db, ownerType, ownerId, -e._delta, 'transport_recalc', 'Transport recalculated \u00b7 ' + e.raceName);
      if (e._delta !== undefined) {
        if (e._delta !== 0 || e._transport.fromType !== e.transport.fromType || e._transport.cost !== e.transport.cost) recalculated++;
        e.transport = e._transport;
        e.total = e._total;
      }
    });
    existing.forEach(function (e) {
      if (e._delta && e._delta > 0) charge(db, ownerType, ownerId, e._delta, 'transport_recalc', 'Transport recalculated \u00b7 ' + e.raceName);
      delete e._transport;
      delete e._total;
      delete e._delta;
    });

    charge(db, ownerType, ownerId, entry.total, 'race_entry', race.name + ' \u00b7 ' + driver.name);
    db.entries.push(entry);
    const fleet = recomputeRaceFleet(db, ownerType, ownerId, race.id);
    if (fleet < 0) credit(db, ownerType, ownerId, -fleet, 'transport_fleet', 'Fleet shipping \u00b7 ' + race.name);
    else if (fleet > 0) charge(db, ownerType, ownerId, fleet, 'transport_fleet', 'Fleet shipping \u00b7 ' + race.name);
    return { entry: entry, recalculated: recalculated, fleet: fleet };
  },

  withdrawEntry(db, p) {
    const idx = db.entries.findIndex((e) => e.id === p.entryId);
    if (idx < 0) fail('entry_not_found');
    const entry = db.entries[idx];
    if (entry.status === 'withdrawn') fail('already_withdrawn');
    const ownerType = entry.entrantType === 'team' ? 'team' : 'driver';
    credit(db, ownerType, entry.entrantId, num(entry.total), 'entry_refund', 'Refund · ' + entry.raceName);
    entry.status = 'withdrawn';
    entry.withdrawnAt = universeNow(db);
    db.entries.splice(idx, 1);
    const fleet = recomputeRaceFleet(db, ownerType, entry.entrantId, entry.raceId);
    if (fleet > 0) charge(db, ownerType, entry.entrantId, fleet, 'transport_fleet', 'Fleet shipping \u00b7 ' + entry.raceName);
    return { entry };
  },

  topUp() {
    fail('disabled', 'Test top-ups are disabled.');
  }
};

/* Broad continent lookup by country code, used for transport mode. */
const EUROPE = new Set(('AD AL AM AT AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GI GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK').split(' '));
const AFRICA = new Set(('AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW').split(' '));
const ASIA = new Set(('AE AF AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE').split(' '));
const OCEANIA = new Set(('AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TO TV VU WF WS').split(' '));
const NA = new Set(('AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI').split(' '));
const SA = new Set(('AR BO BR CL CO EC FK GF GY PE PY SR UY VE').split(' '));

function continentOf(code) {
  code = String(code || '').toUpperCase();
  if (EUROPE.has(code)) return 'Europe';
  if (AFRICA.has(code)) return 'Africa';
  if (ASIA.has(code)) return 'Asia';
  if (OCEANIA.has(code)) return 'Oceania';
  if (NA.has(code)) return 'North America';
  if (SA.has(code)) return 'South America';
  return '';
}

/* ── HTTP plumbing ───────────────────────────────────────────────────────── */
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) { tooLarge = true; req.destroy(); }
    });
    req.on('end', () => {
      if (tooLarge) return reject(Object.assign(new Error('payload_too_large'), { code: 'payload_too_large' }));
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch (_) { reject(Object.assign(new Error('bad_json'), { code: 'bad_json' })); }
    });
    req.on('error', reject);
  });
}

function publicDb(db) {
  // The client needs the catalogue and all owned records. Strip the seed
  // generation note and keep transactions to a useful recent window.
  return {
    version: db.version,
    generatedAt: db.generatedAt,
    updatedAt: db.updatedAt,
    meta: db.meta,
    cars: db.cars,
    carListings: db.carListings || [],
    gt3DriverCosts: db.gt3DriverCosts || {},
    gt3Permissions: db.gt3Permissions || {},
    gt3Controlled: db.gt3Controlled || {},
    gt3PermissionTeams: db.gt3PermissionTeams || {},
    gt3DriverSeries: db.gt3DriverSeries || {},
    mainRaces: db.mainRaces || {},
    carListingsDate: db.carListingsDate || null,
    races: db.races,
    f2Races: db.f2Races || [],
    garageLocations: db.garageLocations,
    users: db.users,
    drivers: db.drivers,
    teams: db.teams,
    ownedCars: db.ownedCars,
    ownedGarages: db.ownedGarages,
    entries: db.entries,
    seasonEntries: db.seasonEntries || [],
    permissionRequests: db.permissionRequests || [],
    gt3Contracts: db.gt3Contracts || [],
    transactions: (db.transactions || []).slice(0, 120),
    counters: db.counters
  };
}

let actionQueue = Promise.resolve();
function enqueue(fn) {
  const next = actionQueue.then(fn, fn);
  actionQueue = next.catch(function () {});
  return next;
}

async function handle(req, res, urlPath) {
  if (urlPath === '/api/gt3/state' && req.method === 'GET') {
    try { return json(res, 200, { ok: true, state: publicDb(loadDb()) }); }
    catch (e) { return json(res, 500, { ok: false, error: e.code || e.message || 'state_failed' }); }
  }

  if (urlPath === '/api/gt3/action' && req.method === 'POST') {
    const body = await readBody(req).catch(function (e) { return e; });
    if (body instanceof Error) return json(res, 400, { ok: false, error: body.code || 'bad_json' });
    const action = String(body.action || '');
    if (!actions[action]) return json(res, 400, { ok: false, error: 'unknown_action' });
    return enqueue(async function () {
      try {
        const db = loadDb();
        const result = await actions[action](db, body);
        saveDb(db);
        return json(res, 200, { ok: true, result, state: publicDb(db) });
      } catch (e) {
        return json(res, e.code ? 400 : 500, { ok: false, error: e.code || 'action_failed', message: e.message });
      }
    });
  }

  return false;
}

module.exports = { handle, resetDb, loadDb };
