/**
 * Build the local BTG GT3 seed database.
 *
 * This is a LOCAL TEST data set only. It writes:
 *   local-gt3/gt3-seed.json
 *
 * The running site copies that seed to local-gt3/gt3-db.json on first use.
 * Nothing here talks to Supabase.
 *
 * Run: node scripts/build-gt3-seed.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'local-gt3');
const COUNTRIES_URL = 'https://unpkg.com/world-countries@5.0.0/countries.json';

/* ── Island nations ──────────────────────────────────────────────────────── */
const ISLAND_CODES = [
  'AG','AI','AS','AU','AW','BB','BH','BL','BM','BS','BQ','CC','CK','CU','CW','CX','CV','CY',
  'DM','DO','FJ','FK','FM','FO','GB','GD','GG','GI','GP','GU','HK','HM','HT','ID','IE','IM',
  'IO','IS','JE','JM','JP','KI','KM','KN','KY','LC','LK','MO','MP','MQ','MS','MT','MU','MV',
  'NC','NF','NR','NU','NZ','PF','PG','PH','PN','PR','PW','RE','SB','SC','SG','SH','SJ','ST',
  'SX','TC','TK','TL','TO','TT','TV','TW','VC','VG','VI','VU','WF','WS','YT','AX'
];

/* ── Cars ─────────────────────────────────────────────────────────────────── */
const CAR_IMAGE_DIR = path.join(ROOT, 'gt3', 'images', 'cars');
function carImageFiles(carId) {
  const dir = path.join(CAR_IMAGE_DIR, carId);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => /\.(webp|png|jpe?g|gif|svg)$/i.test(f))
    .sort()
    .map((f) => 'gt3/images/cars/' + carId + '/' + f);
}
/*
 * GT3 catalogue. Specification is for the car in new condition:
 * top speed, 0–100, mass, power, torque, gears, aspiration, engine layout,
 * wheelbase, rear weight percentage and displacement.
 */
const CARS = [
  ['aston-martin-vantage-amr-gt3-evo', 'Aston Martin', 'Vantage GT3 Evo', 680000, 575000, 285, 3.50, 1370, 548, 622, 6, 'Turbo', 'V8', 2.600, 50.0, 4.000],
  ['audi-r8-lms-gt3-evo-ii', 'Audi', 'R8 LMS GT3 Evo2', 429000, 280000, 296, 3.31, 1390, 565, 528, 6, 'NA', 'V10', 2.701, 54.5, 5.204],
  ['bmw-m4-gt3', 'BMW', 'M4 GT3', 415000, 320000, 297, 3.50, 1385, 549, 636, 6, 'Turbo', 'I6', 2.917, 49.2, 2.993],
  ['chevrolet-corvette-z06-gt3r', 'Chevrolet', 'Corvette Z06 GT3.R', 680000, 625000, 300, 3.20, 1425, 561, 671, 6, 'NA', 'V8', 2.719, 55.8, 5.500],
  ['ferrari-296-gt3', 'Ferrari', '296 GT3', 700000, 600000, 300, 3.30, 1370, 550, 650, 6, 'Turbo', 'V6', 2.660, 58.0, 2.992],
  ['ford-mustang-gt3', 'Ford', 'Mustang GT3', 600000, 550000, 295, 3.50, 1400, 550, 620, 6, 'NA', 'V8', 2.777, 50.0, 5.400],
  ['lamborghini-huracan-gt3-evo2', 'Lamborghini', 'Huracán GT3 Evo2', 500000, 375000, 300, 3.50, 1410, 565, 528, 6, 'NA', 'V10', 2.648, 54.6, 5.204],
  ['lexus-rc-f-gt3', 'Lexus', 'RC F GT3', 500000, 325000, 290, 3.50, 1390, 550, 600, 6, 'NA', 'V8', 2.730, 51.0, 5.400],
  ['mclaren-720s-gt3-evo', 'McLaren', '720S GT3 Evo', 560000, 400000, 297, 3.50, 1385, 541, 632, 6, 'Turbo', 'V8', 2.696, 56.0, 3.994],
  ['mercedes-amg-gt3-evo', 'Mercedes-AMG', 'GT3 Evo', 399000, 300000, 300, 3.50, 1440, 541, 671, 6, 'NA', 'V8', 2.636, 52.0, 6.208],
  ['porsche-911-gt3-r-992', 'Porsche', '911 GT3 R (992)', 511000, 450000, 302, 3.40, 1390, 544, 508, 6, 'NA', 'Flat-6', 2.507, 56.2, 4.194],
  ['acura-nsx-gt3', 'Acura', 'NSX GT3', 541000, 330000, 300, 3.31, 1285, 500, 410, 6, 'Turbo', 'V6', 2.630, 55.0, 3.476],
  ['nissan-gt-r-gt3', 'Nissan', 'GT-R GT3', 450000, 300000, 295, 3.50, 1385, 542, 649, 6, 'Turbo', 'V6', 2.772, 46.0, 3.800],
  ['ferrari-488-gt3', 'Ferrari', '488 GT3', 550000, 390000, 303, 3.61, 1265, 490, 480, 6, 'Turbo', 'V8', 2.705, 54.5, 3.996],
  ['bentley-continental-gt3', 'Bentley', 'Continental GT3', 620000, 450000, 304, 3.31, 1310, 492, 500, 6, 'Turbo', 'V8', 2.775, 48.0, 4.003]
].map((c) => ({
  id: c[0],
  make: c[1],
  model: c[2],
  year: 2024,
  newPrice: c[3],
  usedPrice: c[4],
  topSpeedKph: c[5],
  zeroTo100S: c[6],
  weightKg: c[7],
  powerHp: c[8],
  torqueNm: c[9],
  gears: c[10],
  aspiration: c[11],
  engineLayout: c[12],
  wheelbaseM: c[13],
  rearWeightPct: c[14],
  displacementL: c[15],
  engine: c[15].toFixed(1) + ' ' + c[12],
  drive: 'RWD',
  class: 'GT3',
  type: 'GT3',
  image: carImageFiles(c[0])[0] || null
}));

