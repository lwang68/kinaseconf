/**
 * Offline verification of the native in-browser DCD parser added to
 * kinaseconf.html (v7-traj-classify-native-dcd path, 2026-05-26).
 *
 * Extracts the two parser functions (dcd_parse, dcd_read_frame) from
 * the HTML and runs them against the AdK DIMS fixture (test_data/trajectory/
 * adk_dims.dcd), which is a 4-atom-counted but ~3.9 MB DCD with multiple
 * frames. Asserts:
 *   - Parser identifies a valid DCD header (no exception thrown)
 *   - Detects atom count > 0
 *   - Detects frame count > 0
 *   - Frame 0 readable: x/y/z arrays match natoms in length, contain finite floats
 *   - Frame 0 first-atom coordinates are physically plausible (|coord| < 1000 Å)
 *
 * Run:  node tests/dcd_parser_offline_verify.js
 */

const fs = require('fs');
const path = require('path');

const HTML = path.resolve(__dirname, '..', 'kinaseconf.html');
const DCD  = path.resolve(__dirname, '..', 'test_data/trajectory/adk_dims.dcd');

if (!fs.existsSync(HTML)) { console.error('MISSING:', HTML); process.exit(2); }
if (!fs.existsSync(DCD))  { console.error('MISSING:', DCD);  process.exit(2); }

const html = fs.readFileSync(HTML, 'utf8');

function extract(name, source) {
  // Find  `function NAME(...) {` then walk braces to matching close.
  const re = new RegExp('function\\s+' + name + '\\b\\s*\\(');
  const m = source.match(re);
  if (!m) throw new Error('cannot find function: ' + name);
  let i = m.index + m[0].length;
  // skip args
  let parenDepth = 1;
  while (i < source.length && parenDepth) {
    if (source[i] === '(') parenDepth++;
    else if (source[i] === ')') parenDepth--;
    i++;
  }
  // skip whitespace + opening `{`
  while (i < source.length && source[i] !== '{') i++;
  if (source[i] !== '{') throw new Error('no body for: ' + name);
  let depth = 1;
  i++;
  const start = i;
  while (i < source.length && depth) {
    const c = source[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return source.slice(m.index, i);
}

// Extract the two DCD functions
const parseSrc = extract('dcd_parse', html);
const readSrc  = extract('dcd_read_frame', html);

// Evaluate them via a Function constructor that returns refs to the local
// declarations — avoids the "already declared" eval/strict mode collision.
const factory = new Function(`
  ${parseSrc}
  ${readSrc}
  return { dcd_parse, dcd_read_frame };
`);
const { dcd_parse, dcd_read_frame } = factory();

let failures = 0;
function expect(cond, msg) {
  if (cond) console.log('  PASS', msg);
  else { console.log('  FAIL', msg); failures++; }
}

console.log('--- DCD parser offline verification ---');
console.log('  fixture:', DCD);

const buf = fs.readFileSync(DCD);
// Convert Buffer to ArrayBuffer (DataView needs ArrayBuffer)
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
console.log('  size:', (buf.length/1024/1024).toFixed(1), 'MB');

let dcd;
try {
  dcd = dcd_parse(ab);
  console.log('  parsed header:', {
    natoms: dcd.natoms, nframes: dcd.nframes,
    little_endian: dcd.little_endian,
    has_extra_block: dcd.has_extra_block,
    has_4d_block: dcd.has_4d_block,
  });
} catch (e) {
  console.error('  FATAL: parse failed:', e.message);
  process.exit(1);
}

expect(dcd.natoms > 0,
       `natoms = ${dcd.natoms} > 0`);
expect(dcd.nframes > 0,
       `nframes = ${dcd.nframes} > 0`);
// AdK has ~3341 atoms (CHARMM AdK fixture)
expect(dcd.natoms > 1000 && dcd.natoms < 10000,
       `natoms in plausible AdK range (got ${dcd.natoms})`);

let f0;
try {
  f0 = dcd_read_frame(dcd, 0);
} catch (e) {
  console.error('  FATAL: read_frame(0) failed:', e.message);
  process.exit(1);
}
expect(f0.x.length === dcd.natoms,
       `frame 0 x array length = ${f0.x.length} (want ${dcd.natoms})`);
expect(f0.y.length === dcd.natoms,
       `frame 0 y array length = ${f0.y.length} (want ${dcd.natoms})`);
expect(f0.z.length === dcd.natoms,
       `frame 0 z array length = ${f0.z.length} (want ${dcd.natoms})`);
let nFinite = 0;
for (let i = 0; i < dcd.natoms; i++) {
  if (isFinite(f0.x[i]) && isFinite(f0.y[i]) && isFinite(f0.z[i])) nFinite++;
}
expect(nFinite === dcd.natoms,
       `all ${dcd.natoms} atoms in frame 0 have finite coords (got ${nFinite})`);

// Read 1st-atom coords; AdK is centered roughly at origin in this fixture
const c0 = { x: f0.x[0], y: f0.y[0], z: f0.z[0] };
console.log('  atom 0 of frame 0:', c0);
expect(Math.abs(c0.x) < 1000 && Math.abs(c0.y) < 1000 && Math.abs(c0.z) < 1000,
       `frame 0 atom 0 coords physically plausible (|coord| < 1000 Å)`);

// Read another frame to make sure we can stride through the DCD without
// drifting offsets.
const mid = Math.floor(dcd.nframes / 2);
let fm;
try {
  fm = dcd_read_frame(dcd, mid);
} catch (e) {
  console.error(`  FATAL: read_frame(${mid}) failed:`, e.message);
  process.exit(1);
}
expect(fm.x.length === dcd.natoms,
       `frame ${mid} x array length matches natoms`);
let nFiniteM = 0;
for (let i = 0; i < dcd.natoms; i++) {
  if (isFinite(fm.x[i])) nFiniteM++;
}
expect(nFiniteM === dcd.natoms,
       `frame ${mid} all-finite check passes`);

// Sanity check: the same atom in two frames should generally be CLOSE but not
// identical (this is a DIMS dynamics trajectory between two endpoints).
const diff = Math.abs(f0.x[0] - fm.x[0]) + Math.abs(f0.y[0] - fm.y[0]) + Math.abs(f0.z[0] - fm.z[0]);
console.log('  atom 0 displacement (frame 0 → frame mid):', diff.toFixed(3), 'Å');

console.log('\n--- summary ---');
if (failures === 0) {
  console.log('ALL CHECKS PASSED');
  process.exit(0);
} else {
  console.log(`${failures} CHECK(S) FAILED`);
  process.exit(1);
}
