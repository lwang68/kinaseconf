/**
 * v10.G offline verification — expanded FDA validation pipeline.
 *
 * Confirms that:
 *   1. The v10.G IIFE (`fda_stratified_init`) is in kinaseconf.html
 *   2. The expanded-FDA JSON path is in V4_PATHS.fda (with fallback to legacy)
 *   3. If the expanded JSON exists on disk, its schema matches what v10.G + v4
 *      renderers expect:
 *        - n_drugs_per_pdb, n_correct_per_pdb, overall_agreement_per_pdb
 *        - n_drug_target_pairs, n_drug_target_pairs_correct, per_pair_agreement
 *        - by_type, by_target_family, per_drug
 *   4. If the stratified JSON exists, its schema is intact:
 *        - by_target_family, per_drug_target, disagreement_confusion, headline
 *
 * Skips the schema checks (with a warning) if the data file is not present.
 */

const fs = require('fs');
const path = require('path');

const HTML       = path.resolve(__dirname, '..', 'kinaseconf.html');
const EXPANDED   = path.resolve(__dirname, '..', 'data/fda_inhibitor_validation_expanded.json');
const STRATIFIED = path.resolve(__dirname, '..', 'data/fda_inhibitor_validation_stratified.json');
// v10.H — HMMER-anchored variant (preferred over v10.G regex when present)
const EXPANDED_HMMER   = path.resolve(__dirname, '..', 'data/fda_inhibitor_validation_expanded_hmmer.json');
const STRATIFIED_HMMER = path.resolve(__dirname, '..', 'data/fda_inhibitor_validation_stratified_hmmer.json');

if (!fs.existsSync(HTML)) { console.error('MISSING:', HTML); process.exit(2); }

const html = fs.readFileSync(HTML, 'utf8');
let failures = 0;
function expect(cond, msg) {
  if (cond) console.log('  PASS', msg);
  else { console.log('  FAIL', msg); failures++; }
}

console.log('--- v10.G offline verification ---');

console.log('\n[1] v10.G module presence');
expect(html.includes('fda_stratified_init'),
       'fda_stratified_init IIFE present');
expect(html.includes('validation-fda-stratified'),
       'validation-fda-stratified DIV slot present');
expect(html.includes('fda_inhibitor_validation_expanded.json'),
       'V4_PATHS.fda prefers expanded JSON');
expect(html.includes('fda_inhibitor_validation_stratified.json'),
       'v10.G reads stratified JSON');

console.log('\n[2] v10.G script block parses');
const reG = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g;
let v10gSrc = null, m;
while ((m = reG.exec(html)) !== null) {
  if (m[1].includes('fda_stratified_init')) { v10gSrc = m[1]; break; }
}
expect(v10gSrc !== null, 'Found v10.G script block');
if (v10gSrc) {
  try { new Function(v10gSrc); expect(true, `v10.G JS parses (${v10gSrc.length} chars)`); }
  catch (e) { expect(false, `v10.G JS parse error: ${e.message.split('\n')[0]}`); }
}

console.log('\n[3] Expanded FDA JSON schema (when present)');
if (!fs.existsSync(EXPANDED)) {
  console.log('  SKIP  fda_inhibitor_validation_expanded.json not present on disk');
} else {
  let exp;
  try { exp = JSON.parse(fs.readFileSync(EXPANDED, 'utf8')); }
  catch (e) { console.log('  FAIL  expanded JSON malformed:', e.message); failures++; }
  if (exp) {
    expect(typeof exp.n_drugs_per_pdb === 'number',
           `n_drugs_per_pdb is a number (${exp.n_drugs_per_pdb})`);
    expect(typeof exp.n_correct_per_pdb === 'number',
           `n_correct_per_pdb is a number (${exp.n_correct_per_pdb})`);
    expect(typeof exp.overall_agreement_per_pdb === 'number',
           `overall_agreement_per_pdb is a number (${exp.overall_agreement_per_pdb})`);
    expect(typeof exp.n_drug_target_pairs === 'number',
           `n_drug_target_pairs is a number (${exp.n_drug_target_pairs})`);
    expect(typeof exp.per_pair_agreement === 'number',
           `per_pair_agreement is a number (${exp.per_pair_agreement})`);
    expect(Array.isArray(exp.by_type) && exp.by_type.length > 0,
           `by_type has ${exp.by_type?.length || 0} entries`);
    expect(Array.isArray(exp.by_target_family),
           `by_target_family array present (${exp.by_target_family?.length || 0} entries)`);
    expect(Array.isArray(exp.per_drug) && exp.per_drug.length > 0,
           `per_drug has ${exp.per_drug?.length || 0} rows`);
    // Sanity checks on scale of the expansion
    expect(exp.n_drugs_per_pdb > 100,
           `expanded n_drugs_per_pdb > 100 (got ${exp.n_drugs_per_pdb}; want >>30 from old curated set)`);
    expect(exp.n_drug_target_pairs >= 40,
           `n_drug_target_pairs >= 40 unique pairs (got ${exp.n_drug_target_pairs})`);
    // Sanity check the per_pair number is reasonable
    expect(exp.per_pair_agreement >= 0.80,
           `per_pair_agreement >= 80% (got ${(100*exp.per_pair_agreement).toFixed(1)}%; below this would be a regression)`);
  }
}

