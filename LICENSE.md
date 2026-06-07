# KinaseConf — Licensing

© 2026 Lucia Wang. All rights reserved except as granted below.

KinaseConf is dual-licensed so that the software and the creative/design work
are each covered by the licence best suited to them. Both licences permit
**non-commercial use** (including academic research and teaching) with
attribution, and both **reserve commercial use**.

| Part of the project | Licence |
|---|---|
| **Source code** — `kinaseconf.html` (the application and all its embedded JavaScript) and the test files in `tests/` | **PolyForm Noncommercial 1.0.0** — see [`LICENSE-CODE.txt`](LICENSE-CODE.txt) |
| **Creative work** — the interface/visual design, the report and verdict-card layouts, the figures (e.g. the PyMOL panels and inset diagrams), and the written prose in the Methods/Validation/About content | **CC BY-NC-SA 4.0** — see [`LICENSE-CONTENT.txt`](LICENSE-CONTENT.txt) |

## In plain terms

- **You may**, for any non-commercial purpose: use, run, study, modify, and
  share KinaseConf, provided you give attribution to the author and (for the
  creative work) share derivatives of that work under the same CC BY-NC-SA 4.0
  terms.
- **You may not** use KinaseConf, any part of its code, or its design/figures
  in a commercial product or service without a separate commercial licence from
  the author.
- **Commercial licence enquiries:** contact the author.

## Why two licences?

Creative Commons licences are written for creative works (text, images,
layouts) and are **not recommended for source code**; PolyForm Noncommercial is
a lawyer-drafted licence written specifically for **software** under
non-commercial terms. Splitting the project this way gives each component the
licence designed for it while keeping a single, consistent “non-commercial,
attribution, protect the work” intent across the whole project. Dual-licensing
code and creative assets separately is common practice.

## Third-party components

KinaseConf loads the following open-source libraries at runtime from their
public CDNs; each remains under its own licence and is **not** relicensed by
this project:

- ONNX Runtime Web (MIT)
- RDKit-JS (BSD-3-Clause)
- jsPDF (MIT) and html2canvas (MIT)

The classification methods are independent reimplementations of published,
openly accessible algorithms (Vijayan et al. 2015; Modi & Dunbrack 2019, 2022;
Möbitz 2015). No proprietary code or commercial database content is bundled.