const CAR_IMAGE_SETS = {};
CARS.forEach((car) => { CAR_IMAGE_SETS[car.id] = carImageFiles(car.id); });

/* ── Annual running costs per owned car ─────────────────────────────────────
   Every owned car costs money even when it is not racing. The dearer the car
   the closer it sits to the top of every range. Values are deterministic per
   model so the ledger and the UI always agree. */
const RUNNING_COST_ITEMS = [
  ['storageInsurance', 'Storage insurance (fire, theft, damage)', 1000, 4000],
  ['preventiveMaintenance', 'Preventive maintenance', 500, 1500],
  ['fluidsAndLubricants', 'Fluids and lubricants', 300, 800],
  ['batteryMaintenance', 'Battery maintenance', 50, 150],
  ['safetyEquipmentReserve', 'Safety equipment renewal reserve', 500, 1500]
];
function roundTo50(v) { return Math.round(v / 50) * 50; }
function runningCostsFor(car) {
  const t = Math.max(0, Math.min(1, (car.usedPrice - 280000) / (625000 - 280000)));
  const factor = 0.35 + 0.65 * t;
  const rand = seededRng(hashSeed('running-cost|' + car.id));
  const items = RUNNING_COST_ITEMS.map(function (row) {
    const key = row[0];
    const label = row[1];
    const min = row[2];
    const max = row[3];
    const value = roundTo50(min + (max - min) * Math.min(1, factor * (0.9 + rand() * 0.2)));
    return { key: key, label: label, value: value };
  });
  return {
    items: items,
    total: items.reduce(function (sum, item) { return sum + item.value; }, 0)
  };
}
CARS.forEach((car) => { car.runningCosts = runningCostsFor(car); });


/* ── Unique car listings ────────────────────────────────────────────────────
   Each listing is one physical car. Market listings use a deterministic daily
   seed (UTC) so every user sees the same used options. When an owner sells a
   car back it re-enters as a resale listing. */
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
const LISTINGS_DATE = new Date().toISOString().slice(0, 10);
const CAR_LISTINGS = [];
CARS.forEach((car) => {
  const images = CAR_IMAGE_SETS[car.id] || [];
  const count = images.length || 4;
  /*
   * Used stock is deliberately scarce. The dearer the car, the less likely it
   * is to be for sale used at all: (1 - t) is 1 for the cheapest GT3 and 0 for
   * the dearest, and the exponents make the drop-off steep at the top end.
   * A model with no used stock never shows a used listing.
   */
  const t = Math.max(0, Math.min(1, (car.usedPrice - 280000) / (625000 - 280000)));
  const cheapness = 1 - t;
  const stock = seededRng(hashSeed('used-stock|' + car.id));
  let usedCount = 0;
  if (stock() < 1 - 0.7 * t) usedCount += 1;
  if (stock() < 0.8 * Math.pow(cheapness, 1.3)) usedCount += 1;
  if (stock() < 0.5 * Math.pow(cheapness, 2.5)) usedCount += 1;
  usedCount = Math.min(usedCount, Math.max(0, count - 2));
  const conditions = [];
  for (let i = 0; i < count; i++) conditions.push(i < usedCount ? 'used' : 'new');
  const shuffle = seededRng(hashSeed('condition|' + car.id));
  for (let i = conditions.length - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    const tmp = conditions[i]; conditions[i] = conditions[j]; conditions[j] = tmp;
  }
  conditions.forEach((condition, i) => {
    const id = 'listing-' + car.id + '-' + (i + 1);
    const rand = seededRng(hashSeed(LISTINGS_DATE + '|' + id + '|' + car.usedPrice));
    const km = condition === 'used' ? 2000 + Math.floor(rand() * 10000) : 50;
    const price = condition === 'used'
      ? Math.round((car.usedPrice * (1 - km / 500000)) / 500) * 500
      : car.newPrice;
    /*
     * Even when a used car exists, it is not always on the market. The daily
     * seed decides which used cars are published today, so not every model has
     * a used example available every day.
     */
    const published = condition === 'used' ? rand() < 0.85 : true;
    CAR_LISTINGS.push({
      id: id,
      carId: car.id,
      image: images[i] || null,
      condition: condition,
      source: 'market',
      km: km,
      price: price,
      published: published,
      status: 'available'
    });
  });
});

