/**
 * v10.I offline structural verification — manuscript-format Methods + Validation tabs.
 *
 * Confirms that:
 *   1. The manuscript wrapper + section IDs are in kinaseconf.html
 *   2. SVG figures (pipeline flowchart, motif anatomy) are inline in Methods
 *   3. The v10.I JS figure-rendering module parses cleanly
 *   4. All 14 v4 / v9 / v10 legacy validation slot DIVs survived the rewrite
 *      (so the existing render modules still populate them)
 *   5. The four figure slot DIVs that v10.I JS fills are present
 *   6. Manuscript CSS classes (.manuscript, .ms-section, .ms-figure, etc.) defined
 *
 * Run: node tests/v10I_offline_verify.js
 */
const fs = require('fs');
const path = require('path');

const HTML = path.resolve(__dirname, '..', 'kinaseconf.html');
if (!fs.existsSync(HTML)) { console.error('MISSING:', HTML); process.exit(2); }
const html = fs.readFileSync(HTML, 'utf8');

let failures = 0;
function expect(cond, msg) {
  if (cond) console.log('  PASS', msg);
  else { console.log('  FAIL', msg); failures++; }
}

console.log('--- v10.I offline verification ---');

console.log('\n[1] Manuscript wrapper + section IDs');
expect(/<div class="manuscript">/.test(html),
       '<div class="manuscript"> wrapper present');
// Methods sections (post-cleanup: 5 sections; Section 5 = Scope & Limitations)
for (const id of ['ms-1','ms-2','ms-3','ms-4','ms-5']) {
  expect(html.includes(`id="${id}"`), `Methods section ${id} present`);
}
// Validation sections (post-cleanup: 5 sections; Section 5 = Additional diagnostics)
for (const id of ['vs-1','vs-2','vs-3','vs-4','vs-5']) {
  expect(html.includes(`id="${id}"`), `Validation section ${id} present`);
}
// Removed sections should NOT be present
expect(!html.includes(`id="ms-6"`), 'Methods Section 6 removed (folded into Scope & Limitations)');
expect(!html.includes(`id="vs-6"`), 'Validation Section 6 removed (folded into Additional diagnostics)');
expect(!html.includes(`id="vs-7"`), 'Validation Section 7 removed (folded into Additional diagnostics)');

console.log('\n[2] Methods tab inline SVG figures');
expect(html.includes('id="fig-pipeline"'),
       'Figure 1 (pipeline flowchart) wrapper present');
expect(html.includes('id="fig-pipeline-title"'),
       'Figure 1 SVG <title> tag present (accessibility)');
expect(html.includes('id="fig-motif"'),
       'Figure 2 (motif anatomy + features) wrapper present');
expect(html.includes('id="fig-motif-title"'),
       'Figure 2 SVG <title> tag present');

console.log('\n[3] Validation tab figure slots');
for (const slot of ['vs-fig-external-svg','vs-fig-family-svg','vs-fig-fda-confusion-svg','vs-fig-calibration-svg']) {
  expect(html.includes(`id="${slot}"`), `Figure slot ${slot} present`);
}

console.log('\n[4] All 14 legacy validation slot DIVs preserved');
for (const slot of ['validation-summary','validation-external','validation-temporal',
                    'validation-cryoem','validation-kinome-census','validation-kfold',
                    'validation-calibration','validation-family','validation-fda',
                    'validation-fda-stratified','validation-klifs','validation-perturbation',
                    'validation-resolution','validation-ablation','validation-status']) {
  expect(html.includes(`id="${slot}"`), `Legacy slot ${slot} survived rewrite`);
}

console.log('\n[5] v10.I JS module parses');
const reScript = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g;
let m, v10iSrc = null;
while ((m = reScript.exec(html)) !== null) {
  if (m[1].includes('validation_figures_init')) { v10iSrc = m[1]; break; }
}
expect(v10iSrc !== null, 'Found v10.I figure-rendering script block');
if (v10iSrc) {
  try {
    new Function(v10iSrc);
    expect(true, `v10.I JS parses (${v10iSrc.length} chars)`);
  } catch (e) {
    expect(false, `v10.I JS parse error: ${e.message.split('\n')[0]}`);
  }
  // All 4 render functions present
  for (const fn of ['renderExternalChart','renderFamilyChart','renderConfusionHeatmap','renderCalibration']) {
    expect(v10iSrc.includes(`function ${fn}`),
           `v10.I has function ${fn}`);
  }
}

console.log('\n[6] Manuscript CSS classes defined');
for (const cls of ['.manuscript','.ms-section','.ms-figure','.ms-detail','.ms-table','.ms-lead','.ms-abstract']) {
  expect(html.includes(`${cls} {`) || html.includes(`${cls} `),
         `CSS class ${cls} defined`);
}

console.log('\n[7] Required upstream JSONs exist (for SVG renderers to consume)');
for (const p of [
  '../data/external_validation_consolidated.json',
  '../data/fda_inhibitor_validation_stratified_hmmer.json',
  '../data/calibration.json',
]) {
  const abs = path.resolve(__dirname, p);
  if (fs.existsSync(abs)) {
    let json;
    try { json = JSON.parse(fs.readFileSync(abs, 'utf8')); }
    catch (e) { expect(false, `${path.basename(p)} parse error`); continue; }
    expect(typeof json === 'object', `${path.basename(p)} loads as object`);
  } else {
    console.log('  SKIP', `${path.basename(p)} not on disk (figure will show no-data message)`);
  }
}

console.log('\n[8] Old non-manuscript v4 ".page-head" markup gone from Methods + Validation');
// The old Methods tab used <h3 class="subsection">; the rewrite uses <h3> inside <section class="ms-section">
const methodsMatch = html.match(/<div id="tab-methods"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
if (methodsMatch) {
  const block = methodsMatch[0];
  expect(!block.includes('class="subsection"'),
         'Methods tab no longer uses old class="subsection" markup');
}

console.log('\n--- summary ---');
if (failures === 0) {
  console.log('ALL CHECKS PASSED');
  process.exit(0);
} else {
  console.log(`${failures} CHECK(S) FAILED`);
  process.exit(1);
}
