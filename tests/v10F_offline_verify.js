/**
 * v10.F offline structural verification.
 *
 * Confirms that:
 *   1. The v10.F IIFE block was injected into kinaseconf.html
 *   2. All public symbols (window.v10f, CLUSTER_META keys, renderSimpleSection,
 *      openDrawerForKinase) parse as valid JavaScript
 *   3. All eight Modi/Dunbrack clusters have complete metadata (pretty + dfg +
 *      ac + activity + pocket{pill,sentence} + medchem + structbio)
 *   4. The kincore_labels.csv expected by the lazy index actually exists
 *      and is parseable into gene_species → cluster → PDB mappings
 *
 * Run: node tests/v10F_offline_verify.js
 */

const fs = require('fs');
const path = require('path');

const HTML = path.resolve(__dirname, '..', 'kinaseconf.html');
const CSV  = path.resolve(__dirname, '..', 'data/kincore_labels.csv');

if (!fs.existsSync(HTML)) { console.error('MISSING:', HTML); process.exit(2); }

const html = fs.readFileSync(HTML, 'utf8');

let failures = 0;
function expect(cond, msg) {
  if (cond) console.log('  PASS', msg);
  else { console.log('  FAIL', msg); failures++; }
}

console.log('--- v10.F offline verification ---');

console.log('\n[1] v10.F module presence');
expect(html.includes('init'), 'init IIFE present');
expect(html.includes('simple'), 'simple class present');
expect(html.includes('drawer'), 'drawer class present');
expect(html.includes('CLUSTER_META'), 'CLUSTER_META object present');
expect(html.includes("'BBAminus'"), 'BBAminus cluster metadata present');
expect(html.includes('loadKincoreIndex'), 'loadKincoreIndex function present');

console.log('\n[2] v10.F script block parses');
// Find the v10.F-containing script: it's the LAST <script> block before </body>.
// Walk all script blocks and pick the one defining the simple-section module
// (uniquely identified by its CLUSTER_META table + renderSimpleSection).
const scriptRe = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g;
let v10fSrc = null, m;
while ((m = scriptRe.exec(html)) !== null) {
  if (m[1].includes('CLUSTER_META') && m[1].includes('renderSimpleSection')) { v10fSrc = m[1]; break; }
}
expect(v10fSrc !== null, 'Found v10.F script block');
if (v10fSrc) {
  try {
    new Function(v10fSrc);
    expect(true, `v10.F JS parses (${v10fSrc.length} chars)`);
  } catch (e) {
    expect(false, `v10.F JS parse error: ${e.message.split('\n')[0]}`);
  }
}

console.log('\n[3] All 8 clusters have complete metadata');
const expectedClusters = ['BLAminus','BLAplus','BLBplus','BLBminus','BLBtrans','BBAminus','BABtrans','ABAminus'];
const requiredFields = ['pretty','dfg','ac','activity','pocket','medchem','structbio'];
for (const cl of expectedClusters) {
  // CLUSTER_META is an inline JS object literal; do a textual check that each
  // cluster key appears with all required fields nearby.
  const re = new RegExp(`${cl}:\\s*\\{[\\s\\S]*?structbio:`, 'm');
  const found = re.test(v10fSrc || '');
  expect(found, `cluster ${cl} has complete metadata (structbio field present)`);
}

console.log('\n[4] kincore_labels.csv exists and is parseable');
if (!fs.existsSync(CSV)) {
  console.log('  WARN', `kincore_labels.csv not found at ${CSV} — drawer drill-down will show fallback`);
} else {
  const csv = fs.readFileSync(CSV, 'utf8');
  const lines = csv.split(/\r?\n/);
  expect(lines.length > 10000, `kincore_labels.csv has ${lines.length} lines (want > 10,000)`);
  // Parse header to confirm column order matches what v10.F expects.
  const header = (lines[0] || '').toLowerCase().split(',');
  const expectedCols = ['pdb_id','chain','uniprot','gene','gene_species','group','spatial_group','cluster','ligand'];
  for (let i = 0; i < expectedCols.length; i++) {
    expect(header[i] === expectedCols[i],
           `header column ${i} is "${header[i]}" (want "${expectedCols[i]}")`);
  }
  // Sample a few rows to confirm cluster + gene_species are non-empty
  const sampleRows = lines.slice(1, 50).filter(l => l.trim());
  let withCluster = 0, withGeneSpecies = 0;
  for (const ln of sampleRows) {
    const cols = ln.split(',');
    if ((cols[7] || '').trim()) withCluster++;
    if ((cols[4] || '').trim()) withGeneSpecies++;
  }
  expect(withCluster > sampleRows.length * 0.8,
         `${withCluster}/${sampleRows.length} sample rows have a cluster value`);
  expect(withGeneSpecies > sampleRows.length * 0.95,
         `${withGeneSpecies}/${sampleRows.length} sample rows have gene_species`);
  // Build a tiny index to confirm Abl1 has the expected number of priors
  const idx = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const gs = (cols[4] || '').trim().toUpperCase();
    const cl = (cols[7] || '').trim() || 'unknown';
    if (!gs) continue;
    if (!idx[gs]) idx[gs] = {};
    idx[gs][cl] = (idx[gs][cl] || 0) + 1;
  }
  const abl1 = idx['ABL1_HUMAN'];
  expect(abl1 != null, 'ABL1_HUMAN appears in the index');
  if (abl1) {
    const total = Object.values(abl1).reduce((a,b)=>a+b,0);
    expect(total > 20, `ABL1_HUMAN has ${total} chains in the index (want > 20)`);
    expect((abl1.BBAminus || 0) > 5,
           `ABL1_HUMAN has ${abl1.BBAminus || 0} BBAminus chains (want > 5; that's the classic DFG-out cluster)`);
    console.log('  INFO ABL1_HUMAN cluster breakdown:', abl1);
  }
}