/* The GT3 calendar has not been published yet. Keep it empty. */
const RACES = [];

/* ── F2 calendar (2024) ─────────────────────────────────────────────────────
   Used for the GT3 travel-feasibility rule for F2 drivers. */
const F2_RACES = [
  ['Bahrain', 'Bahrain International Circuit', 'Sakhir', 'BH', 'Asia', 26.0325, 50.5106, '2024-03-02'],
  ['Jeddah', 'Jeddah Corniche Circuit', 'Jeddah', 'SA', 'Asia', 21.6319, 39.1044, '2024-03-09'],
  ['Melbourne', 'Albert Park Circuit', 'Melbourne', 'AU', 'Oceania', -37.8497, 144.9680, '2024-03-24'],
  ['Shanghai', 'Shanghai International Circuit', 'Shanghai', 'CN', 'Asia', 31.3389, 121.2197, '2024-05-19'],
  ['Monaco', 'Circuit de Monaco', 'Monte Carlo', 'MC', 'Europe', 43.7347, 7.4206, '2024-05-26'],
  ['Montreal', 'Circuit Gilles Villeneuve', 'Montreal', 'CA', 'North America', 45.5000, -73.5228, '2024-06-16'],
  ['Barcelona', 'Circuit de Barcelona-Catalunya', 'Montmeló', 'ES', 'Europe', 41.5700, 2.2611, '2024-06-23'],
  ['Red Bull Ring', 'Red Bull Ring', 'Spielberg', 'AT', 'Europe', 47.2197, 14.7647, '2024-06-30'],
  ['Silverstone', 'Silverstone Circuit', 'Silverstone', 'GB', 'Europe', 52.0733, -1.0147, '2024-07-07'],
  ['Hungaroring', 'Hungaroring', 'Mogyoród', 'HU', 'Europe', 47.5789, 19.2486, '2024-07-21'],
  ['Spa', 'Circuit de Spa-Francorchamps', 'Stavelot', 'BE', 'Europe', 50.4372, 5.9714, '2024-07-28'],
  ['Zandvoort', 'Circuit Zandvoort', 'Zandvoort', 'NL', 'Europe', 52.3888, 4.5409, '2024-08-25'],
  ['Monza', 'Autodromo Nazionale Monza', 'Monza', 'IT', 'Europe', 45.6156, 9.2811, '2024-09-01'],
  ['Baku', 'Baku City Circuit', 'Baku', 'AZ', 'Asia', 40.3725, 49.8533, '2024-09-15'],
  ['COTA', 'Circuit of the Americas', 'Austin', 'US', 'North America', 30.1328, -97.6411, '2024-10-20'],
  ['Mexico City', 'Autódromo Hermanos Rodríguez', 'Mexico City', 'MX', 'North America', 19.4042, -99.0907, '2024-10-27'],
  ['Interlagos', 'Autódromo José Carlos Pace', 'São Paulo', 'BR', 'South America', -23.7036, -46.6997, '2024-11-03'],
  ['Qatar', 'Lusail International Circuit', 'Lusail', 'QA', 'Asia', 25.4900, 51.4542, '2024-12-01'],
  ['Yas Marina', 'Yas Marina Circuit', 'Abu Dhabi', 'AE', 'Asia', 24.4672, 54.6031, '2024-12-08']
].map((r, i) => ({
  id: 'f2-2024-' + String(i + 1).padStart(2, '0'),
  round: i + 1,
  name: r[0],
  circuit: r[1],
  city: r[2],
  countryCode: r[3],
  continent: r[4],
  lat: r[5],
  lng: r[6],
  startDate: r[7]
}));

/* ── Fee model ────────────────────────────────────────────────────────────── */
const SUPPORT_TWO_DAY = {
  tyres: 6500,
  fuelAndFluids: 1150,
  mechanicsAndEngineers: 5000,
  engineAndGearboxWear: 7000,
  brakesAndConsumables: 1750,
  sparePartsAndDamage: 7000
};
const SUPPORT_ONE_DAY = {
  tyres: 4225,
  fuelAndFluids: 750,
  mechanicsAndEngineers: 3250,
  engineAndGearboxWear: 4550,
  brakesAndConsumables: 1140,
  sparePartsAndDamage: 4550
};
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);


/* ── Garage network ───────────────────────────────────────────────────────── */
const BASE_GARAGE_PRICE = { 1: 250000, 2: 410000, 3: 590000, 4: 800000, 8: 3000000 };

