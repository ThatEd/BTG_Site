/**
 * Generate the equirectangular world map used by the GT3 garage selector.
 * Source: Natural Earth 1:110m admin-0 countries (public domain).
 * Run: node scripts/build-gt3-world-map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'gt3', 'images', 'world-map.svg');
const URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
const W = 1000;
const H = 500;

const project = ([lng, lat]) => [
  Math.round(((lng + 180) / 360) * W * 10) / 10,
  Math.round(((90 - lat) / 180) * H * 10) / 10
];

function ringToPath(ring) {
  if (!ring || ring.length < 3) return '';
  const pts = ring.map(project);
  let d = '';
  let segment = [];
  let prev = null;
  for (const p of pts) {
    if (prev && Math.abs(p[0] - prev[0]) > W / 2) {
      if (segment.length > 1) d += 'M' + segment.map((q) => q[0] + ' ' + q[1]).join('L') + 'Z';
      segment = [];
    }
    segment.push(p);
    prev = p;
  }
  if (segment.length > 1) d += 'M' + segment.map((q) => q[0] + ' ' + q[1]).join('L') + 'Z';
  return d;
}

function geometryToPath(geom) {
  if (!geom) return '';
  if (geom.type === 'Polygon') {
    return geom.coordinates.map(ringToPath).join('');
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.map((poly) => poly.map(ringToPath).join('')).join('');
  }
  return '';
}

const res = await fetch(URL);
if (!res.ok) throw new Error('HTTP ' + res.status);
const geo = await res.json();

let land = '';
for (const feature of geo.features || []) {
  const d = geometryToPath(feature.geometry);
  if (d) land += '<path d="' + d + '"/>';
}

let grid = '';
for (let lng = -150; lng <= 150; lng += 30) {
  const x = ((lng + 180) / 360) * W;
  grid += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '"/>';
}
for (let lat = -60; lat <= 60; lat += 30) {
  const y = ((90 - lat) / 180) * H;
  grid += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '"/>';
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="World map">
  <title>World map — Natural Earth 1:110m</title>
  <!-- Natural Earth admin-0 countries, public domain. Equirectangular projection. -->
  <rect width="${W}" height="${H}" fill="#08080b"/>
  <g stroke="#ffffff" stroke-opacity="0.035" stroke-width="1">${grid}</g>
  <g fill="#191920" stroke="#2c2c35" stroke-width="0.45" stroke-linejoin="round" fill-rule="evenodd">${land}</g>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="#2c2c35" stroke-width="1"/>
</svg>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, svg);
console.log('Wrote', OUT, (svg.length / 1024).toFixed(0) + 'KB');
