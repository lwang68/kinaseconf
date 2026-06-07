/**
 * v10.D offline render verification.
 *
 * Loads the same JSON artefacts the browser-side IIFE consumes, applies the
 * identical reducers, and asserts that the expected headline numbers + table
 * rows all surface. Runs in pure Node — no browser, no Playwright, no HTTP
 * server needed. Catches the most common failure modes:
 *   - JSON shape drift (key renames, nesting changes)
 *   - Aggregator off-by-one on totals
 *   - Pfam-class label mapping
 *   - AF cluster DFG-in/out classification logic
 *
 * Run:  node tests/v10D_offline_verify.js
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const RCSB = path.join(root, 'data/all_rcsb_kinome_census.json');
const AF   = path.join(root, 'data/af_kinome_census.json');

function load(p) {
  if (!fs.existsSync(p)) { console.error('MISSING:', p); process.exit(2); }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

const rcsb = load(RCSB);
const af   = load(AF);

let failures = 0;
function expect(cond, msg) {
  if (cond) { console.log('  PASS', msg); }
  else      { console.log('  FAIL', msg); failures++; }
}

console.log('--- v10.D offline render verification ---');

console.log('\n[1] RCSB headline numbers (read from _meta)');
const rm = rcsb._meta;
expect(rm.n_pdbs_in_set === 7669, `n_pdbs_in_set = ${rm.n_pdbs_in_set} (want 7669)`);
// 2026-05-26 update: counts changed slightly after PF07714 union-anchoring
// (script 22 now anchors PF07714 directly instead of fallback). Old values
// were 11,435 / 9,753; new are 11,457 / 9,786 (+22 / +33).
expect(rm.n_chains_classified === 11457, `n_chains_classified = ${rm.n_chains_classified} (want 11457)`);
expect(rm.n_filtered_chains === 9786, `n_filtered_chains = ${rm.n_filtered_chains} (want 9786)`);
expect(rm.n_potentially_multi_domain_pdbs === 922, `n_potentially_multi_domain_pdbs = ${rm.n_potentially_multi_domain_pdbs} (want 922)`);
// Old known_limitation_PF07714_anchoring renamed to _obsolete_… on 2026-05-26
// after the limitation was resolved. The new key contains a 'pf07714_anchoring'
// status string instead.
expect(typeof rm.pf07714_anchoring === 'string',
       'pf07714_anchoring meta is a string (limitation resolved 2026-05-26)');
expect(typeof rm.known_limitation_PF07714_anchoring === 'undefined',
       'known_limitation_PF07714_anchoring is no longer present (renamed to _obsolete_…)');

console.log('\n[2] RCSB by_family reducer (same as family_rows)');
const fam = rcsb.by_family;
expect(typeof fam === 'object' && Object.keys(fam).length > 0,
       `by_family has ${Object.keys(fam).length} families`);
const famAgg = Object.entries(fam).map(([f, counts]) => {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { f, total, out: counts.DFGout || 0 };
}).sort((a, b) => b.total - a.total);
console.log('  top 3 families:', famAgg.slice(0, 3).map(x => `${x.f}=${x.total}`).join(' '));
// The CMGC family (CDKs + GSK3 + MAPKs + CK2 + CLK + DYRK) is by far the
// most populous in the PDB — must be in the top 2 of by_family totals.
const top2 = new Set(famAgg.slice(0, 2).map(x => x.f));
expect(top2.has('CMGC'), 'CMGC family is in top 2 by total chain count');
// TYR should be in top 4 (Abl, Src, EGFR, BTK, JAK clusters)
const top4 = new Set(famAgg.slice(0, 4).map(x => x.f));
expect(top4.has('TYR'), 'TYR family is in top 4 by total chain count');

console.log('\n[3] RCSB by_pfam_class — Tyr higher DFG-out fraction than Ser/Thr');
const pf = rcsb.by_pfam_class;
expect(pf.PF00069 && pf.PF07714, 'both PF00069 and PF07714 keys present');
const pfRate = (k) => {
  const c = pf[k];
  const t = Object.values(c).reduce((a, b) => a + b, 0);
  return { rate: (c.DFGout || 0) / t, total: t, out: c.DFGout || 0 };
};
const stRate = pfRate('PF00069');
const tyrRate = pfRate('PF07714');
console.log(`  PF00069 (Ser/Thr): ${stRate.total} chains, DFGout ${stRate.out} (${(100*stRate.rate).toFixed(1)}%)`);
console.log(`  PF07714 (Tyr):     ${tyrRate.total} chains, DFGout ${tyrRate.out} (${(100*tyrRate.rate).toFixed(1)}%)`);
expect(tyrRate.rate > stRate.rate,
       `PF07714 DFG-out fraction (${(100*tyrRate.rate).toFixed(1)}%) > PF00069 (${(100*stRate.rate).toFixed(1)}%)`);

console.log('\n[4] RCSB by_resolution_bin — sub-2.0Å bin populated');
const res = rcsb.by_resolution_bin;
expect(res['<2.0A'] && Object.values(res['<2.0A']).reduce((a, b) => a + b, 0) > 1000,
       'sub-2.0Å bin has > 1000 chains');

console.log('\n[5] RCSB by_cluster — BLAminus dominant');
const cl = rcsb.by_cluster;
const clTotal = Object.values(cl).reduce((a, b) => a + b, 0);
expect(cl.BLAminus > clTotal * 0.40,
       `BLAminus = ${cl.BLAminus} / ${clTotal} = ${(100*cl.BLAminus/clTotal).toFixed(1)}% (want > 40%)`);

console.log('\n[6] RCSB klifs_agreement_by_stratum — in_training populated, not_in_training empty (the rigor point)');
const ks = rcsb.klifs_agreement_by_stratum;
expect(ks.in_training.n_klifs_comparable > 0,
       `in_training n_klifs_comparable = ${ks.in_training.n_klifs_comparable} > 0`);
expect(ks.not_in_training.n_klifs_comparable === 0,
       `not_in_training n_klifs_comparable = ${ks.not_in_training.n_klifs_comparable} === 0 (KLIFS overlaps training set entirely)`);

console.log('\n[7] AF headline');
const am = af._meta;
expect(am.n_kinases_classified === 423, `n_kinases_classified = ${am.n_kinases_classified} (want 423)`);

console.log('\n[8] AF cluster distribution — DFG-in dominant (BLAminus most populous)');
const ac = af.by_cluster;
const acTotal = Object.values(ac).reduce((a, b) => a + b, 0);
// Replicates the % computation in the v10.D AF card: DFG-out = BBA* + BABtrans
const acDfgIn = Object.entries(ac)
  .filter(([k, _]) => !k.startsWith('BBA') && k !== 'BABtrans' && k !== '')
  .reduce((a, [, v]) => a + v, 0);
const acPct = Math.round(100 * acDfgIn / acTotal);
console.log(`  AF total clustered: ${acTotal}, DFG-in: ${acDfgIn} (${acPct}%)`);
expect(acPct >= 80,
       `AF DFG-in fraction = ${acPct}% (want >= 80% — AF strongly favours active state)`);
expect(ac.BLAminus > acTotal * 0.50,
       `AF BLAminus = ${ac.BLAminus} / ${acTotal} = ${(100*ac.BLAminus/acTotal).toFixed(1)}% (want > 50%)`);

console.log('\n[9] AF by_plddt_tier — high-confidence motif fraction');
const ap = af.by_plddt_tier;
let total = 0, hi = 0;
for (const [tier, counts] of Object.entries(ap)) {
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  total += n;
  if (tier === 'very_high' || tier === 'confident') hi += n;
}
const hiPct = Math.round(100 * hi / total);
console.log(`  AF total with pLDDT tier: ${total}, high tier (>=70): ${hi} (${hiPct}%)`);
expect(total > 400, `AF total tier-classified = ${total} > 400`);
expect(hiPct > 50 && hiPct < 80,
       `AF high-pLDDT fraction = ${hiPct}% (expect 50–80% — many models in "confident" tier, fewer in "very_high")`);

console.log('\n--- summary ---');
if (failures === 0) {
  console.log('ALL CHECKS PASSED');
  process.exit(0);
} else {
  console.log(`${failures} CHECK(S) FAILED`);
  process.exit(1);
}