const REGION_INDEX = {
  'Europe': 1.15,
  'Northern America': 1.30,
  'Northern Europe': 1.25,
  'Western Europe': 1.20,
  'Southern Europe': 1.05,
  'Eastern Europe': 0.85,
  'Central Europe': 1.00,
  'Oceania': 1.15,
  'Eastern Asia': 1.25,
  'South-Eastern Asia': 0.85,
  'Southern Asia': 0.65,
  'Western Asia': 0.95,
  'Central Asia': 0.70,
  'Northern Africa': 0.65,
  'Sub-Saharan Africa': 0.55,
  'Southern Africa': 0.65,
  'Western Africa': 0.55,
  'Eastern Africa': 0.55,
  'Middle Africa': 0.55,
  'South America': 0.85,
  'Central America': 0.80,
  'Caribbean': 0.80,
  'Northern America ': 1.30
};

const COUNTRY_INDEX = {
  MC: 2.40, CH: 2.20, LI: 2.10, HK: 2.40, SG: 2.20, LU: 1.90, GB: 1.90,
  DE: 1.75, FR: 1.70, NL: 1.75, AT: 1.60, DK: 1.65, SE: 1.55, NO: 1.65,
  FI: 1.50, IE: 1.60, BE: 1.55, IT: 1.55, ES: 1.40, PT: 1.25, JP: 1.85,
  KR: 1.65, US: 1.85, CA: 1.65, AU: 1.60, NZ: 1.45, AE: 1.90, QA: 2.00,
  SA: 1.55, BH: 1.60, KW: 1.60, OM: 1.40, IL: 1.55, CN: 1.40, TW: 1.50,
  ZA: 0.80, BR: 1.00, MX: 1.00, AR: 0.90, CL: 0.95, CO: 0.90, TR: 0.95,
  RU: 1.10, UA: 0.80, PL: 1.05, CZ: 1.05, SK: 1.00, HU: 1.00, RO: 0.95,
  GR: 1.00, HR: 1.00, SI: 1.05, RS: 0.90, BG: 0.90, EE: 0.95, LV: 0.90,
  LT: 0.95, IS: 1.45, IN: 0.85, ID: 0.95, TH: 0.95, MY: 1.10, VN: 0.85,
  PH: 0.85, EG: 0.75, MA: 0.80, TN: 0.75, DZ: 0.75, NG: 0.70, KE: 0.70,
  GH: 0.70, ET: 0.65, TZ: 0.65, UG: 0.65, RW: 0.65, SN: 0.70, CI: 0.70,
  CM: 0.65, ZM: 0.65, ZW: 0.60, MZ: 0.60, AO: 0.65, NA: 0.70, BW: 0.70,
  MU: 0.85, MG: 0.60, KZ: 0.80, UZ: 0.75, AZ: 0.85, GE: 0.80, AM: 0.75,
  PK: 0.65, BD: 0.65, LK: 0.70, NP: 0.65, MM: 0.60, KH: 0.65, LA: 0.65,
  MN: 0.65, PA: 0.95, CR: 0.95, GT: 0.85, HN: 0.75, SV: 0.75, NI: 0.70,
  BZ: 0.75, JM: 0.85, TT: 0.90, DO: 0.85, PR: 0.95, CU: 0.65, HT: 0.60,
  BS: 0.90, BB: 0.90
};

