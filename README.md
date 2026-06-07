# KinaseConf

**A single-file, in-browser classifier for the DFG conformational state of protein kinases.**

### ▶ [Try the live demo](https://lwang68.github.io/kinaseconf/kinaseconf.html)

No install — runs entirely in your browser at
**<https://lwang68.github.io/kinaseconf/kinaseconf.html>**

KinaseConf takes a kinase structure — a PDB/mmCIF file, an RCSB PDB ID, or a
UniProt/gene name (fetched from the AlphaFold DB) — and reports whether the
activation loop is in a **DFG-in**, **DFG-out**, or **DFG-inter** conformation,
together with the Modi/Dunbrack spatial cluster, a calibrated confidence score,
and a type-II ("back-pocket") druggability estimate. Everything runs locally in
the browser; structures you load are parsed client-side and never uploaded.

The whole application is one self-contained HTML file. There is no build step,
no server, and no account.

---

## Quick start

Because the app fetches its model and data files with `fetch()`, it must be
served over HTTP (opening the file directly with `file://` will block those
requests). From the repository root:

```bash
# Python 3 (any platform)
python -m http.server 8753
```

then open **<http://localhost:8753/kinaseconf.html>**.

Any static file server works equally well (`npx serve`, `php -S`, nginx, etc.).

### Try it

- Click any **example** in the left rail (e.g. `1IEP` — Abl·imatinib, DFG-out).
- Type a **PDB ID** (`1ATP`, `3GVU`, …) and press *Fetch*.
- Type a **UniProt accession or gene** (`P00519`, `ABL1`) to pull the AlphaFold
  model.
- Drag in a local **`.pdb` / `.cif`** file.

The other tabs cover **Batch** (classify many structures → one CSV),
**Compare** (diff two structures side by side), **Trajectory** (track the DFG
state frame-by-frame across a multi-model PDB or DCD), and the **Benchmarks /
Validation / Methods** reference documentation. Batch, Compare, and Trajectory
each have a *Load example* button that runs a curated set of real public
structures so you can see the full output at a glance.

---

## How it works

For each kinase chain, KinaseConf locates the four conserved catalytic anchors —
the β3 lysine, the αC glutamate, the HRD aspartate, and the DFG
aspartate–phenylalanine–glycine triad — via a sequence motif search anchored to
the KLIFS 85-residue pocket alignment. From these it computes a geometric
feature vector (inter-anchor distances, backbone/χ torsions, motif-centroid
offsets) and classifies the state with two complementary layers:

1. **A small multilayer perceptron** (16→32→32→8, ReLU, softmax over the eight
   Modi/Dunbrack clusters), exported to ONNX and run in WebAssembly via
   ONNX Runtime Web. The raw softmax outputs are well-calibrated as shipped
   (expected calibration error **0.0071** on the training set), so the reported
   probabilities can be read as approximate empirical frequencies.

2. **Three independent, published rule-based criteria** — Vijayan *et al.* 2015
   (DFG-out distances), Modi & Dunbrack 2019 (spatial + Ramachandran cluster
   nomenclature), and Möbitz 2015 (pseudo-torsion) — evaluated separately so the
   call can be inspected. The reported DFG state is the consensus across the
   three; the cluster label is the MLP argmax. Disagreement contributes a
   confidence penalty.

These criteria are independent reimplementations of openly published
algorithms; no proprietary code or commercial database content is bundled.

---

## Validation

All numbers below are reproduced live in the **Validation** tab and stored in
[`data/`](data/). They are computed on the trained classifier against public
reference sets.

| Test | Result | Notes |
|---|---|---|
| 5-fold cross-validation accuracy | **99.73 %** (± 0.20; 95 % CI 99.57–99.88) | on 7,459 KinCoRe chains |
| Calibration (expected calibration error) | **0.0071** | raw softmax, no temperature scaling |
| Agreement with KLIFS | **Cohen's κ = 0.964** | *n* = 5,831 shared chains |
| FDA inhibitor binding-mode agreement | **42 / 44 = 95.5 %** | per (drug, target) pair, PKIDB-derived set |

Provenance is included alongside each result: the `*.txt` summaries and `*.csv`
tables in `data/` (per-fold scores, per-chain calls, and the disagreement lists
behind each agreement number) let you audit how every figure was derived.

---

## Repository layout

```
kinaseconf.html              the entire application (HTML + CSS + JS, self-contained)
data/                        model + reference data the app loads at runtime
  dfg_classifier.onnx          the trained MLP weights
  dfg_classifier_meta.json     feature/label metadata
  kincore_labels.csv           the KinCoRe training-label set
  *_validation*.json           validation results (FDA, KLIFS, cross-val, …)
  *.txt, *.csv                 human-readable provenance for each result
  examples/abl1_dfg_trajectory.pdb   the Trajectory demo (8 real RCSB chains)
tests/                       Node-based offline verifiers (no network)
test_data/                   public structure/trajectory fixtures for the tests
LICENSE*.{md,txt}            dual licence (see below)
```

### Tests

The offline verifiers run under Node with no network access:

```bash
node tests/v10F_offline_verify.js     # priors-resolution + UI invariants
node tests/v10I_offline_verify.js     # validation-tab numbers
node tests/dcd_parser_offline_verify.js   # in-browser DCD parser
```

---

## Data sources & attribution

KinaseConf is built on openly available resources. The shipped data files are
derived from:

- **KinCoRe** (Modi & Dunbrack 2022) — kinase conformational labels / training set
- **KLIFS** (van Linden *et al.* 2014; Kanev *et al.* 2021) — pocket alignment + external comparison
- **PKIDB** (Carles *et al.* 2018) — clinical kinase-inhibitor set behind the FDA validation
- **RCSB PDB** and the **AlphaFold DB** (Jumper *et al.* 2021) — fetched on demand for query structures
- **KinaMetrix** (Rahman *et al.* 2019) — external conformational annotations

Runtime libraries (loaded from public CDNs, each under its own licence):
ONNX Runtime Web, RDKit-JS, jsPDF, html2canvas.

Full citations are in the **Methods** tab.

---

## Licence

Dual-licensed, **non-commercial with attribution**:

- **Source code** (`kinaseconf.html`, `tests/`) — **PolyForm Noncommercial 1.0.0**
  ([`LICENSE-CODE.txt`](LICENSE-CODE.txt))
- **Interface design, report layouts, figures & prose** — **CC BY-NC-SA 4.0**
  ([`LICENSE-CONTENT.txt`](LICENSE-CONTENT.txt))

Free for academic and other non-commercial use with attribution; **commercial
use requires a separate licence**. See [`LICENSE.md`](LICENSE.md) for details and
commercial-licence enquiries.

> KinaseConf produces **advisory** calls intended for triage and structural
> inspection. They are not a substitute for experimental data or expert review.

© 2026 Lucia Wang.