console.log('\n[4] Stratified JSON schema (when present)');
if (!fs.existsSync(STRATIFIED)) {
  console.log('  SKIP  fda_inhibitor_validation_stratified.json not yet on disk');
} else {
  let strat;
  try { strat = JSON.parse(fs.readFileSync(STRATIFIED, 'utf8')); }
  catch (e) { console.log('  FAIL  stratified JSON malformed:', e.message); failures++; }
  if (strat) {
    expect(Array.isArray(strat.by_target_family),
           `by_target_family present (${strat.by_target_family.length} families)`);
    expect(Array.isArray(strat.per_drug_target),
           `per_drug_target array present (${strat.per_drug_target.length} pairs)`);
    expect(Array.isArray(strat.disagreement_confusion),
           `disagreement_confusion array present (${strat.disagreement_confusion.length} disagreement cells)`);
    expect(strat.headline && typeof strat.headline.per_pdb_correct === 'number',
           'headline.per_pdb_correct present');
    expect(strat.headline && typeof strat.headline.per_pair_correct === 'number',
           'headline.per_pair_correct present');
  }
}

console.log('\n[5] v10.H HMMER-anchored variant (preferred when present)');
if (!fs.existsSync(EXPANDED_HMMER)) {
  console.log('  SKIP  fda_inhibitor_validation_expanded_hmmer.json not on disk');
} else {
  let exp;
  try { exp = JSON.parse(fs.readFileSync(EXPANDED_HMMER, 'utf8')); }
  catch (e) { console.log('  FAIL  HMMER expanded JSON malformed:', e.message); failures++; }
  if (exp) {
    expect(exp._meta && typeof exp._meta.anchoring_method === 'string'
           && exp._meta.anchoring_method.indexOf('HMMER') >= 0,
           `HMMER variant has anchoring_method meta key (${exp._meta?.anchoring_method?.slice(0, 60)})`);
    expect(typeof exp.n_drugs_per_pdb === 'number' && exp.n_drugs_per_pdb >= 200,
           `HMMER n_drugs_per_pdb >= 200 (got ${exp.n_drugs_per_pdb})`);
    expect(typeof exp.overall_agreement_per_pdb === 'number',
           `HMMER overall_agreement_per_pdb is a number (${(100*exp.overall_agreement_per_pdb).toFixed(1)}%)`);
    expect(typeof exp.per_pair_agreement === 'number'
           && exp.per_pair_agreement >= 0.90,
           `HMMER per_pair_agreement >= 90% (got ${(100*exp.per_pair_agreement).toFixed(1)}%)`);
    expect(exp._meta && typeof exp._meta.n_hmmer_anchor_used === 'number',
           `n_hmmer_anchor_used reported (${exp._meta?.n_hmmer_anchor_used})`);
    // HMMER should improve the per-PDB number over regex. Compare if both present.
    if (fs.existsSync(EXPANDED)) {
      try {
        const regex = JSON.parse(fs.readFileSync(EXPANDED, 'utf8'));
        const dPerPdb = exp.overall_agreement_per_pdb - regex.overall_agreement_per_pdb;
        console.log(`  INFO  HMMER vs regex per-PDB: ${(100*exp.overall_agreement_per_pdb).toFixed(1)}% vs ${(100*regex.overall_agreement_per_pdb).toFixed(1)}%, Δ=${(100*dPerPdb).toFixed(1)} pp`);
        expect(dPerPdb >= 0, `HMMER per-PDB rate >= regex (Δ=${(100*dPerPdb).toFixed(1)} pp)`);
      } catch (e) { /* skip comparison */ }
    }
  }
}

if (!fs.existsSync(STRATIFIED_HMMER)) {
  console.log('  SKIP  fda_inhibitor_validation_stratified_hmmer.json not on disk');
} else {
  let strat;
  try { strat = JSON.parse(fs.readFileSync(STRATIFIED_HMMER, 'utf8')); }
  catch (e) { console.log('  FAIL  HMMER stratified malformed:', e.message); failures++; }
  if (strat) {
    expect(Array.isArray(strat.by_target_family),
           `HMMER stratified by_target_family present (${strat.by_target_family?.length || 0} families)`);
    expect(Array.isArray(strat.disagreement_confusion),
           `HMMER stratified disagreement_confusion present (${strat.disagreement_confusion?.length || 0} cells)`);
    expect(Array.isArray(strat.anchor_source_breakdown),
           `HMMER stratified anchor_source_breakdown present`);
  }
}

console.log('\n--- summary ---');
if (failures === 0) {
  console.log('ALL CHECKS PASSED');
  process.exit(0);
} else {
  console.log(`${failures} CHECK(S) FAILED`);
  process.exit(1);
}