/* Curated locations. [city, lat, lng, premium?] */
const CITY_MAP = {
  GB: [['Silverstone', 52.0733, -1.0147, 1.12], ['London', 51.5074, -0.1278, 1.25], ['Manchester', 53.4808, -2.2426], ['Milton Keynes', 52.0406, -0.7594, 1.08]],
  DE: [['Stuttgart', 48.7758, 9.1829, 1.10], ['Munich', 48.1351, 11.5820], ['Nürburg', 50.3356, 6.9475, 1.08], ['Berlin', 52.5200, 13.4050]],
  FR: [['Le Mans', 48.0061, 0.1996, 1.10], ['Paris', 48.8566, 2.3522, 1.15], ['Lyon', 45.7640, 4.8357], ['Marseille', 43.2965, 5.3698]],
  IT: [['Maranello', 44.5370, 10.8660, 1.12], ['Milan', 45.4642, 9.1900, 1.10], ['Rome', 41.9028, 12.4964], ['Monza', 45.6156, 9.2811, 1.05]],
  ES: [['Barcelona', 41.3874, 2.1686, 1.10], ['Madrid', 40.4168, -3.7038, 1.05], ['Valencia', 39.4699, -0.3763]],
  US: [['Charlotte', 35.2271, -80.8431, 1.10], ['Indianapolis', 39.7684, -86.1581, 1.10], ['Los Angeles', 34.0522, -118.2437, 1.15], ['Miami', 25.7617, -80.1918], ['Atlanta', 33.7490, -84.3880], ['Dallas', 32.7767, -96.7970], ['Seattle', 47.6062, -122.3321]],
  CA: [['Toronto', 43.6532, -79.3832], ['Montreal', 45.5017, -73.5673], ['Vancouver', 49.2827, -123.1207], ['Calgary', 51.0447, -114.0719], ['Halifax', 44.6488, -63.5752]],
  MX: [['Mexico City', 19.4326, -99.1332], ['Monterrey', 25.6866, -100.3161], ['Guadalajara', 20.6597, -103.3496]],
  BR: [['São Paulo', -23.5505, -46.6333], ['Rio de Janeiro', -22.9068, -43.1729], ['Curitiba', -25.4284, -49.2733], ['Brasília', -15.7939, -47.8828], ['Fortaleza', -3.7172, -38.5433]],
  AR: [['Buenos Aires', -34.6037, -58.3816], ['Córdoba', -31.4201, -64.1888]],
  CL: [['Santiago', -33.4489, -70.6693], ['Antofagasta', -23.6509, -70.3975]],
  CO: [['Bogotá', 4.7110, -74.0721], ['Medellín', 6.2442, -75.5812]],
  PE: [['Lima', -12.0464, -77.0428]],
  AU: [['Melbourne', -37.8136, 144.9631, 1.08], ['Sydney', -33.8688, 151.2093], ['Bathurst', -33.4475, 149.5578, 1.05], ['Perth', -31.9505, 115.8605], ['Adelaide', -34.9285, 138.6007], ['Brisbane', -27.4698, 153.0251]],
  NZ: [['Auckland', -36.8509, 174.7645], ['Christchurch', -43.5321, 172.6362]],
  JP: [['Tokyo', 35.6762, 139.6503, 1.10], ['Suzuka', 34.8431, 136.5411, 1.08], ['Osaka', 34.6937, 135.5023], ['Sapporo', 43.0618, 141.3545]],
  CN: [['Shanghai', 31.2304, 121.4737, 1.10], ['Beijing', 39.9042, 116.4074], ['Guangzhou', 23.1291, 113.2644], ['Chengdu', 30.5728, 104.0668], ['Shenzhen', 22.5431, 114.0579], ['Wuhan', 30.5928, 114.3055]],
  KR: [['Seoul', 37.5665, 126.9780], ['Busan', 35.1796, 129.0756], ['Yeongam', 34.8000, 126.7000]],
  IN: [['Mumbai', 19.0760, 72.8777], ['Delhi', 28.6139, 77.2090], ['Chennai', 13.0827, 80.2707], ['Bengaluru', 12.9716, 77.5946], ['Hyderabad', 17.3850, 78.4867], ['Kolkata', 22.5726, 88.3639]],
  ID: [['Jakarta', -6.2088, 106.8456], ['Surabaya', -7.2575, 112.7521], ['Denpasar', -8.6705, 115.2126]],
  TH: [['Bangkok', 13.7563, 100.5018], ['Buriram', 14.9942, 103.1029]],
  MY: [['Kuala Lumpur', 3.1390, 101.6869], ['Sepang', 2.7610, 101.7380]],
  SG: [['Singapore', 1.3521, 103.8198]],
  VN: [['Hanoi', 21.0278, 105.8342], ['Ho Chi Minh City', 10.8231, 106.6297]],
  PH: [['Manila', 14.5995, 120.9842], ['Clark', 15.1860, 120.5570]],
  AE: [['Dubai', 25.2048, 55.2708, 1.10], ['Abu Dhabi', 24.4539, 54.3773, 1.10]],
  SA: [['Riyadh', 24.7136, 46.6753], ['Jeddah', 21.4858, 39.1925], ['Dammam', 26.4207, 50.0888]],
  QA: [['Doha', 25.2854, 51.5310], ['Lusail', 25.4170, 51.4900]],
  BH: [['Manama', 26.2285, 50.5860], ['Sakhir', 26.0330, 50.5110]],
  KW: [['Kuwait City', 29.3759, 47.9774]],
  OM: [['Muscat', 23.5880, 58.3829]],
  IL: [['Tel Aviv', 32.0853, 34.7818], ['Jerusalem', 31.7683, 35.2137]],
  TR: [['Istanbul', 41.0082, 28.9784], ['Ankara', 39.9334, 32.8597], ['Izmir', 38.4237, 27.1428]],
  RU: [['Moscow', 55.7558, 37.6173], ['Saint Petersburg', 59.9311, 30.3609], ['Sochi', 43.6028, 39.7342], ['Yekaterinburg', 56.8389, 60.6057], ['Novosibirsk', 55.0084, 82.9357]],
  UA: [['Kyiv', 50.4501, 30.5234], ['Lviv', 49.8397, 24.0297]],
  PL: [['Warsaw', 52.2297, 21.0122], ['Kraków', 50.0647, 19.9450], ['Poznań', 52.4064, 16.9252]],
  CZ: [['Prague', 50.0755, 14.4378], ['Brno', 49.1951, 16.6068]],
  HU: [['Budapest', 47.4979, 19.0402], ['Mogyoród', 47.6000, 19.2500]],
  RO: [['Bucharest', 44.4268, 26.1025], ['Cluj-Napoca', 46.7712, 23.6236]],
  GR: [['Athens', 37.9838, 23.7275], ['Thessaloniki', 40.6401, 22.9444]],
  IE: [['Dublin', 53.3498, -6.2603], ['Cork', 51.8985, -8.4756]],
  SE: [['Stockholm', 59.3293, 18.0686], ['Gothenburg', 57.7089, 11.9746]],
  NO: [['Oslo', 59.9139, 10.7522], ['Stavanger', 58.9700, 5.7331]],
  DK: [['Copenhagen', 55.6761, 12.5683], ['Aarhus', 56.1629, 10.2039]],
  FI: [['Helsinki', 60.1699, 24.9384], ['Jyväskylä', 62.2426, 25.7473]],
  BE: [['Brussels', 50.8503, 4.3517], ['Spa', 50.4372, 5.9714, 1.05]],
  NL: [['Amsterdam', 52.3676, 4.9041], ['Zandvoort', 52.3888, 4.5409, 1.05]],
  AT: [['Vienna', 48.2082, 16.3738], ['Spielberg', 47.2200, 14.7600]],
  CH: [['Zurich', 47.3769, 8.5417], ['Geneva', 46.2044, 6.1432]],
  PT: [['Lisbon', 38.7223, -9.1393], ['Porto', 41.1579, -8.6291]],
  ZA: [['Johannesburg', -26.2041, 28.0473], ['Cape Town', -33.9249, 18.4241], ['Durban', -29.8587, 31.0218]],
  EG: [['Cairo', 30.0444, 31.2357], ['Alexandria', 31.2001, 29.9187]],
  MA: [['Casablanca', 33.5731, -7.5898], ['Marrakech', 31.6295, -7.9811]],
  NG: [['Lagos', 6.5244, 3.3792], ['Abuja', 9.0765, 7.3986]],
  KE: [['Nairobi', -1.2921, 36.8219], ['Mombasa', -4.0435, 39.6682]],
  ET: [['Addis Ababa', 9.0320, 38.7469]],
  GH: [['Accra', 5.6037, -0.1870]],
  TZ: [['Dar es Salaam', -6.7924, 39.2083]],
  AO: [['Luanda', -8.8390, 13.2894]],
  ZW: [['Harare', -17.8252, 31.0335]],
  ZM: [['Lusaka', -15.3875, 28.3228]],
  MZ: [['Maputo', -25.9692, 32.5732]],
  KZ: [['Almaty', 43.2220, 76.8512], ['Astana', 51.1694, 71.4491]],
  UZ: [['Tashkent', 41.2995, 69.2401]],
  AZ: [['Baku', 40.4093, 49.8671]],
  GE: [['Tbilisi', 41.7151, 44.8271]],
  AM: [['Yerevan', 40.1792, 44.4991]],
  PK: [['Karachi', 24.8607, 67.0011], ['Lahore', 31.5204, 74.3587], ['Islamabad', 33.6844, 73.0479]],
  BD: [['Dhaka', 23.8103, 90.4125]],
  LK: [['Colombo', 6.9271, 79.8612]],
  NP: [['Kathmandu', 27.7172, 85.3240]],
  MM: [['Yangon', 16.8409, 96.1735]],
  KH: [['Phnom Penh', 11.5564, 104.9282]],
  LA: [['Vientiane', 17.9757, 102.6331]],
  MN: [['Ulaanbaatar', 47.8864, 106.9057]],
  IS: [['Reykjavik', 64.1466, -21.9426]],
  HR: [['Zagreb', 45.8150, 15.9819], ['Split', 43.5081, 16.4402]],
  RS: [['Belgrade', 44.7866, 20.4489]],
  BG: [['Sofia', 42.6977, 23.3219], ['Burgas', 42.5048, 27.4626]],
  SK: [['Bratislava', 48.1486, 17.1077]],
  SI: [['Ljubljana', 46.0569, 14.5058]],
  LT: [['Vilnius', 54.6872, 25.2797]],
  LV: [['Riga', 56.9496, 24.1052]],
  EE: [['Tallinn', 59.4370, 24.7536]],
  BY: [['Minsk', 53.9006, 27.5590]],
  MD: [['Chisinau', 47.0105, 28.8638]],
  AL: [['Tirana', 41.3275, 19.8187]],
  MK: [['Skopje', 41.9981, 21.4254]],
  BA: [['Sarajevo', 43.8563, 18.4131]],
  ME: [['Podgorica', 42.4304, 19.2594]],
  XK: [['Pristina', 42.6629, 21.1655]],
  CY: [['Nicosia', 35.1856, 33.3823], ['Limassol', 34.7071, 33.0226]],
  MT: [['Valletta', 35.8989, 14.5146]],
  LU: [['Luxembourg', 49.6116, 6.1319]],
  AD: [['Andorra la Vella', 42.5063, 1.5218]],
  SM: [['San Marino', 43.9424, 12.4578]],
  LI: [['Vaduz', 47.1410, 9.5209]],
  MC: [['Monaco', 43.7384, 7.4246]],
  PA: [['Panama City', 8.9824, -79.5199]],
  CR: [['San José', 9.9281, -84.0907]],
  GT: [['Guatemala City', 14.6349, -90.5069]],
  HN: [['Tegucigalpa', 14.0723, -87.1921]],
  SV: [['San Salvador', 13.6929, -89.2182]],
  NI: [['Managua', 12.1150, -86.2362]],
  BZ: [['Belize City', 17.5046, -88.1962]],
  JM: [['Kingston', 17.9712, -76.7936]],
  TT: [['Port of Spain', 10.6549, -61.5019]],
  DO: [['Santo Domingo', 18.4861, -69.9312]],
  PR: [['San Juan', 18.4655, -66.1057]],
  CU: [['Havana', 23.1136, -82.3666]],
  HT: [['Port-au-Prince', 18.5944, -72.3074]],
  BS: [['Nassau', 25.0443, -77.3504]],
  BB: [['Bridgetown', 13.1132, -59.5988]]
};