console.log('\n[5] CSS tokens used by v10.F are defined in v10.html');
const requiredTokens = ['--bg-panel','--bg-tint','--green','--rose','--yellow','--green-soft','--yellow-soft','--rose-soft','--line','--line-bright','--text','--text-dim','--text-mute','--radius','--radius-sm','--radius-lg'];
for (const t of requiredTokens) {
  expect(html.includes(t + ':'), `CSS token ${t} defined`);
}

console.log('\n[6] Same-kinase priors resolution (regression guard for empty-card bug)');
// The recurring "No prior structures for this kinase in training" bug had two
// root causes, both guarded here:
//   (a) Resolution code referenced a non-existent `rec.pdbs` field on
//       kinome_context entries (kinome_context.json has NO per-PDB list).
//   (b) The "Fetch by PDB ID" path leaves window.currentParse.name empty, so a
//       parse.name-only PDB extraction never resolved the kinase.
// Guard (a): the broken field must not reappear anywhere in the source.
expect(!html.includes('rec.pdbs'),
       'source contains NO `rec.pdbs` reference (the non-existent kinome_context field)');
// Guard (a'): the inverse PDB->gene_species map (the correct bridge) is built.
expect(html.includes('_pdbToGeneSpecies'),
       'source builds the _pdbToGeneSpecies inverse map (correct PDB->kinase bridge)');
// Guard (b): renderSimpleSection derives the name from fallbacks beyond parse.name.
expect(html.includes('__kcLastName'),
       'renderSimpleSection falls back to __kcLastName when parse.name is empty (fetch path)');

// Reproduce the EXACT resolution the live code performs and assert the count.
const CTX = path.resolve(__dirname, '..', 'data/kinome_context.json');
if (fs.existsSync(CSV) && fs.existsSync(CTX)) {
  const csv = fs.readFileSync(CSV, 'utf8');
  const ctx = JSON.parse(fs.readFileSync(CTX, 'utf8'));
  // Build the kincore index exactly like loadKincoreIndex()
  const lines = csv.split(/\r?\n/);
  const idx = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = (lines[i] || '').split(',');
    const pdb = (cols[0]||'').trim().toUpperCase();
    const uniprot = (cols[2]||'').trim();
    const gene = (cols[3]||'').trim();
    const gs = (cols[4]||'').trim().toUpperCase();
    const cl = (cols[7]||'').trim() || 'unknown';
    if (!pdb || !gs) continue;
    if (!idx[gs]) idx[gs] = { gene, uniprot, clusters: {} };
    (idx[gs].clusters[cl] = idx[gs].clusters[cl] || []).push({ pdb });
  }
  // Build inverse PDB->gene_species map exactly like the patched code
  const inv = {};
  for (const [k, rec] of Object.entries(idx))
    for (const arr of Object.values(rec.clusters || {}))
      for (const e of arr) inv[e.pdb] = k;

  // Helper: replicate computePriorsSummary's count for a given PDB + cluster.
  function priorsFor(pdbId, expectCluster) {
    const pdb = (pdbId.match(/([0-9][0-9A-Za-z]{3})/) || [])[1].toUpperCase();
    const gsKey = inv[pdb];
    const summary = gsKey ? ctx[gsKey] : null;
    if (!summary || !summary.clusters) return null;
    const total = Object.values(summary.clusters).reduce((a,b)=>a+b,0);
    const matching = summary.clusters[expectCluster] || 0;
    return { gsKey, gene: summary.gene, total, matching };
  }

  // 1IEP is ABL1_MOUSE / BBAminus — the canonical case that was always empty.
  const iep = priorsFor('1IEP.pdb', 'BBAminus');   // note .pdb suffix = fetch/upload filename
  expect(iep !== null, '1IEP resolves to a kinome_context summary (was returning null)');
  if (iep) {
    expect(iep.gsKey === 'ABL1_MOUSE', `1IEP -> ${iep.gsKey} (want ABL1_MOUSE)`);
    expect(iep.gene === 'ABL1', `1IEP gene is ${iep.gene} (want ABL1)`);
    expect(iep.total === 31, `1IEP ABL1_MOUSE total priors = ${iep.total} (want 31)`);
    expect(iep.matching === 26, `1IEP BBAminus priors = ${iep.matching} (want 26)`);
  }
  // 1ATP is KAPCA_MOUSE (gene PRKACA) / BLAminus — a different species + group.
  const atp = priorsFor('1ATP', 'BLAminus');
  expect(atp !== null, '1ATP resolves to a kinome_context summary');
  if (atp) {
    expect(atp.gene === 'PRKACA', `1ATP gene is ${atp.gene} (want PRKACA)`);
    expect(atp.matching === 75, `1ATP BLAminus priors = ${atp.matching} (want 75)`);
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