const CAPITAL_FALLBACK = {}; // filled from countries API

/* ── Helpers ──────────────────────────────────────────────────────────────── */
function round500(n) { return Math.round(n / 500) * 500; }
function slug(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function main() {
  let countries = [];
  const cachePath = path.join(OUT_DIR, 'countries-min.json');
  try {
    const res = await fetch(COUNTRIES_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const all = await res.json();
    countries = all
      .filter((c) => c.cca2 && (c.unMember || c.independent))
      .map((c) => ({
        code: c.cca2,
        name: c.name.common,
        official: c.name.official,
        capital: (c.capital && c.capital[0]) || c.name.common,
        lat: c.latlng && c.latlng[0],
        lng: c.latlng && c.latlng[1],
        region: c.region,
        subregion: c.subregion,
        area: c.area || 0,
        population: c.population || 0
      }))
      .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng))
      .sort((a, b) => a.name.localeCompare(b.name));
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify(countries, null, 2));
  } catch (e) {
    if (fs.existsSync(cachePath)) {
      countries = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      console.warn('Country fetch failed, using cached countries-min.json:', e.message);
    } else {
      throw e;
    }
  }

  const locations = [];
  for (const c of countries) {
    if (c.code === 'VA') continue;
    const curated = CITY_MAP[c.code];
    const baseIndex = Number(COUNTRY_INDEX[c.code] || REGION_INDEX[c.region] || REGION_INDEX[c.subregion] || 0.8);
    const entries = curated
      ? curated.map((x) => ({ city: x[0], lat: x[1], lng: x[2], premium: x[3] || 1 }))
      : [{ city: c.capital, lat: c.lat, lng: c.lng, premium: 1 }];

    // Larger countries without curated cities get one extra inland hub so the
    // network still has multiple options in the bigger markets.
    if (!curated && (c.area > 900000 || c.population > 40000000)) {
      const offset = c.area > 3000000 ? 3.2 : 1.8;
      entries.push({
        city: c.name + ' Regional Hub',
        lat: Math.max(-84, Math.min(84, c.lat + offset)),
        lng: Math.max(-179, Math.min(179, c.lng + offset)),
        premium: 0.95
      });
    }

    entries.forEach((e, idx) => {
      const index = Math.round(Math.max(0.90, Math.min(2.40, baseIndex * e.premium)) * 100) / 100;
      const units = {};
      const rents = {};
      for (const [size, base] of Object.entries(BASE_GARAGE_PRICE)) {
        const price = round500(base * index);
        units[size] = price;
        rents[size] = Math.max(750, Math.round((price * 0.005) / 50) * 50);
      }
      locations.push({
        id: c.code + '-' + slug(e.city),
        countryCode: c.code,
        country: c.name,
        region: c.region,
        island: ISLAND_CODES.indexOf(c.code) !== -1,
        city: e.city,
        lat: e.lat,
        lng: e.lng,
        costIndex: index,
        premiumLocation: e.premium !== 1,
        units,
        rents
      });
    });
  }

  // Drivers / teams are taken from the existing public cache so the local
  // test uses the real league roster. They are test identities here, not DB rows.
  let rosterDrivers = [];
  try {
    const pub = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache', 'public-data.json'), 'utf8'));
    const teamName = {};
    (pub.teams || []).forEach((t) => { teamName[t.team_id] = t.team_name || t.team_key || 'Privateer'; });
    rosterDrivers = (pub.drivers || []).map((d, i) => ({
      id: 'driver-' + d.driver_id,
      driverId: d.driver_id,
      name: d.full_name,
      nation: d.nation || '',
      team: teamName[d.team_id] || 'Privateer',
      baseSeries: ((pub.teams || []).find((t) => t.team_id === d.team_id) || {}).series || '',
      gt3Eligible: true,
      gt3Role: 'driver',
      wallet: 2000000
    }));
  } catch (e) {
    console.warn('Could not read cache/public-data.json for the driver list:', e.message);
  }

  // Free agents / drivers not present in the public cache snapshot. GT3 is open
  // to every driver, so include them even before they appear in a race result.
  [
    { driverId: 71, name: 'Lukus Wright', nation: '', team: 'Privateer', baseSeries: '' }
  ].forEach(function (extra) {
    if (!rosterDrivers.some(function (d) { return d.name.toLowerCase() === extra.name.toLowerCase(); })) {
      rosterDrivers.push(Object.assign({
        id: 'driver-' + extra.driverId,
        gt3Eligible: true,
        gt3Role: 'driver',
        wallet: 2000000
      }, extra));
    }
  });

  // GT3 is an open licence: every league driver can race, and any driver can
  // also run a team as a TP. A real TP also gets a racing identity so they can
  // drive as a privateer or for their own team.
  rosterDrivers.unshift({
    id: 'test-principal',
    driverId: null,
    name: 'Test Principal',
    nation: '',
    team: 'Privateer',
    baseSeries: 'GT3',
    gt3Eligible: true,
    gt3Role: 'tp',
    wallet: 25000000
  });

  const seed = {
    version: 1,
    generatedAt: new Date().toISOString(),
    meta: {
      seriesId: 'GT3',
      seriesName: 'BTG GT3',
      season: 2024,
      currentDate: '2024-06-01',
      teamSignupFee: 300000,
      teamRenameFees: { now: 180000, next: 50000 },
      teamSaleDays: 3,
      currency: 'EUR',
      islandCountryCodes: ISLAND_CODES,
      roadLinkedIslands: { GB: ['Europe'], SG: ['Asia'], HK: ['Asia'], MO: ['Asia'], BH: ['Asia'] },
      arrivalRules: { twoDayDaysBefore: 2, oneDayDaysBefore: 1 },
      entryFees: { oneDay: 6500, twoDay: 9500 },
      seasonEntryProducts: {
        pro: { label: 'Pro season entry', price: 83500 },
        bronze: { label: 'Bronze season entry', price: 75000 }
      },
      garageSizes: {
        1: { name: 'Single Bay', juniorSlots: 0 },
        2: { name: 'Double Bay', juniorSlots: 0 },
        3: { name: 'Triple Bay', juniorSlots: 0 },
        4: { name: 'Quad Bay', juniorSlots: 0 },
        8: { name: 'Team HQ', juniorSlots: 4 }
      },
      supportPackages: {
        '1-day': { items: SUPPORT_ONE_DAY, total: sum(SUPPORT_ONE_DAY) },
        '2-day': { items: SUPPORT_TWO_DAY, total: sum(SUPPORT_TWO_DAY) }
      },
      transport: {
        raceToRaceWindowDays: 14,
        roadFactor: 1.22,
        road: { fixed: 1500, perKm: 2.10, maxKm: 4000 },
        sea: { fixed: 4500, perKm: 0.35 },
        air: { fixed: 9500, perKm: 3.20 },
        speeds: { roadKmPerDay: 750, roadBaseDays: 1, seaBaseDays: 10, seaKmPerDay: 700, airBaseDays: 2, airLongDays: 4 },
        islandHandling: 3500
      },
      garageRunningCosts: {
        renewalMonths: 12,
        rate: 0.025,
        items: [
          { key: 'buildingsInsurance', label: 'Buildings and contents insurance', share: 0.4 },
          { key: 'maintenance', label: 'Maintenance and repairs', share: 0.3 },
          { key: 'utilitiesSecurity', label: 'Utilities and security', share: 0.2 },
          { key: 'compliance', label: 'Compliance and inspections', share: 0.1 }
        ]
      },
      carRunningCosts: {
        renewalMonths: 12,
        items: RUNNING_COST_ITEMS.map(function (row) {
          return { key: row[0], label: row[1], min: row[2], max: row[3] };
        })
      },
    },
    cars: CARS,
    carListings: CAR_LISTINGS,
    carListingsDate: LISTINGS_DATE,
    races: RACES,
    f2Races: F2_RACES,
    garageLocations: locations,
    users: [],
    drivers: rosterDrivers,
    teams: [],
    ownedCars: [],
    ownedGarages: [],
    entries: [],
    seasonEntries: [],
    permissionRequests: [],
    gt3Contracts: [],
    transactions: [],
    counters: { team: 0, car: 0, garage: 0, entry: 0, transaction: 0 }
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'gt3-seed.json'), JSON.stringify(seed, null, 2));
  console.log('Wrote', path.join(OUT_DIR, 'gt3-seed.json'));
  console.log('Countries:', countries.length, '| Garage locations:', locations.length, '| Cars:', CARS.length, '| Races:', RACES.length, '| Drivers:', rosterDrivers.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
